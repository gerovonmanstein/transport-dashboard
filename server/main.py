"""
Transport Dashboard API - ICE-Only Optimized
Ultra-lean FastAPI backend for ICE train departures from GTFS data.
"""
from fastapi import FastAPI, Query, WebSocket, WebSocketDisconnect, Request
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
from datetime import datetime, timezone, timedelta
from typing import Optional
from collections import defaultdict

app = FastAPI(title="ICE Transport API", version="2.0.0")

# In-memory storage for trip routes (for visualization)
# Populated during GTFS load
trip_routes_cache: dict = {}  # {trip_id: {"stops": [...], "line": str, "direction": str}}
stops_cache: dict = {}  # {stop_id: {"name": str, "lat": float, "lon": float}}
route_geometry_cache: dict = {}  # {(start_lat,start_lon,end_lat,end_lon): [[lat,lon], ...]}

# OSRM public demo server for route geometry (not actual rail, but follows geography)
# BRouter API for rail routing
BROUTER_URL = "https://brouter.de/brouter"

# Cache for routed geometries: key = "line|direction", value = [[lat, lon], ...]
routed_geometry_cache: dict = {}

# Preload progress tracking: {"current": int, "total": int, "done": bool}
preload_progress: dict = {"current": 0, "total": 0, "done": False}

async def get_route_geometry(coords: list[tuple[float, float]], cache_key: str = None) -> list[list[float]]:
    """
    Get actual route geometry between a list of coordinates using BRouter (Rail Profile).
    Falls back to straight lines if API fails.
    Uses caching to avoid redundant API calls.
    """
    if len(coords) < 2:
        return [[c[0], c[1]] for c in coords]
    
    # Check cache first
    if cache_key and cache_key in routed_geometry_cache:
        return routed_geometry_cache[cache_key]
    
    # Build BRouter URL with all coordinates
    # Format: lon,lat|lon,lat|...
    # Input coords are [lat, lon]
    coord_str = "|".join([f"{lon},{lat}" for lat, lon in coords])
    
    params = {
        "lonlats": coord_str,
        "profile": "rail",
        "alternativeidx": "0",
        "format": "geojson"
    }
    
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.get(BROUTER_URL, params=params)
            if response.status_code == 200:
                data = response.json()
                if "features" in data and len(data["features"]) > 0:
                    # BRouter returns GeoJSON [lon, lat]
                    geom = data["features"][0]["geometry"]["coordinates"]
                    # Convert to [lat, lon]
                    result = [[coord[1], coord[0]] for coord in geom]
                    # Cache the result
                    if cache_key:
                        routed_geometry_cache[cache_key] = result
                    return result
    except Exception as e:
        print(f"Routing request failed: {e}")
    
    # Fallback to straight lines
    return [[c[0], c[1]] for c in coords]


async def save_route_to_db(cache_key: str, geometry: list) -> bool:
    """Save a cached route to Oxigraph as RDF."""
    import json
    from urllib.parse import quote
    
    # Escape the cache_key for URI and geometry as JSON
    route_uri = f"http://transport.example.org/route/{quote(cache_key, safe='')}"
    geometry_json = json.dumps(geometry).replace('\\', '\\\\').replace('"', '\\"')
    
    # Parse line and direction from cache_key
    parts = cache_key.split('|', 1)
    line = parts[0] if len(parts) > 0 else ""
    direction = parts[1] if len(parts) > 1 else ""
    
    update = f"""
        PREFIX t: <http://transport.example.org/ontology#>
        INSERT DATA {{
            <{route_uri}> a t:CachedRoute ;
                t:hasLine "{line}" ;
                t:hasDirection "{direction}" ;
                t:hasGeometry "{geometry_json}" .
        }}
    """
    return await sparql_update(update)


