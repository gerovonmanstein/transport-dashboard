"""
Transport Dashboard API - YARRRML/RML Edition
FastAPI backend using Morph-KGC for declarative RDF mapping from GTFS data.
"""
from fastapi import FastAPI, Query, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import asyncio
import httpx
import os
import zipfile
import csv
import io
import re
import unicodedata
import tempfile
from pathlib import Path
from datetime import datetime, timezone, timedelta
from typing import Optional
from collections import defaultdict

app = FastAPI(title="ICE Transport API", version="3.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

OXIGRAPH_URL = os.getenv("OXIGRAPH_URL", "http://oxigraph:3030")
GTFS_URL = "https://download.gtfs.de/germany/free/latest.zip"
MAPPINGS_DIR = Path(__file__).parent / "mappings"

# --- Helpers ---

def sanitize(s: str) -> str:
    """Sanitize input for SPARQL with Unicode normalization."""
    if not s:
        return ""
    normalized = unicodedata.normalize('NFC', s)
    return re.sub(r'[\'\"\\\\\\n\\r]', '', normalized)[:100]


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


async def load_rdf_to_oxigraph(rdf_data: str) -> bool:
    """Load RDF N-Triples data to Oxigraph via SPARQL UPDATE."""
    try:
        # Convert N-Triples to SPARQL INSERT DATA
        lines = [line.strip() for line in rdf_data.strip().split('\n') if line.strip() and not line.startswith('#')]
        if not lines:
            return True
        
        # Batch insert - 100 triples at a time
        batch_size = 100
        for i in range(0, len(lines), batch_size):
            batch = lines[i:i+batch_size]
            triples = '\n'.join(batch)
            update = f"INSERT DATA {{ {triples} }}"
            success = await sparql_update(update)
            if not success:
                print(f"Failed to insert batch {i//batch_size + 1}")
        
        return True
    except Exception as e:
        print(f"RDF load error: {e}")
        return False


# --- GTFS ICE Loader with YARRRML ---

def run_morph_kgc(work_dir: Path) -> str:
    """Run Morph-KGC to transform CSV to RDF using YARRRML mapping."""
    import morph_kgc
    
    # Create config for Morph-KGC
    config = f"""
    [CONFIGURATION]
    output_format=N-TRIPLES
    
    [GTFS]
    mappings={work_dir / 'gtfs.yarrrml.yml'}
    """
    
    # Write config to temp file
    config_path = work_dir / "config.ini"
    config_path.write_text(config)
    
    # Run Morph-KGC
    graph = morph_kgc.materialize(str(config_path))
    
    # Serialize to N-Triples string
    return graph.serialize(format='nt')


async def load_gtfs_ice_data():
    """Download GTFS and load ICE-only stations and routes into Oxigraph using YARRRML."""
    print("Clearing existing data...")
    await sparql_update("CLEAR ALL")
    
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
                if any(name.upper().startswith(prefix) for prefix in ["ICE", "IC ", "EC ", "IC-", "EC-"]):
                    routes[row["route_id"]] = {
                        "name": name,
                        "type": row.get("route_type", "2")
                    }
        
        print(f"Found {len(routes)} ICE/IC/EC routes")
        if not routes:
            return {"error": "No ICE routes found"}
        
        # Get today and tomorrow dates (Germany timezone)
        now_utc = datetime.now(timezone.utc)
        germany_offset = timedelta(hours=1)
        now_local = now_utc + germany_offset
        today = now_local.date()
        tomorrow = today + timedelta(days=1)
        today_str = today.strftime("%Y%m%d")
        tomorrow_str = tomorrow.strftime("%Y%m%d")
        day_of_week = now_local.weekday()
        tomorrow_dow = (day_of_week + 1) % 7
        
        print(f"Loading data for today ({today}) and tomorrow ({tomorrow})")
        
        # Load calendar to find active services
        day_names = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
        services_today = set()
        services_tomorrow = set()
        
        try:
            with z.open("calendar.txt") as f:
                reader = csv.DictReader(io.TextIOWrapper(f, encoding='utf-8-sig'))
                for row in reader:
                    start = row.get("start_date", "")
                    end = row.get("end_date", "")
                    service_id = row["service_id"]
                    
                    if start <= today_str <= end and row.get(day_names[day_of_week], "0") == "1":
                        services_today.add(service_id)
                    if start <= tomorrow_str <= end and row.get(day_names[tomorrow_dow], "0") == "1":
                        services_tomorrow.add(service_id)
        except Exception as e:
            print(f"Calendar.txt error: {e}, using all services")
            services_today = None
            services_tomorrow = None
        
        print(f"Active services: {len(services_today) if services_today else 'all'} today, {len(services_tomorrow) if services_tomorrow else 'all'} tomorrow")
        
        # Load trips for ICE routes
        trips = {}
        with z.open("trips.txt") as f:
            reader = csv.DictReader(io.TextIOWrapper(f, encoding='utf-8-sig'))
            for row in reader:
                if row["route_id"] in routes:
                    service_id = row.get("service_id", "")
                    runs_today = services_today is None or service_id in services_today
                    runs_tomorrow = services_tomorrow is None or service_id in services_tomorrow
                    
                    if runs_today or runs_tomorrow:
                        train_name = row.get("trip_short_name", "") or routes[row["route_id"]]["name"]
                        trips[row["trip_id"]] = {
                            "route_id": row["route_id"],
                            "headsign": row.get("trip_headsign", ""),
                            "train_name": train_name,
                            "route_type": routes[row["route_id"]]["name"].split()[0],
                            "runs_today": runs_today,
                            "runs_tomorrow": runs_tomorrow,
                            "today_date": today_str,
                            "tomorrow_date": tomorrow_str
                        }
        
        print(f"Found {len(trips)} ICE trips for today/tomorrow")
        
        # Load stop_times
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
        
        # Load stops
        stops = {}
        with z.open("stops.txt") as f:
            reader = csv.DictReader(io.TextIOWrapper(f, encoding='utf-8-sig'))
            for row in reader:
                if row["stop_id"] in ice_stop_ids:
                    stop_name = row.get("stop_name", "")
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
        
        # Find trip destinations
        trip_destinations = {}
        for trip_id, st_list in stop_times_by_trip.items():
            sorted_stops = sorted(st_list, key=lambda x: x["sequence"])
            if sorted_stops:
                last_stop_id = sorted_stops[-1]["stop_id"]
                last_stop = stops.get(last_stop_id, {})
                headsign = trips[trip_id].get("headsign", "")
                trip_destinations[trip_id] = headsign if headsign else last_stop.get("name", "")
        
        print(f"Found {len(stops)} ICE stops")
        
        # Create temp directory for YARRRML processing
        with tempfile.TemporaryDirectory() as work_dir:
            work_path = Path(work_dir)
            
            # Write stops.csv for YARRRML
            stops_csv = work_path / "stops.csv"
            with open(stops_csv, 'w', newline='', encoding='utf-8') as f:
                writer = csv.writer(f)
                writer.writerow(['stop_id', 'stop_name', 'stop_lat', 'stop_lon'])
                for sid, s in stops.items():
                    writer.writerow([sid, sanitize(s["name"]), s["lat"], s["lon"]])
            
            # Build departures data
            all_departures = []
            for trip_id, st_list in stop_times_by_trip.items():
                trip = trips.get(trip_id, {})
                destination = trip_destinations.get(trip_id, "")
                train_name = trip.get("train_name", "ICE")
                route_type = trip.get("route_type", "ICE")
                runs_today = trip.get("runs_today", False)
                runs_tomorrow = trip.get("runs_tomorrow", False)
                
                for st in st_list:
                    stop = stops.get(st["stop_id"], {})
                    stop_name = stop.get("name", "")
                    platform = stop.get("platform", "")
                    dep_time = st["departure"] or st["arrival"]
                    
                    if dep_time and stop_name and destination and stop_name != destination:
                        base_dep = {
                            "stop_id": st["stop_id"],
                            "stop_name": sanitize(stop_name),
                            "line": sanitize(train_name),
                            "route_type": sanitize(route_type),
                            "direction": sanitize(destination),
                            "platform": sanitize(platform),
                        }
                        
                        if runs_today:
                            all_departures.append({
                                **base_dep,
                                "time": dep_time,
                                "datetime": f"{today_str}T{dep_time}"
                            })
                        
                        if runs_tomorrow:
                            all_departures.append({
                                **base_dep,
                                "time": dep_time,
                                "datetime": f"{tomorrow_str}T{dep_time}"
                            })
            
            # Sort and limit departures
            all_departures.sort(key=lambda x: x["datetime"])
            limited_departures = all_departures[:30000]
            
            print(f"Total departures to insert (2 days): {len(limited_departures)}")
            
            # Write departures.csv for YARRRML
            departures_csv = work_path / "departures.csv"
            with open(departures_csv, 'w', newline='', encoding='utf-8') as f:
                writer = csv.writer(f)
                writer.writerow(['id', 'stop_id', 'stop_name', 'line', 'route_type', 'direction', 'time', 'datetime', 'platform'])
                for i, dep in enumerate(limited_departures):
                    writer.writerow([
                        i,
                        dep["stop_id"],
                        dep["stop_name"],
                        dep["line"],
                        dep["route_type"],
                        dep["direction"],
                        dep["time"],
                        dep["datetime"],
                        dep["platform"]
                    ])
            
            # Copy YARRRML mapping to work directory
            import shutil
            yarrrml_src = MAPPINGS_DIR / "gtfs.yarrrml.yml"
            yarrrml_dst = work_path / "gtfs.yarrrml.yml"
            shutil.copy(yarrrml_src, yarrrml_dst)
            
            # Run Morph-KGC
            print("Running Morph-KGC to generate RDF...")
            try:
                rdf_data = run_morph_kgc(work_path)
                triple_count = rdf_data.count('\n')
                print(f"Morph-KGC: Generated {triple_count} triples")
                
                # Load RDF to Oxigraph
                print("Loading RDF to Oxigraph...")
                await load_rdf_to_oxigraph(rdf_data)
                
            except Exception as e:
                print(f"Morph-KGC error: {e}, falling back to direct insert")
                import traceback
                traceback.print_exc()
                # Fallback: direct SPARQL insert
                await direct_insert_data(stops, limited_departures)
        
        return {"stops": len(stops), "departures": len(limited_departures), "routes": len(routes)}
        
    except Exception as e:
        print(f"GTFS load error: {e}")
        import traceback
        traceback.print_exc()
        return {"error": str(e)}


async def direct_insert_data(stops: dict, departures: list):
    """Fallback: Direct SPARQL INSERT (if Morph-KGC fails)."""
    prefix = """PREFIX t: <http://transport.example.org/ontology#>
PREFIX xsd: <http://www.w3.org/2001/XMLSchema#>
"""
    
    # Insert stops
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
    
    # Insert departures
    for i in range(0, len(departures), batch_size):
        batch = departures[i:i+batch_size]
        triples = []
        for j, dep in enumerate(batch):
            triples.append(f'''<http://transport.example.org/departure/{i+j}> a t:TransportDeparture ;
    t:hasStopId "{dep["stop_id"]}" ;
    t:hasStopName "{dep["stop_name"]}" ;
    t:hasLine "{dep["line"]}" ;
    t:hasRouteType "{dep["route_type"]}" ;
    t:hasDirection "{dep["direction"]}" ;
    t:hasPlannedTime "{dep["time"]}" ;
    t:hasDateTime "{dep["datetime"]}" ;
    t:hasPlatform "{dep["platform"]}" ;
    t:hasType "high-speed" .''')
        
        update = f"{prefix}INSERT DATA {{ {' '.join(triples)} }}"
        await sparql_update(update)


# --- API Endpoints ---

@app.get("/")
async def root():
    return {"status": "ICE Transport API v3.0 (YARRRML Edition)"}


@app.get("/api/status")
async def status():
    """Get service status with data freshness info."""
    oxigraph_ok = False
    station_count = 0
    departure_count = 0
    
    try:
        result = await sparql_query("""
            PREFIX t: <http://transport.example.org/ontology#>
            SELECT (COUNT(DISTINCT ?s) AS ?c) WHERE { ?s a t:TransportStop }
        """)
        if result:
            station_count = int(result[0].get("c", {}).get("value", 0))
            oxigraph_ok = True
        
        dep_result = await sparql_query("""
            PREFIX t: <http://transport.example.org/ontology#>
            SELECT (COUNT(?d) AS ?c) WHERE { ?d a t:TransportDeparture }
        """)
        if dep_result:
            departure_count = int(dep_result[0].get("c", {}).get("value", 0))
    except:
        pass
    
    data_loaded = station_count > 0 and departure_count > 0
    
    return {
        "apiServer": {"ready": True, "port": 8080, "name": "FastAPI", "language": "Python"},
        "oxigraph": {"ready": oxigraph_ok, "port": 3030, "error": None},
        "stationIndex": {"ready": station_count > 0, "stationCount": station_count},
        "departureData": {"loaded": departure_count > 0, "count": departure_count},
        "allServicesReady": oxigraph_ok and data_loaded
    }


@app.websocket("/ws/status")
async def websocket_status(websocket: WebSocket):
    """WebSocket endpoint for real-time status and stats updates."""
    await websocket.accept()
    try:
        while True:
            status_data = await status()
            stats_data = await gtfs_stats()
            combined_data = {
                **status_data,
                "gtfsStats": stats_data
            }
            await websocket.send_json(combined_data)
            await asyncio.sleep(3)
    except WebSocketDisconnect:
        pass
    except Exception as e:
        print(f"WebSocket error: {e}")


@app.get("/api/autocomplete")
async def autocomplete(q: str = Query("", max_length=50), limit: int = Query(10, le=30)):
    """Search ICE stations (grouped by name)."""
    if len(q) < 1:
        return []
    
    sq = sanitize(q)
    result = await sparql_query(f"""
        PREFIX t: <http://transport.example.org/ontology#>
        SELECT DISTINCT ?name ?id ?lat ?lon WHERE {{
            ?s a t:TransportStop ; t:hasName ?name ; t:hasStopId ?id .
            OPTIONAL {{ ?s t:hasLatitude ?lat ; t:hasLongitude ?lon }}
            FILTER(CONTAINS(LCASE(?name), LCASE("{sq}")))
        }} LIMIT {limit * 5}
    """)
    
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
            stations_by_name[name]["stopIds"].append(stop_id)
    
    stations = []
    for s in list(stations_by_name.values())[:limit]:
        stations.append({
            "name": s["name"],
            "stopId": s["stopIds"][0],
            "stopIds": s["stopIds"],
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
            stations_by_name[name]["stopIds"].append(stop_id)
            existing = stations_by_name[name]
            count = len(existing["stopIds"])
            existing["latitude"] = ((existing["latitude"] * (count - 1)) + lat) / count
            existing["longitude"] = ((existing["longitude"] * (count - 1)) + lon) / count
    
    stations = []
    for s in stations_by_name.values():
        stations.append({
            "name": s["name"],
            "stopId": s["stopIds"][0],
            "stopIds": s["stopIds"],
            "latitude": s["latitude"],
            "longitude": s["longitude"]
        })
    return stations


@app.get("/api/departures")
async def departures(
    station: str = Query(..., min_length=1),
    stopId: Optional[str] = None,
    stopIds: Optional[str] = None,
    limit: int = Query(20, le=100),
    offset: int = Query(0, ge=0)
):
    """Get ICE departures for a station (deduplicated, future only)."""
    sq = sanitize(station)
    
    now_utc = datetime.now(timezone.utc)
    germany_offset = timedelta(hours=1)
    now_local = now_utc + germany_offset
    current_time_str = now_local.strftime("%H:%M:%S")
    
    if stopIds:
        id_list = [sanitize(sid.strip()) for sid in stopIds.split(",")]
        id_values = ", ".join([f'"{sid}"' for sid in id_list])
        filter_clause = f'FILTER(?id IN ({id_values}))'
    elif stopId:
        filter_clause = f'FILTER(?id = "{stopId}")'
    else:
        filter_clause = f'FILTER(CONTAINS(LCASE(?stopName), LCASE("{sq}")))'
    
    today_str = now_local.strftime("%Y%m%d")
    current_datetime_str = f"{today_str}T{current_time_str}"
    datetime_filter = f'FILTER(?datetime >= "{current_datetime_str}")'
    
    result = await sparql_query(f"""
        PREFIX t: <http://transport.example.org/ontology#>
        SELECT DISTINCT ?line ?direction ?time ?datetime ?platform ?stopName ?id ?routeType WHERE {{
            ?d a t:TransportDeparture ;
               t:hasStopId ?id ;
               t:hasStopName ?stopName ;
               t:hasLine ?line ;
               t:hasDirection ?direction ;
               t:hasPlannedTime ?time ;
               t:hasDateTime ?datetime .
            OPTIONAL {{ ?d t:hasPlatform ?platform }}
            OPTIONAL {{ ?d t:hasRouteType ?routeType }}
            {filter_clause}
            {datetime_filter}
        }} ORDER BY ?datetime LIMIT {limit * 3} OFFSET {offset}
    """)
    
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
                "date": r["datetime"]["value"].split("T")[0], 
                "datetime": r["datetime"]["value"],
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
    await asyncio.sleep(3)
    
    try:
        result = await sparql_query("""
            PREFIX t: <http://transport.example.org/ontology#>
            SELECT (COUNT(?s) AS ?c) WHERE { ?s a t:TransportStop }
        """)
        count = int(result[0].get("c", {}).get("value", 0)) if result else 0
        
        if count == 0:
            print("Database empty, loading ICE GTFS data with YARRRML...")
            r = await load_gtfs_ice_data()
            print(f"Loaded: {r}")
        else:
            print(f"Database has {count} stations")
    except Exception as e:
        print(f"Startup error: {e}")


@app.exception_handler(Exception)
async def error_handler(request, exc):
    return JSONResponse(status_code=500, content={"error": str(exc)})
