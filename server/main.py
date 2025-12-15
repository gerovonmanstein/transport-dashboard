"""
Transport Dashboard API - ICE-Only Optimized
Ultra-lean FastAPI backend for ICE train departures from GTFS data.
"""
from fastapi import FastAPI, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import httpx
import os
import zipfile
import csv
import io
import re
from datetime import datetime, timezone, timedelta
from typing import Optional
from collections import defaultdict

app = FastAPI(title="ICE Transport API", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

OXIGRAPH_URL = os.getenv("OXIGRAPH_URL", "http://oxigraph:3030")
GTFS_URL = "https://download.gtfs.de/germany/free/latest.zip"

# --- Helpers ---

def sanitize(s: str) -> str:
    """Sanitize input for SPARQL."""
    if not s:
        return ""
    return re.sub(r'[\'"\\\n\r]', '', s)[:100]


async def sparql_query(query: str) -> list:
    """Execute SPARQL SELECT query."""
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            r = await client.post(
                f"{OXIGRAPH_URL}/query",
                data={"query": query},
                headers={"Accept": "application/sparql-results+json"}
            )
            if r.status_code == 200:
                return r.json().get("results", {}).get("bindings", [])
    except Exception as e:
        print(f"SPARQL error: {e}")
    return []


async def sparql_update(update: str) -> bool:
    """Execute SPARQL UPDATE."""
    try:
        async with httpx.AsyncClient(timeout=60.0) as client:
            r = await client.post(
                f"{OXIGRAPH_URL}/update",
                data=update,
                headers={"Content-Type": "application/sparql-update"}
            )
            return r.status_code in [200, 204]
    except Exception as e:
        print(f"SPARQL update error: {e}")
    return False


# --- GTFS ICE Loader ---

async def load_gtfs_ice_data():
    """Download GTFS and load ICE-only stations and routes into Oxigraph."""
    print("Downloading GTFS data...")
    
    try:
        async with httpx.AsyncClient(timeout=180.0) as client:
            r = await client.get(GTFS_URL)
            if r.status_code != 200:
                print(f"Failed to download GTFS: {r.status_code}")
                return {"error": "Download failed"}
        
        # Parse ZIP in memory
        z = zipfile.ZipFile(io.BytesIO(r.content))
        
        # Load routes - filter for ICE/IC/EC
        routes = {}
        with z.open("routes.txt") as f:
            reader = csv.DictReader(io.TextIOWrapper(f, encoding='utf-8-sig'))
            for row in reader:
                name = row.get("route_short_name", "") or row.get("route_long_name", "")
                # ICE filter: route names starting with ICE, IC, EC
                if any(name.upper().startswith(prefix) for prefix in ["ICE", "IC ", "EC ", "IC-", "EC-"]):
                    routes[row["route_id"]] = {
                        "name": name,
                        "type": row.get("route_type", "2")
                    }
        
        print(f"Found {len(routes)} ICE/IC/EC routes")
        if not routes:
            return {"error": "No ICE routes found"}
        
        # Load trips for ICE routes
        # In German GTFS, trip_short_name often contains the actual train number like "ICE 579"
        trips = {}
        with z.open("trips.txt") as f:
            reader = csv.DictReader(io.TextIOWrapper(f, encoding='utf-8-sig'))
            for row in reader:
                if row["route_id"] in routes:
                    # Prefer trip_short_name (actual train number) over route_short_name
                    train_name = row.get("trip_short_name", "") or routes[row["route_id"]]["name"]
                    trips[row["trip_id"]] = {
                        "route_id": row["route_id"],
                        "headsign": row.get("trip_headsign", ""),
                        "train_name": train_name,
                        "route_type": routes[row["route_id"]]["name"].split()[0]  # ICE, IC, or EC
                    }
        
        print(f"Found {len(trips)} ICE trips")
        
        # Load ALL stop_times for ICE trips to find destinations
        ice_stop_ids = set()
        stop_times_by_trip = defaultdict(list)
        
        with z.open("stop_times.txt") as f:
            reader = csv.DictReader(io.TextIOWrapper(f, encoding='utf-8-sig'))
            for row in reader:
                if row["trip_id"] in trips:
                    ice_stop_ids.add(row["stop_id"])
                    stop_times_by_trip[row["trip_id"]].append({
                        "stop_id": row["stop_id"],
                        "arrival": row.get("arrival_time", ""),
                        "departure": row.get("departure_time", ""),
                        "sequence": int(row.get("stop_sequence", "0")),
                        "headsign": row.get("stop_headsign", "")
                    })
        
        # Load stop details - also check for platform info in stop names
        stops = {}
        with z.open("stops.txt") as f:
            reader = csv.DictReader(io.TextIOWrapper(f, encoding='utf-8-sig'))
            for row in reader:
                if row["stop_id"] in ice_stop_ids:
                    stop_name = row.get("stop_name", "")
                    # Extract platform from stop name if present (e.g., "München Hbf Gl.5-10")
                    platform = None
                    if " Gl." in stop_name:
                        parts = stop_name.split(" Gl.")
                        stop_name = parts[0]
                        platform = "Gl. " + parts[1]
                    elif "Gleis " in stop_name:
                        parts = stop_name.split("Gleis ")
                        stop_name = parts[0].strip()
                        platform = "Gleis " + parts[1]
                    
                    stops[row["stop_id"]] = {
                        "name": stop_name,
                        "lat": row.get("stop_lat", "0"),
                        "lon": row.get("stop_lon", "0"),
                        "platform": platform or row.get("platform_code", "")
                    }
        
        # For each trip, find the final destination (last stop)
        trip_destinations = {}
        for trip_id, st_list in stop_times_by_trip.items():
            sorted_stops = sorted(st_list, key=lambda x: x["sequence"])
            if sorted_stops:
                last_stop_id = sorted_stops[-1]["stop_id"]
                last_stop = stops.get(last_stop_id, {})
                last_stop_name = last_stop.get("name", "")
                # Use trip_headsign if available, otherwise use last stop name
                headsign = trips[trip_id].get("headsign", "")
                trip_destinations[trip_id] = headsign if headsign else last_stop_name
        
        print(f"Found {len(stops)} ICE stops")
        
        # Generate SPARQL INSERT - batch for efficiency
        prefix = """PREFIX t: <http://transport.example.org/ontology#>
PREFIX xsd: <http://www.w3.org/2001/XMLSchema#>
"""
        
        # Insert stops in batches
        batch_size = 100
        stop_list = list(stops.items())
        for i in range(0, len(stop_list), batch_size):
            batch = stop_list[i:i+batch_size]
            triples = []
            for sid, s in batch:
                name = sanitize(s["name"])
                triples.append(f'''<http://transport.example.org/stop/{sid}> a t:TransportStop ;
    t:hasStopId "{sid}" ;
    t:hasName "{name}" ;
    t:hasLatitude "{s["lat"]}"^^xsd:double ;
    t:hasLongitude "{s["lon"]}"^^xsd:double .''')
            
            update = f"{prefix}INSERT DATA {{ {' '.join(triples)} }}"
            await sparql_update(update)
        
        # Build departures from stop_times
        all_departures = []
        for trip_id, st_list in stop_times_by_trip.items():
            trip = trips.get(trip_id, {})
            destination = trip_destinations.get(trip_id, "")
            train_name = trip.get("train_name", "ICE")
            route_type = trip.get("route_type", "ICE")
            
            for st in st_list:
                stop = stops.get(st["stop_id"], {})
                stop_name = stop.get("name", "")
                platform = stop.get("platform", "")
                dep_time = st["departure"] or st["arrival"]
                
                # Skip if this is the final stop or no time
                if dep_time and stop_name and destination and stop_name != destination:
                    all_departures.append({
                        "stop_id": st["stop_id"],
                        "stop_name": stop_name,
                        "line": train_name,
                        "route_type": route_type,
                        "direction": destination,
                        "time": dep_time,
                        "platform": platform,
                        "trip_id": trip_id
                    })
        
        print(f"Total departures to insert: {len(all_departures)}")
        
        # Limit and insert departures in batches
        limited_departures = all_departures[:15000]
        for i in range(0, len(limited_departures), batch_size):
            batch = limited_departures[i:i+batch_size]
            triples = []
            for j, dep in enumerate(batch):
                line = sanitize(dep["line"])
                direction = sanitize(dep["direction"])
                stop_name = sanitize(dep["stop_name"])
                platform = sanitize(dep["platform"])
                route_type = sanitize(dep["route_type"])
                
                triples.append(f'''<http://transport.example.org/departure/{i+j}> a t:TransportDeparture ;
    t:hasStopId "{dep["stop_id"]}" ;
    t:hasStopName "{stop_name}" ;
    t:hasLine "{line}" ;
    t:hasRouteType "{route_type}" ;
    t:hasDirection "{direction}" ;
    t:hasPlannedTime "{dep["time"]}" ;
    t:hasPlatform "{platform}" ;
    t:hasType "high-speed" .''')
            
            update = f"{prefix}INSERT DATA {{ {' '.join(triples)} }}"
            await sparql_update(update)
        
        return {"stops": len(stops), "departures": len(limited_departures), "routes": len(routes)}
        
    except Exception as e:
        print(f"GTFS load error: {e}")
        import traceback
        traceback.print_exc()
        return {"error": str(e)}


# --- API Endpoints ---

@app.get("/")
async def root():
    return {"status": "ICE Transport API v2.0"}


@app.get("/api/status")
async def status():
    """Get service status."""
    oxigraph_ok = False
    count = 0
    
    try:
        result = await sparql_query("""
            PREFIX t: <http://transport.example.org/ontology#>
            SELECT (COUNT(DISTINCT ?s) AS ?c) WHERE { ?s a t:TransportStop }
        """)
        if result:
            count = int(result[0].get("c", {}).get("value", 0))
            oxigraph_ok = True
    except:
        pass
    
    return {
        "apiServer": {"ready": True, "port": 8080, "name": "FastAPI", "language": "Python"},
        "oxigraph": {"ready": oxigraph_ok, "port": 3030, "error": None},
        "stationIndex": {"ready": count > 0, "stationCount": count},
        "allServicesReady": oxigraph_ok and count > 0
    }


@app.get("/api/autocomplete")
async def autocomplete(q: str = Query("", max_length=50), limit: int = Query(10, le=30)):
    """Search ICE stations (grouped by name)."""
    if len(q) < 1:
        return []
    
    sq = sanitize(q)
    # Get more results than limit to allow for grouping
    result = await sparql_query(f"""
        PREFIX t: <http://transport.example.org/ontology#>
        SELECT DISTINCT ?name ?id ?lat ?lon WHERE {{
            ?s a t:TransportStop ; t:hasName ?name ; t:hasStopId ?id .
            OPTIONAL {{ ?s t:hasLatitude ?lat ; t:hasLongitude ?lon }}
            FILTER(CONTAINS(LCASE(?name), LCASE("{sq}")))
        }} LIMIT {limit * 5}
    """)
    
    # Group stations by name - combine multiple stop IDs into one station
    stations_by_name = {}
    for r in result:
        name = r["name"]["value"]
        lat = float(r.get("lat", {}).get("value", 0))
        lon = float(r.get("lon", {}).get("value", 0))
        stop_id = r["id"]["value"]
        
        if name not in stations_by_name:
            stations_by_name[name] = {
                "name": name,
                "stopIds": [stop_id],
                "latitude": lat,
                "longitude": lon
            }
        else:
            # Add stop_id to existing station
            stations_by_name[name]["stopIds"].append(stop_id)
    
    # Return as list with primary stopId for compatibility
    stations = []
    for s in list(stations_by_name.values())[:limit]:
        stations.append({
            "name": s["name"],
            "stopId": s["stopIds"][0],  # Primary stop ID
            "stopIds": s["stopIds"],     # All stop IDs for this station
            "latitude": s["latitude"],
            "longitude": s["longitude"]
        })
    return stations


@app.get("/api/stations")
async def get_all_stations():
    """Get all ICE stations for map display (grouped by name)."""
    result = await sparql_query("""
        PREFIX t: <http://transport.example.org/ontology#>
        SELECT DISTINCT ?name ?id ?lat ?lon WHERE {
            ?s a t:TransportStop ; t:hasName ?name ; t:hasStopId ?id .
            OPTIONAL { ?s t:hasLatitude ?lat ; t:hasLongitude ?lon }
        } LIMIT 2000
    """)
    
    # Group stations by name - combine multiple stop IDs into one station
    stations_by_name = {}
    for r in result:
        name = r["name"]["value"]
        lat = float(r.get("lat", {}).get("value", 0))
        lon = float(r.get("lon", {}).get("value", 0))
        stop_id = r["id"]["value"]
        
        if lat == 0 and lon == 0:
            continue
            
        if name not in stations_by_name:
            stations_by_name[name] = {
                "name": name,
                "stopIds": [stop_id],
                "latitude": lat,
                "longitude": lon
            }
        else:
            # Add stop_id to existing station
            stations_by_name[name]["stopIds"].append(stop_id)
            # Average the coordinates (in case they differ slightly)
            existing = stations_by_name[name]
            count = len(existing["stopIds"])
            existing["latitude"] = ((existing["latitude"] * (count - 1)) + lat) / count
            existing["longitude"] = ((existing["longitude"] * (count - 1)) + lon) / count
    
    # Return as list with primary stopId for compatibility
    stations = []
    for s in stations_by_name.values():
        stations.append({
            "name": s["name"],
            "stopId": s["stopIds"][0],  # Primary stop ID
            "stopIds": s["stopIds"],     # All stop IDs for this station
            "latitude": s["latitude"],
            "longitude": s["longitude"]
        })
    return stations


@app.get("/api/departures")
async def departures(
    station: str = Query(..., min_length=1),
    stopId: Optional[str] = None,
    stopIds: Optional[str] = None,  # Comma-separated list of stop IDs
    limit: int = Query(20, le=100),
    offset: int = Query(0, ge=0)
):
    """Get ICE departures for a station (deduplicated, future only)."""
    sq = sanitize(station)
    
    # Get current time in Europe/Berlin timezone (UTC+1, or UTC+2 in summer)
    # GTFS times are in local time (Germany), so we need to compare with local time
    now_utc = datetime.now(timezone.utc)
    # Germany is UTC+1 (winter) or UTC+2 (summer) - approximate with +1 for now
    germany_offset = timedelta(hours=1)
    now_local = now_utc + germany_offset
    current_time_str = now_local.strftime("%H:%M:%S")
    
    # Build filter clause - support multiple stop IDs
    if stopIds:
        # Multiple stop IDs passed as comma-separated string
        id_list = [sanitize(sid.strip()) for sid in stopIds.split(",")]
        id_values = ", ".join([f'"{sid}"' for sid in id_list])
        filter_clause = f'FILTER(?id IN ({id_values}))'
    elif stopId:
        filter_clause = f'FILTER(?id = "{stopId}")'
    else:
        filter_clause = f'FILTER(CONTAINS(LCASE(?stopName), LCASE("{sq}")))'
    
    # Add time filter to only get departures after current time
    # GTFS times can be > 24:00:00 for overnight services, so we handle that
    time_filter = f'FILTER(?time >= "{current_time_str}")'
    
    # Request more than needed to account for duplicates we'll filter out
    result = await sparql_query(f"""
        PREFIX t: <http://transport.example.org/ontology#>
        SELECT DISTINCT ?line ?direction ?time ?platform ?stopName ?id ?routeType WHERE {{
            ?d a t:TransportDeparture ;
               t:hasStopId ?id ;
               t:hasStopName ?stopName ;
               t:hasLine ?line ;
               t:hasDirection ?direction ;
               t:hasPlannedTime ?time .
            OPTIONAL {{ ?d t:hasPlatform ?platform }}
            OPTIONAL {{ ?d t:hasRouteType ?routeType }}
            {filter_clause}
            {time_filter}
        }} ORDER BY ?time LIMIT {limit * 3} OFFSET {offset}
    """)
    
    # Deduplicate by line + direction + time combination
    seen = set()
    unique_departures = []
    for r in result:
        line = r["line"]["value"]
        direction = r["direction"]["value"] if r.get("direction", {}).get("value") else "Unknown"
        time = r["time"]["value"]
        platform = r.get("platform", {}).get("value", "") or ""
        route_type = r.get("routeType", {}).get("value", "ICE") or "ICE"
        key = f"{line}|{direction}|{time}"
        
        if key not in seen:
            seen.add(key)
            unique_departures.append({
                "line": line, 
                "direction": direction,
                "plannedTime": time, 
                "platform": platform if platform else None,
                "routeType": route_type,
                "type": "high-speed"
            })
            if len(unique_departures) >= limit:
                break
    
    return unique_departures


@app.get("/api/gtfs-stats")
async def gtfs_stats():
    """Get GTFS statistics."""
    result = await sparql_query("""
        PREFIX t: <http://transport.example.org/ontology#>
        SELECT 
            (COUNT(DISTINCT ?stop) AS ?stops)
            (COUNT(DISTINCT ?line) AS ?routes)
            (COUNT(DISTINCT ?dep) AS ?departures)
        WHERE {
            { ?stop a t:TransportStop }
            UNION { ?dep a t:TransportDeparture . ?dep t:hasLine ?line }
        }
    """)
    
    if result:
        r = result[0]
        return {
            "stops": int(r.get("stops", {}).get("value", 0)),
            "routes": int(r.get("routes", {}).get("value", 0)),
            "trips": 0,
            "departures": int(r.get("departures", {}).get("value", 0))
        }
    return {"stops": 0, "routes": 0, "trips": 0, "departures": 0}


@app.get("/api/realtime/vehicles")
async def realtime_vehicles():
    """Get realtime vehicles (stub - no realtime data yet)."""
    return []


@app.post("/api/load-gtfs")
async def load_gtfs():
    """Manually trigger GTFS ICE data loading."""
    return await load_gtfs_ice_data()


@app.on_event("startup")
async def startup():
    """Auto-load ICE GTFS data if database is empty."""
    import asyncio
    await asyncio.sleep(3)  # Wait for Oxigraph
    
    try:
        result = await sparql_query("""
            PREFIX t: <http://transport.example.org/ontology#>
            SELECT (COUNT(?s) AS ?c) WHERE { ?s a t:TransportStop }
        """)
        count = int(result[0].get("c", {}).get("value", 0)) if result else 0
        
        if count == 0:
            print("Database empty, loading ICE GTFS data...")
            r = await load_gtfs_ice_data()
            print(f"Loaded: {r}")
        else:
            print(f"Database has {count} stations")
    except Exception as e:
        print(f"Startup error: {e}")


@app.exception_handler(Exception)
async def error_handler(request, exc):
    return JSONResponse(status_code=500, content={"error": str(exc)})