async def load_cached_routes_from_db():
    """Load all cached routes from Oxigraph into memory."""
    global routed_geometry_cache
    import json
    
    result = await sparql_query("""
        PREFIX t: <http://transport.example.org/ontology#>
        SELECT ?line ?direction ?geometry WHERE {
            ?r a t:CachedRoute ;
               t:hasLine ?line ;
               t:hasDirection ?direction ;
               t:hasGeometry ?geometry .
        }
    """)
    
    loaded = 0
    for r in result:
        line = r.get("line", {}).get("value", "")
        direction = r.get("direction", {}).get("value", "")
        geometry_json = r.get("geometry", {}).get("value", "")
        
        if line and geometry_json:
            cache_key = f"{line}|{direction}"
            try:
                routed_geometry_cache[cache_key] = json.loads(geometry_json)
                loaded += 1
            except json.JSONDecodeError:
                pass
    
    print(f"Loaded {loaded} cached routes from database")


async def save_trip_routes_cache_to_db():
    """Save trip_routes_cache to Oxigraph for fast restarts."""
    import json
    
    if not trip_routes_cache:
        return False
    
    # Serialize the entire cache as JSON
    cache_json = json.dumps(trip_routes_cache).replace('\\', '\\\\').replace('"', '\\"')
    
    # Delete any existing cache entry first
    await sparql_update("""
        PREFIX t: <http://transport.example.org/ontology#>
        DELETE WHERE { ?s a t:TripRoutesCache ; ?p ?o }
    """)
    
    # Insert the new cache
    update = f"""
        PREFIX t: <http://transport.example.org/ontology#>
        INSERT DATA {{
            <http://transport.example.org/cache/trip_routes> a t:TripRoutesCache ;
                t:hasData "{cache_json}" .
        }}
    """
    result = await sparql_update(update)
    if result:
        print(f"Saved trip_routes_cache to database ({len(trip_routes_cache)} trips)")
    return result


async def load_trip_routes_cache_from_db() -> bool:
    """Load trip_routes_cache from Oxigraph. Returns True if cache was loaded."""
    global trip_routes_cache, stops_cache
    import json
    
    result = await sparql_query("""
        PREFIX t: <http://transport.example.org/ontology#>
        SELECT ?data WHERE {
            ?s a t:TripRoutesCache ;
               t:hasData ?data .
        }
    """)
    
    if result and result[0].get("data", {}).get("value"):
        try:
            cache_json = result[0]["data"]["value"]
            trip_routes_cache = json.loads(cache_json)
            print(f"Loaded trip_routes_cache from database ({len(trip_routes_cache)} trips)")
            
            # Also populate stops_cache from the trips
            for trip_id, route in trip_routes_cache.items():
                for stop in route.get("stops", []):
                    if stop.get("stop_id") and stop.get("name"):
                        stops_cache[stop["stop_id"]] = {
                            "name": stop.get("name", ""),
                            "lat": stop.get("lat", 0),
                            "lon": stop.get("lon", 0)
                        }
            print(f"Populated stops_cache ({len(stops_cache)} stops)")
            return True
        except json.JSONDecodeError as e:
            print(f"Failed to parse trip_routes_cache: {e}")
    
    return False


app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

OXIGRAPH_URL = os.getenv("OXIGRAPH_URL", "http://oxigraph:3030")
GTFS_URL = "https://download.gtfs.de/germany/free/latest.zip"

# --- Helpers ---

import unicodedata

