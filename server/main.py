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
from typing import Optional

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
        async with httpx.AsyncClient(timeout=120.0) as client:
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
        trips = {}
        with z.open("trips.txt") as f:
            reader = csv.DictReader(io.TextIOWrapper(f, encoding='utf-8-sig'))
            for row in reader:
                if row["route_id"] in routes:
                    trips[row["trip_id"]] = {
                        "route_id": row["route_id"],
                        "headsign": row.get("trip_headsign", ""),
                        "route_name": routes[row["route_id"]]["name"]
                    }
        
        print(f"Found {len(trips)} ICE trips")
        
        # Load stops (only those used by ICE trips)
        ice_stop_ids = set()
        stop_times_data = []
        
        with z.open("stop_times.txt") as f:
            reader = csv.DictReader(io.TextIOWrapper(f, encoding='utf-8-sig'))
            for row in reader:
                if row["trip_id"] in trips:
                    ice_stop_ids.add(row["stop_id"])
                    stop_times_data.append({
                        "trip_id": row["trip_id"],
                        "stop_id": row["stop_id"],
                        "arrival": row.get("arrival_time", ""),
                        "departure": row.get("departure_time", ""),
                        "sequence": row.get("stop_sequence", "0")
                    })
        
        # Load stop details
        stops = {}
        with z.open("stops.txt") as f:
            reader = csv.DictReader(io.TextIOWrapper(f, encoding='utf-8-sig'))
            for row in reader:
                if row["stop_id"] in ice_stop_ids:
                    stops[row["stop_id"]] = {
                        "name": row.get("stop_name", ""),
                        "lat": row.get("stop_lat", "0"),
                        "lon": row.get("stop_lon", "0")
                    }
        
        print(f"Found {len(stops)} ICE stops, {len(stop_times_data)} stop times")
        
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
        
        # Insert departures (stop_times) in batches - limit to first 5000 for performance
        limited_stop_times = stop_times_data[:5000]
        for i in range(0, len(limited_stop_times), batch_size):
            batch = limited_stop_times[i:i+batch_size]
            triples = []
            for j, st in enumerate(batch):
                trip = trips.get(st["trip_id"], {})
                stop = stops.get(st["stop_id"], {})
                line = sanitize(trip.get("route_name", ""))
                direction = sanitize(trip.get("headsign", ""))
                stop_name = sanitize(stop.get("name", ""))
                dep_id = f"{st['trip_id']}_{st['stop_id']}_{st['sequence']}"
                
                triples.append(f'''<http://transport.example.org/departure/{i+j}> a t:TransportDeparture ;
    t:hasStopId "{st["stop_id"]}" ;
    t:hasStopName "{stop_name}" ;
    t:hasLine "{line}" ;
    t:hasDirection "{direction}" ;
    t:hasPlannedTime "{st["departure"] or st["arrival"]}" ;
    t:hasType "high-speed" ;
    t:hasTripId "{st["trip_id"]}" .''')
            
            update = f"{prefix}INSERT DATA {{ {' '.join(triples)} }}"
            await sparql_update(update)
        
        return {"stops": len(stops), "departures": len(limited_stop_times), "routes": len(routes)}
        
    except Exception as e:
        print(f"GTFS load error: {e}")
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
        "springBootServer": {"ready": True, "port": 8080},
        "oxigraph": {"ready": oxigraph_ok, "port": 3030, "error": None},
        "stationIndex": {"ready": count > 0, "stationCount": count},
        "allServicesReady": oxigraph_ok and count > 0
    }


@app.get("/api/autocomplete")
async def autocomplete(q: str = Query("", max_length=50), limit: int = Query(10, le=30)):
    """Search ICE stations."""
    if len(q) < 1:
        return []
    
    sq = sanitize(q)
    result = await sparql_query(f"""
        PREFIX t: <http://transport.example.org/ontology#>
        SELECT DISTINCT ?name ?id ?lat ?lon WHERE {{
            ?s a t:TransportStop ; t:hasName ?name ; t:hasStopId ?id .
            OPTIONAL {{ ?s t:hasLatitude ?lat ; t:hasLongitude ?lon }}
            FILTER(CONTAINS(LCASE(?name), LCASE("{sq}")))
        }} LIMIT {limit}
    """)
    
    return [{"name": r["name"]["value"], "stopId": r["id"]["value"],
             "latitude": float(r.get("lat", {}).get("value", 0)),
             "longitude": float(r.get("lon", {}).get("value", 0))} for r in result]


@app.get("/api/departures")
async def departures(
    station: str = Query(..., min_length=1),
    stopId: Optional[str] = None,
    limit: int = Query(20, le=100),
    offset: int = Query(0, ge=0)
):
    """Get ICE departures for a station."""
    sq = sanitize(station)
    
    filter_clause = f'FILTER(?id = "{stopId}")' if stopId else f'FILTER(CONTAINS(LCASE(?stopName), LCASE("{sq}")))'
    
    result = await sparql_query(f"""
        PREFIX t: <http://transport.example.org/ontology#>
        SELECT ?line ?direction ?time ?platform ?stopName ?id WHERE {{
            ?d a t:TransportDeparture ;
               t:hasStopId ?id ;
               t:hasStopName ?stopName ;
               t:hasLine ?line ;
               t:hasDirection ?direction ;
               t:hasPlannedTime ?time .
            OPTIONAL {{ ?d t:hasPlatform ?platform }}
            {filter_clause}
        }} ORDER BY ?time LIMIT {limit} OFFSET {offset}
    """)
    
    return [{"line": r["line"]["value"], "direction": r["direction"]["value"],
             "plannedTime": r["time"]["value"], "platform": r.get("platform", {}).get("value"),
             "type": "high-speed"} for r in result]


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