def sanitize(s: str) -> str:
    """Sanitize input for SPARQL with Unicode normalization."""
    if not s:
        return ""
    normalized = unicodedata.normalize('NFC', s)
    return re.sub(r'[\'"\\\n\r]', '', normalized)[:100]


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
                # ICE filter: route names starting with ICE, IC, EC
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
        germany_offset = timedelta(hours=1)  # CET, simplified
        now_local = now_utc + germany_offset
        today = now_local.date()
        tomorrow = today + timedelta(days=1)
        today_str = today.strftime("%Y%m%d")
        tomorrow_str = tomorrow.strftime("%Y%m%d")
        day_of_week = now_local.weekday()  # 0=Monday
        tomorrow_dow = (day_of_week + 1) % 7
        
        print(f"Loading data for today ({today}) and tomorrow ({tomorrow})")
        
        # Load calendar to find active services for today and tomorrow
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
                    
                    # Check if service is active today
                    if start <= today_str <= end and row.get(day_names[day_of_week], "0") == "1":
                        services_today.add(service_id)
                    # Check if service is active tomorrow
                    if start <= tomorrow_str <= end and row.get(day_names[tomorrow_dow], "0") == "1":
                        services_tomorrow.add(service_id)
        except Exception as e:
            print(f"Calendar.txt not found or error: {e}, using all services")
            services_today = None  # Will use all trips if calendar not available
            services_tomorrow = None
        
        print(f"Active services: {len(services_today) if services_today else 'all'} today, {len(services_tomorrow) if services_tomorrow else 'all'} tomorrow")
        
        # Load trips for ICE routes
        trips = {}
        with z.open("trips.txt") as f:
            reader = csv.DictReader(io.TextIOWrapper(f, encoding='utf-8-sig'))
            for row in reader:
                if row["route_id"] in routes:
                    service_id = row.get("service_id", "")
                    # Determine which days this trip runs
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
        
        # Populate in-memory caches for visualization
        global trip_routes_cache, stops_cache
        stops_cache.clear()
        trip_routes_cache.clear()
        
        # Cache stops with coordinates
        for stop_id, stop_data in stops.items():
            stops_cache[stop_id] = {
                "name": stop_data["name"],
                "lat": float(stop_data["lat"]),
                "lon": float(stop_data["lon"])
            }
        
        # Cache trip routes (ordered stops with coordinates)
        for trip_id, st_list in stop_times_by_trip.items():
            sorted_stops = sorted(st_list, key=lambda x: x["sequence"])
            trip_info = trips.get(trip_id, {})
            route_stops = []
            for st in sorted_stops:
                stop = stops.get(st["stop_id"], {})
                if stop:
                    route_stops.append({
                        "stop_id": st["stop_id"],
                        "name": stop.get("name", ""),
                        "lat": float(stop.get("lat", 0)),
                        "lon": float(stop.get("lon", 0)),
                        "arrival": st.get("arrival", ""),
                        "departure": st.get("departure", ""),
                        "sequence": st["sequence"]
                    })
            
            if route_stops:
                trip_routes_cache[trip_id] = {
                    "stops": route_stops,
                    "line": trip_info.get("train_name", "ICE"),
                    "direction": trip_destinations.get(trip_id, ""),
                    "route_type": trip_info.get("route_type", "ICE")
                }
        
        print(f"Cached {len(trip_routes_cache)} trip routes for visualization")
        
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
        
        # Build departures from stop_times - create records for today AND tomorrow
        all_departures = []
        for trip_id, st_list in stop_times_by_trip.items():
            trip = trips.get(trip_id, {})
            destination = trip_destinations.get(trip_id, "")
            train_name = trip.get("train_name", "ICE")
            route_type = trip.get("route_type", "ICE")
            runs_today = trip.get("runs_today", False)
            runs_tomorrow = trip.get("runs_tomorrow", False)
            today_date = trip.get("today_date", today_str)
            tomorrow_date = trip.get("tomorrow_date", tomorrow_str)
            
            for st in st_list:
                stop = stops.get(st["stop_id"], {})
                stop_name = stop.get("name", "")
                platform = stop.get("platform", "")
                dep_time = st["departure"] or st["arrival"]
                
                # Skip if this is the final stop or no time
                if dep_time and stop_name and destination and stop_name != destination:
                    base_dep = {
                        "stop_id": st["stop_id"],
                        "stop_name": stop_name,
                        "line": train_name,
                        "route_type": route_type,
                        "direction": destination,
                        "platform": platform,
                        "trip_id": trip_id
                    }
                    
                    # Create departure for today if trip runs today
                    if runs_today:
                        all_departures.append({
                            **base_dep,
                            "time": dep_time,
                            "date": today_date,
                            "datetime": f"{today_date}T{dep_time}"  # For sorting: 20251215T16:30:00
                        })
                    
                    # Create departure for tomorrow if trip runs tomorrow
                    if runs_tomorrow:
                        all_departures.append({
                            **base_dep,
                            "time": dep_time,
                            "date": tomorrow_date,
                            "datetime": f"{tomorrow_date}T{dep_time}"
                        })
        
        # Sort by datetime to get proper chronological order
        all_departures.sort(key=lambda x: x["datetime"])
        
        print(f"Total departures to insert (2 days): {len(all_departures)}")
        
        # Limit and insert departures in batches (increased limit for 2 days of data)
        limited_departures = all_departures[:30000]
        for i in range(0, len(limited_departures), batch_size):
            batch = limited_departures[i:i+batch_size]
            triples = []
            for j, dep in enumerate(batch):
                line = sanitize(dep["line"])
                direction = sanitize(dep["direction"])
                stop_name = sanitize(dep["stop_name"])
                platform = sanitize(dep["platform"])
                route_type = sanitize(dep["route_type"])
                datetime_val = sanitize(dep["datetime"])
                
                triples.append(f'''<http://transport.example.org/departure/{i+j}> a t:TransportDeparture ;
    t:hasStopId "{dep["stop_id"]}" ;
    t:hasStopName "{stop_name}" ;
    t:hasLine "{line}" ;
    t:hasRouteType "{route_type}" ;
    t:hasDirection "{direction}" ;
    t:hasPlannedTime "{dep["time"]}" ;
    t:hasDateTime "{datetime_val}" ;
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
    """Get service status with data freshness info."""
    oxigraph_ok = False
    station_count = 0
    departure_count = 0
    
    try:
        # Get station count
        result = await sparql_query("""
            PREFIX t: <http://transport.example.org/ontology#>
            SELECT (COUNT(DISTINCT ?s) AS ?c) WHERE { ?s a t:TransportStop }
        """)
        if result:
            station_count = int(result[0].get("c", {}).get("value", 0))
            oxigraph_ok = True
        
        # Get departure count
        dep_result = await sparql_query("""
            PREFIX t: <http://transport.example.org/ontology#>
            SELECT (COUNT(?d) AS ?c) WHERE { ?d a t:TransportDeparture }
        """)
        if dep_result:
            departure_count = int(dep_result[0].get("c", {}).get("value", 0))
    except:
        pass
    
    # Data is considered fresh if we have both stations and departures
    data_loaded = station_count > 0 and departure_count > 0
    
    return {
        "apiServer": {"ready": True, "port": 8080, "name": "FastAPI", "language": "Python"},
        "oxigraph": {"ready": oxigraph_ok, "port": 3030, "error": None},
        "stationIndex": {"ready": station_count > 0, "stationCount": station_count},
        "departureData": {"loaded": departure_count > 0, "count": departure_count},
        "allServicesReady": oxigraph_ok and data_loaded,
        "preloadProgress": preload_progress
    }


@app.websocket("/ws/status")
async def websocket_status(websocket: WebSocket):
    """WebSocket endpoint for real-time status and stats updates."""
    await websocket.accept()
    try:
        while True:
            # Get current status and stats
            status_data = await status()
            stats_data = await gtfs_stats()
            combined_data = {
                **status_data,
                "gtfsStats": stats_data
            }
            await websocket.send_json(combined_data)
            # Wait 3 seconds before next update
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
    
    # Build current datetime string for filtering (YYYYMMDDTHH:MM:SS)
    today_str = now_local.strftime("%Y%m%d")
    current_datetime_str = f"{today_str}T{current_time_str}"
    
    # Filter departures to show only those after current datetime
    datetime_filter = f'FILTER(?datetime >= "{current_datetime_str}")'
    
    # Request more than needed to account for duplicates we'll filter out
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


@app.get("/api/trip/{trip_id}/route")
async def get_trip_route(trip_id: str):
    """Get the route for a specific trip (for drawing polylines)."""
    if trip_id not in trip_routes_cache:
        return {"error": "Trip not found", "tripId": trip_id}
    
    route = trip_routes_cache[trip_id]
    coordinates = [[s["lat"], s["lon"]] for s in route["stops"] if s["lat"] != 0 and s["lon"] != 0]
    
    return {
        "tripId": trip_id,
        "line": route["line"],
        "direction": route["direction"],
        "routeType": route.get("route_type", "ICE"),
        "coordinates": coordinates,
        "stops": [{"name": s["name"], "arrival": s["arrival"], "departure": s["departure"]} for s in route["stops"]]
    }


@app.get("/api/active-trains")
async def get_active_trains(stationId: Optional[str] = None, stationName: Optional[str] = None):
    """Get currently active trains with interpolated positions."""
    from datetime import datetime, timezone, timedelta
    import math
    
    # Get current time in Germany
    now_utc = datetime.now(timezone.utc)
    germany_offset = timedelta(hours=1)
    now_local = now_utc + germany_offset
    current_time_str = now_local.strftime("%H:%M:%S")
    
    def time_to_minutes(time_str: str) -> int:
        """Convert HH:MM:SS to minutes from midnight."""
        if not time_str:
            return 0
        parts = time_str.split(":")
        hours = int(parts[0])
        minutes = int(parts[1]) if len(parts) > 1 else 0
        return hours * 60 + minutes
    
    current_minutes = time_to_minutes(current_time_str)
    active_trains = []
    
    # Find trains that are currently "in motion"
    # A train is in motion if current time is between departure from one stop and arrival at next
    for trip_id, route in trip_routes_cache.items():
        stops = route["stops"]
        if len(stops) < 2:
            continue
        
        # Check if this trip passes through the selected station
        if stationId:
            station_in_route = any(s["stop_id"] == stationId for s in stops)
            if not station_in_route:
                continue
        
        # Find which segment the train is currently on
        for i in range(len(stops) - 1):
            prev_stop = stops[i]
            next_stop = stops[i + 1]
            
            dep_time = prev_stop.get("departure") or prev_stop.get("arrival")
            arr_time = next_stop.get("arrival") or next_stop.get("departure")
            
            if not dep_time or not arr_time:
                continue
            
            dep_minutes = time_to_minutes(dep_time)
            arr_minutes = time_to_minutes(arr_time)
            
            # Handle overnight trips
            if arr_minutes < dep_minutes:
                arr_minutes += 24 * 60
            
            # Check if train is currently on this segment
            check_minutes = current_minutes
            if check_minutes < dep_minutes and dep_minutes > 12 * 60:
                check_minutes += 24 * 60  # Handle after midnight
            
            if dep_minutes <= check_minutes <= arr_minutes:
                # Calculate interpolated position
                segment_duration = arr_minutes - dep_minutes
                if segment_duration > 0:
                    progress = (check_minutes - dep_minutes) / segment_duration
                else:
                    progress = 0.5
                
                # Linear interpolation
                lat = prev_stop["lat"] + (next_stop["lat"] - prev_stop["lat"]) * progress
                lon = prev_stop["lon"] + (next_stop["lon"] - prev_stop["lon"]) * progress
                
                if lat != 0 and lon != 0:
                    # Build past and future route segments
                    past_route = []
                    future_route = []
                    
                    # Past route: all stops before current position + current position
                    for j in range(i + 1):
                        s = stops[j]
                        if s["lat"] != 0 and s["lon"] != 0:
                            past_route.append([s["lat"], s["lon"]])
                    past_route.append([lat, lon])  # Add current position
                    
                    # Future route: current position + all stops after current segment
                    future_route.append([lat, lon])  # Start from current position
                    for j in range(i + 1, len(stops)):
                        s = stops[j]
                        if s["lat"] != 0 and s["lon"] != 0:
                            future_route.append([s["lat"], s["lon"]])
                    
                    active_trains.append({
                        "tripId": trip_id,
                        "line": route["line"],
                        "direction": route["direction"],
                        "routeType": route.get("route_type", "ICE"),
                        "position": [lat, lon],
                        "progress": round(progress, 2),
                        "prevStop": prev_stop["name"],
                        "nextStop": next_stop["name"],
                        "departureTime": dep_time,
                        "arrivalTime": arr_time,
                        "pastRoute": past_route,
                        "futureRoute": future_route
                    })
                break  # Only report one position per train
    
    # Limit results
    return active_trains[:100]


@app.get("/api/train-route/{line}/{direction}")
async def get_routed_train_path(line: str, direction: str):
    """
    Get OSRM-routed geometry for a specific train's route.
    Returns actual geographic path instead of straight lines between stations.
    """
    from urllib.parse import unquote
    line = unquote(line)
    direction = unquote(direction)
    
    # Find a matching train in the cache
    matching_route = None
    for trip_id, route in trip_routes_cache.items():
        if route.get("line") == line and route.get("direction") == direction:
            matching_route = route
            break
    
    if not matching_route:
        return {"error": "Train not found", "line": line, "direction": direction}
    
    stops = matching_route.get("stops", [])
    if len(stops) < 2:
        return {"error": "Not enough stops", "line": line}
    
    # Get station coordinates
    coords = []
    for stop in stops:
        if stop.get("lat") and stop.get("lon") and stop["lat"] != 0 and stop["lon"] != 0:
            coords.append((stop["lat"], stop["lon"]))
    
    if len(coords) < 2:
        return {"error": "Not enough valid coordinates"}
    
    # Get routed geometry from BRouter (with caching)
    cache_key = f"{line}|{direction}"
    geometry = await get_route_geometry(coords, cache_key)
    
    return {
        "line": line,
        "direction": direction,
        "geometry": geometry,
        "stops": [{"name": s.get("name", ""), "lat": s.get("lat"), "lon": s.get("lon")} for s in stops if s.get("lat")]
    }


@app.post("/api/prefetch-routes")
async def prefetch_routes(request: Request):
    """Priority prefetch routes for given departures (called when station is selected)."""
    import asyncio
    
    body = await request.json()
    routes_to_prefetch = body.get("routes", [])  # List of {line, direction}
    
    if not routes_to_prefetch:
        return {"status": "no routes to prefetch"}
    
    # Limit to first 10 to avoid overload
    routes_to_prefetch = routes_to_prefetch[:10]
    
    async def prefetch_one(route):
        line = route.get("line", "")
        direction = route.get("direction", "")
        cache_key = f"{line}|{direction}"
        
        # Skip if already cached
        if cache_key in routed_geometry_cache:
            return cache_key, True
        
        # Find matching route in trip cache
        for trip_id, tr in trip_routes_cache.items():
            if tr.get("line") == line and tr.get("direction") == direction:
                stops = tr.get("stops", [])
                coords = [(s["lat"], s["lon"]) for s in stops if s.get("lat") and s.get("lon") and s["lat"] != 0]
                if len(coords) >= 2:
                    geometry = await get_route_geometry(coords, cache_key)
                    if geometry and len(geometry) > 2:
                        await save_route_to_db(cache_key, geometry)
                    return cache_key, True
                break
        return cache_key, False
    
    # Prefetch all routes in parallel (high priority)
    results = await asyncio.gather(*[prefetch_one(r) for r in routes_to_prefetch])
    prefetched = sum(1 for _, success in results if success)
    
    return {"status": "ok", "prefetched": prefetched, "total": len(routes_to_prefetch)}


@app.on_event("startup")
async def startup():
    """
    Non-blocking startup: Server starts immediately, data loads in background.
    Check /api/status for loading progress.
    """
    import asyncio
    
    print("Server starting (data will load in background)...")
    
    # Start background data loading task
    asyncio.create_task(background_data_load())
    
    print("Server ready! Data loading in background...")


async def background_data_load():
    """Background task to load data without blocking server startup."""
    import asyncio
    
    # Wait a bit for Oxigraph to be ready
    await asyncio.sleep(3)
    
    try:
        print("Background: Checking Oxigraph connection...")
        
        # Try to load trip_routes_cache from database (fast restart)
        cache_loaded = await load_trip_routes_cache_from_db()
        
        if not cache_loaded:
            # No cached data - do full GTFS load
            print("Background: No cached data, loading ICE GTFS data...")
            r = await load_gtfs_ice_data()
            print(f"Background: Loaded: {r}")
            
            # Save trip_routes_cache for next restart
            await save_trip_routes_cache_to_db()
        
        print("Background: Data load complete!")
        
        # Load cached routes from database (persisted across restarts)
        await load_cached_routes_from_db()
        
        # Pre-warm route cache in background (non-blocking)
        asyncio.create_task(prewarm_route_cache())

    except Exception as e:
        print(f"Background data load error: {e}")


async def warm_caches_from_db():
    """Warm in-memory caches from existing database data (fast restart)."""
    global stops_cache, trip_routes_cache
    
    # Load stops into cache
    stops_result = await sparql_query("""
        PREFIX t: <http://transport.example.org/ontology#>
        SELECT ?id ?name ?lat ?lon WHERE {
            ?s a t:TransportStop ;
               t:hasStopId ?id ;
               t:hasName ?name .
            OPTIONAL { ?s t:hasLatitude ?lat ; t:hasLongitude ?lon }
        }
    """)
    for r in stops_result:
        stop_id = r.get("id", {}).get("value", "")
        if stop_id:
            stops_cache[stop_id] = {
                "name": r.get("name", {}).get("value", ""),
                "lat": float(r.get("lat", {}).get("value", 0) or 0),
                "lon": float(r.get("lon", {}).get("value", 0) or 0)
            }
    
    # Load trip routes into cache
    trips_result = await sparql_query("""
        PREFIX t: <http://transport.example.org/ontology#>
        SELECT DISTINCT ?tripId ?line ?direction ?routeType WHERE {
            ?d a t:TransportDeparture ;
               t:hasTripId ?tripId ;
               t:hasLine ?line ;
               t:hasHeadsign ?direction ;
               t:hasRouteType ?routeType .
        } LIMIT 5000
    """)
    
    # For each trip, get stops (simplified - gets all stops for the trip)
    for r in trips_result:
        trip_id = r.get("tripId", {}).get("value", "")
        if trip_id and trip_id not in trip_routes_cache:
            trip_routes_cache[trip_id] = {
                "line": r.get("line", {}).get("value", ""),
                "direction": r.get("direction", {}).get("value", ""),
                "route_type": r.get("routeType", {}).get("value", ""),
                "stops": []  # Would need to query stop_times, simplified for speed
            }
    
    print(f"Warmed caches: {len(stops_cache)} stops, {len(trip_routes_cache)} trips")


async def prewarm_route_cache():
    """Pre-compute BRouter routes for all trains (runs in background)."""
    global preload_progress
    import asyncio
    
    print("Starting route cache pre-warming (background)...")
    warmed = 0
    
    # Count unique routes first to set total
    seen_routes = set()
    routes_to_warm = []
    for trip_id, route in trip_routes_cache.items():
        cache_key = f"{route.get('line', '')}|{route.get('direction', '')}"
        if cache_key in seen_routes or cache_key in routed_geometry_cache:
            continue
        seen_routes.add(cache_key)
        
        stops = route.get("stops", [])
        coords = [(s["lat"], s["lon"]) for s in stops if s.get("lat") and s.get("lon") and s["lat"] != 0]
        
        if len(coords) >= 2:
            routes_to_warm.append((cache_key, coords))
    
    total = len(routes_to_warm)
    preload_progress = {"current": 0, "total": total, "done": False}
    
    # Pre-warm routes
    for cache_key, coords in routes_to_warm:
        try:
            geometry = await get_route_geometry(coords, cache_key)
            # Save to database for persistence
            if geometry and len(geometry) > 2:
                await save_route_to_db(cache_key, geometry)
            warmed += 1
            preload_progress["current"] = warmed
            if warmed % 10 == 0:
                print(f"Pre-warmed {warmed}/{total} routes...")
            # Minimal delay to avoid rate limiting
            await asyncio.sleep(0.1)
        except Exception as e:
            print(f"Pre-warm failed for {cache_key}: {e}")
    
    preload_progress["done"] = True
    print(f"Route cache pre-warming complete: {warmed} routes cached")


@app.exception_handler(Exception)
async def error_handler(request, exc):
    return JSONResponse(status_code=500, content={"error": str(exc)})
