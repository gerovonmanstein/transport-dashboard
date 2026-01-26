"""
Transport Dashboard API - Minimal YARRRML-based
FastAPI backend for ICE train departures using morph-kgc for RDF generation.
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
import tempfile
import shutil
from datetime import datetime, timezone, timedelta
from zoneinfo import ZoneInfo
import asyncio
import os
import uvicorn
import httpx

from typing import Optional
from collections import defaultdict
import morph_kgc

app = FastAPI(title="ICE Transport API", version="3.0.0")

# In-memory caches
trip_routes_cache: dict = {}
stops_cache: dict = {}
routed_geometry_cache: dict = {}
preload_progress: dict = {"current": 0, "total": 0, "done": False}

# Data freshness config
DATA_MAX_AGE_HOURS = 24
last_gtfs_refresh: Optional[datetime] = None

# Real-time delays cache: {trip_id: delay_minutes}
rt_delays: dict = {}
GTFS_RT_URL = "https://realtime.gtfs.de/realtime-free.pb"

# Status Cache
# Status Cache
cached_status = {
    "apiServer": {"ready": True, "port": 8080, "name": "FastAPI"},
    "oxigraph": {"ready": False, "port": 3030},
    "stationIndex": {"ready": False, "stationCount": 0},
    "departureData": {"loaded": False, "count": 0},
    "realtimeData": {"active": False, "entries": 0},
    "allServicesReady": False,
    "preloadProgress": {"current": 0, "total": 0, "done": False},
    "gtfsStats": {"stops": 0, "routes": 0, "departures": 0},
    "dbStats": {"departures": 0},
    "dbLoadingProgress": {"current": 0, "total": 0, "done": False},
    "lastGtfsSync": {"timestamp": datetime.now(ZoneInfo("Europe/Berlin")).isoformat(), "success": True, "error": None},
    "lastDbSync": {"timestamp": None, "success": None}
}

app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


# DB Open Data API Client
DB_CLIENT_ID = os.getenv("DB_CLIENT_ID")
DB_CLIENT_SECRET = os.getenv("DB_CLIENT_SECRET")
DB_API_BASE = "https://apis.deutschebahn.com/db-api-marketplace/apis/timetables/v1"

class DBOpenDataClient:
    """Client for Deutsche Bahn Open Data API."""
    def __init__(self):
        self.headers = {
            "DB-Client-Id": DB_CLIENT_ID,
            "DB-Api-Key": DB_CLIENT_SECRET,
            "accept": "application/xml"
        }

    async def get_plan(self, eva_no, date, hour):
        """Fetch planned data (Plan)."""
        url = f"{DB_API_BASE}/plan/{eva_no}/{date}/{hour}"
        async with httpx.AsyncClient() as client:
            r = await client.get(url, headers=self.headers)
            if r.status_code == 200:
                return r.content
            return None

    async def get_fchg(self, eva_no):
        """Fetch full changes (fchg)."""
        url = f"{DB_API_BASE}/fchg/{eva_no}"
        async with httpx.AsyncClient() as client:
            r = await client.get(url, headers=self.headers)
            if r.status_code == 200:
                return r.content
            return None
    
    async def fetch_timetables(self, eva_no):
        """Fetch and merge Plan and Changes for current and next hour."""
        import xml.etree.ElementTree as ET
        now = datetime.now(ZoneInfo("Europe/Berlin"))
        
        # Hours to fetch: Current + Next
        hours_to_fetch = [now, now + timedelta(hours=1)]
        
        all_triples = []
        
        # Fetch changes once (usually covers valid window)
        fchg_xml = await self.get_fchg(eva_no)
        
        changes_map = {}
        if fchg_xml:
            try:
                root = ET.fromstring(fchg_xml)
                for s_elem in root.findall('.//s'):
                    trip_id = s_elem.get('id')
                    for timetable_elem in s_elem.findall('.//timetable'):
                        for stop_elem in timetable_elem.findall('.//s'):
                            stop_id = stop_elem.get('eva')
                            if trip_id and stop_id:
                                changes_map[(trip_id, stop_id)] = stop_elem
            except Exception as e:
                print(f"Error parsing fchg XML: {e}")
        
        # Fetch plan for each hour
        for hour_dt in hours_to_fetch:
            date_str = hour_dt.strftime("%y%m%d")
            hour_str = hour_dt.strftime("%H")
            
            plan_xml = await self.get_plan(eva_no, date_str, hour_str)
            if plan_xml:
                try:
                    triples = self._parse_plan_xml(plan_xml, eva_no, changes_map)
                    all_triples.extend(triples)
                except Exception as e:
                    print(f"Error parsing plan XML: {e}")
        
        if all_triples:
            return '\n'.join(all_triples) + '\n'
        return ""
    
    def _parse_plan_xml(self, xml_content, eva_no, changes_map):
        """Parse DB API XML and convert to RDF triples."""
        import xml.etree.ElementTree as ET
        root = ET.fromstring(xml_content)
        triples = []
        
        for s_elem in root.findall('.//s'):
            trip_id = s_elem.get('id')
            if not trip_id:
                continue
            
            # Get planned data
            dp = s_elem.find('.//dp')
            ar = s_elem.find('.//ar')
            
            if dp is not None:
                planned_time_str = dp.get('pt')
                platform = dp.get('pp', '')
                line = dp.get('l', '')
                direction_path = dp.get('ppth', '')
                
                # Apply changes if available
                change_elem = changes_map.get((trip_id, eva_no))
                if change_elem:
                    dp_change = change_elem.find('.//dp')
                    if dp_change is not None:
                        planned_time_str = dp_change.get('pt', planned_time_str)
                        platform = dp_change.get('pp', platform)
                
                if planned_time_str:
                    try:
                        # Parse time: YYMMDDHHmm
                        planned_dt = datetime.strptime(planned_time_str, '%y%m%d%H%M')
                        planned_dt = planned_dt.replace(tzinfo=ZoneInfo("Europe/Berlin"))
                        
                        direction = direction_path.split('|')[-1] if direction_path else "Unknown"
                        
                        dep_uri = f"http://transport.example.org/departure/{trip_id}_{eva_no}"
                        
                        triples.append(f'<{dep_uri}> a t:TransportDeparture .')
                        triples.append(f'<{dep_uri}> t:atStation <http://transport.example.org/station/{eva_no}> .')
                        triples.append(f'<{dep_uri}> t:hasLine "{line}" .')
                        triples.append(f'<{dep_uri}> t:hasDirection "{direction}" .')
                        triples.append(f'<{dep_uri}> t:hasPlannedTime "{planned_dt.isoformat()}"^^xsd:dateTime .')
                        triples.append(f'<{dep_uri}> t:hasDelay "0"^^xsd:integer .')
                        if platform:
                            triples.append(f'<{dep_uri}> t:hasPlatform "{platform}" .')
                        triples.append(f'<{dep_uri}> t:hasSource "DB_API" .')
                    except Exception as e:
                        print(f"Error parsing departure: {e}")
        
        return triples

db_client = DBOpenDataClient()

async def background_db_fetch():
    """Fetch DB data for all mapped stations in background."""
    print("Starting Background DB Fetch...")
    total = len(GTFS_TO_EVA)
    current = 0
    cached_status["dbLoadingProgress"]["total"] = total
    
    for gtfs_id, eva_no in GTFS_TO_EVA.items():
        try:
            print(f"Background DB: Fetching {gtfs_id} -> {eva_no}")
            rdf = await db_client.fetch_timetables(eva_no)
            if rdf:
                 await sparql_update(f"""
                     PREFIX t: <http://transport.example.org/ontology#>
                     PREFIX xsd: <http://www.w3.org/2001/XMLSchema#>
                     INSERT DATA {{ {rdf} }}
                 """)
            current += 1
            cached_status["dbLoadingProgress"]["current"] = current
            # Rate limit / Visual Pacing
            await asyncio.sleep(2) 
        except Exception as e:
            print(f"Background DB Error ({eva_no}): {e}")
            
    # Update sync status
    cached_status["lastDbSync"] = {
        "timestamp": datetime.now(ZoneInfo("Europe/Berlin")).isoformat(),
        "success": True  # If we got here without major exception
    }
    cached_status["dbLoadingProgress"]["done"] = True
    print("Background DB Fetch Complete!")

# Configuration
OXIGRAPH_URL = os.getenv("OXIGRAPH_URL", "http://oxigraph:3030")
# Updated to working GTFS.de free feed URL (Long Distance Rail)
GTFS_URL = "https://download.gtfs.de/germany/fv_free/latest.zip"
BROUTER_URL = "https://brouter.de/brouter"

# Manual Map for Testing (GTFS Stop ID -> EVA Number)
# These should be verified. Munich Hbf 631852 -> 8000261
GTFS_TO_EVA = {
    "631852": "8000261",  # München Hbf
    "236315": "8000261",  # München Hbf (Alternative)
    "365953": "8000261",  # München Hbf (Alternative)
    "454961": "8011160",  # Berlin Hbf
    "474136": "8002549",  # Hamburg Hbf
    "357908": "8000207",  # Köln Hbf
    "196417": "8000105",  # Frankfurt(Main)Hbf
}


# --- Helpers ---

def sanitize(s: str) -> str:
    """Sanitize input for SPARQL."""
    if not s:
        return ""
    return s.replace('\\', '\\\\').replace('"', '\\"').replace('\n', ' ').replace('\r', '')


async def sparql_query(query: str):
    """Execute SPARQL SELECT query."""
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            r = await client.post(f"{OXIGRAPH_URL}/query", data=query,
                                  headers={"Content-Type": "application/sparql-query", "Accept": "application/json"})
            return r.json().get("results", {}).get("bindings", []) if r.status_code == 200 else []
    except:
        return []


async def sparql_update(update: str):
    """Execute SPARQL UPDATE."""
    try:
        async with httpx.AsyncClient(timeout=60.0) as client:
            r = await client.post(f"{OXIGRAPH_URL}/update", data=update,
                                  headers={"Content-Type": "application/sparql-update"})
            if r.status_code != 204:
                print(f"ERROR: SPARQL UPDATE failed with status {r.status_code}: {r.text[:200]}")
                return False
            return True
    except Exception as e:
        print(f"ERROR: SPARQL UPDATE exception: {e}")
        return False


# --- Route Geometry Caching ---

async def get_route_geometry(coords: list, cache_key: str = None) -> list:
    """Get route geometry using BRouter. Falls back to straight lines."""
    if len(coords) < 2:
        return [[c[0], c[1]] for c in coords]
    
    if cache_key and cache_key in routed_geometry_cache:
        return routed_geometry_cache[cache_key]
    
    try:
        lonlats = "|".join([f"{c[1]},{c[0]}" for c in coords])
        url = f"{BROUTER_URL}?lonlats={lonlats}&profile=rail&alternativeidx=0&format=geojson"
        async with httpx.AsyncClient(timeout=30.0) as client:
            r = await client.get(url)
            if r.status_code == 200:
                geojson = r.json()
                geometry = [[p[1], p[0]] for p in geojson["features"][0]["geometry"]["coordinates"]]
                if cache_key:
                    routed_geometry_cache[cache_key] = geometry
                return geometry
    except:
        pass
    return [[c[0], c[1]] for c in coords]


async def save_route_to_db(cache_key: str, geometry: list):
    """Save cached route to Oxigraph."""
    import json
    geom_json = json.dumps(geometry).replace('\\', '\\\\').replace('"', '\\"')
    safe_key = cache_key.replace('|', '_').replace(' ', '_')
    await sparql_update(f'''
        PREFIX t: <http://transport.example.org/ontology#>
        INSERT DATA {{
            <http://transport.example.org/route/{safe_key}> a t:CachedRoute ;
                t:hasCacheKey "{sanitize(cache_key)}" ;
                t:hasGeometry "{geom_json}" .
        }}
    ''')


async def load_cached_routes_from_db():
    """Load cached routes from Oxigraph."""
    import json
    result = await sparql_query('''
        PREFIX t: <http://transport.example.org/ontology#>
        SELECT ?key ?geom WHERE { ?r a t:CachedRoute ; t:hasCacheKey ?key ; t:hasGeometry ?geom }
    ''')
    for r in result:
        try:
            key = r["key"]["value"]
            routed_geometry_cache[key] = json.loads(r["geom"]["value"])
        except:
            pass
    print(f"Loaded {len(routed_geometry_cache)} cached routes from database")


# --- Trip Routes Cache Persistence ---

async def save_trip_routes_cache_to_db():
    """Save trip_routes_cache to Oxigraph for fast restarts."""
    import json
    if not trip_routes_cache:
        return
    
    cache_data = {"trips": trip_routes_cache, "refreshed_at": last_gtfs_refresh.isoformat() if last_gtfs_refresh else None}
    cache_json = json.dumps(cache_data).replace('\\', '\\\\').replace('"', '\\"')
    
    await sparql_update("PREFIX t: <http://transport.example.org/ontology#> DELETE WHERE { ?s a t:TripRoutesCache ; ?p ?o }")
    await sparql_update(f'''
        PREFIX t: <http://transport.example.org/ontology#>
        INSERT DATA {{ <http://transport.example.org/cache/trip_routes> a t:TripRoutesCache ; t:hasData "{cache_json}" . }}
    ''')
    print(f"Saved trip_routes_cache ({len(trip_routes_cache)} trips)")


async def load_trip_routes_cache_from_db() -> bool:
    """Load trip_routes_cache from Oxigraph. Returns True if loaded."""
    global trip_routes_cache, stops_cache, last_gtfs_refresh
    import json
    
    result = await sparql_query('''
        PREFIX t: <http://transport.example.org/ontology#>
        SELECT ?data WHERE { ?s a t:TripRoutesCache ; t:hasData ?data }
    ''')
    
    if result and result[0].get("data", {}).get("value"):
        try:
            cache_data = json.loads(result[0]["data"]["value"])
            if "trips" in cache_data:
                trip_routes_cache = cache_data["trips"]
                if cache_data.get("refreshed_at"):
                    last_gtfs_refresh = datetime.fromisoformat(cache_data["refreshed_at"])
            else:
                trip_routes_cache = cache_data
            
            for route in trip_routes_cache.values():
                for stop in route.get("stops", []):
                    if stop.get("stop_id"):
                        stops_cache[stop["stop_id"]] = {"name": stop.get("name", ""), "lat": stop.get("lat", 0), "lon": stop.get("lon", 0)}
            
            # Update sync status
            try:
                cached_status["lastGtfsSync"] = {
                    "timestamp": last_gtfs_refresh.isoformat() if last_gtfs_refresh else datetime.now(ZoneInfo("Europe/Berlin")).isoformat(),
                    "success": True,
                    "error": None
                }
                print(f"Set lastGtfsSync status: {cached_status['lastGtfsSync']['timestamp']}")
            except Exception as e:
                print(f"ERROR setting lastGtfsSync: {e}")
            
            print(f"Loaded trip_routes_cache ({len(trip_routes_cache)} trips)")
            return True
        except Exception as e:
            print(f"ERROR loading trip_routes_cache: {e}")
            pass
    return False


# --- GTFS Loader with YARRRML ---

async def load_gtfs_ice_data():
    """Download GTFS and load ICE data using morph-kgc/YARRRML."""
    global trip_routes_cache, stops_cache, last_gtfs_refresh
    
    print("Downloading GTFS data (old data remains available)...")
    
    try:
        async with httpx.AsyncClient(timeout=180.0) as client:
            r = await client.get(GTFS_URL)
            if r.status_code != 200:
                error_msg = f"HTTP {r.status_code}"
                cached_status["lastGtfsSync"] = {
                    "timestamp": datetime.now(ZoneInfo("Europe/Berlin")).isoformat(),
                    "success": False,
                    "error": error_msg
                }
                return {"error": "Download failed"}
        
        z = zipfile.ZipFile(io.BytesIO(r.content))
        
        # Get date info
        now = datetime.now(ZoneInfo("Europe/Berlin"))
        today, tomorrow = now.date(), now.date() + timedelta(days=1)
        today_str, tomorrow_str = today.strftime("%Y%m%d"), tomorrow.strftime("%Y%m%d")
        
        # Load routes - filter ICE/IC/EC
        routes = {}
        with z.open("routes.txt") as f:
            for row in csv.DictReader(io.TextIOWrapper(f, encoding='utf-8-sig')):
                name = row.get("route_short_name", "") or row.get("route_long_name", "")
                if any(name.upper().startswith(p) for p in ["ICE", "IC ", "EC ", "IC-", "EC-"]):
                    routes[row["route_id"]] = {"name": name, "type": row.get("route_type", "2")}
        
        print(f"Found {len(routes)} ICE/IC/EC routes")
        if not routes:
            return {"error": "No ICE routes found"}
        
        # Load calendar
        day_names = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
        services_today, services_tomorrow = set(), set()
        try:
            with z.open("calendar.txt") as f:
                for row in csv.DictReader(io.TextIOWrapper(f, encoding='utf-8-sig')):
                    sid = row["service_id"]
                    if row.get("start_date", "") <= today_str <= row.get("end_date", "") and row.get(day_names[now.weekday()], "0") == "1":
                        services_today.add(sid)
                    if row.get("start_date", "") <= tomorrow_str <= row.get("end_date", "") and row.get(day_names[(now.weekday() + 1) % 7], "0") == "1":
                        services_tomorrow.add(sid)
        except:
            services_today = services_tomorrow = None
        
        # Load trips with shape_id
        trips = {}
        trip_to_shape = {}
        with z.open("trips.txt") as f:
            for row in csv.DictReader(io.TextIOWrapper(f, encoding='utf-8-sig')):
                if row["route_id"] in routes:
                    sid = row.get("service_id", "")
                    runs_today = services_today is None or sid in services_today
                    runs_tomorrow = services_tomorrow is None or sid in services_tomorrow
                    if runs_today or runs_tomorrow:
                        trip_id = row["trip_id"]
                        trips[trip_id] = {
                            "route_id": row["route_id"], "headsign": row.get("trip_headsign", ""),
                            "train_name": row.get("trip_short_name", "") or routes[row["route_id"]]["name"],
                            "route_type": routes[row["route_id"]]["name"].split()[0],
                            "runs_today": runs_today, "runs_tomorrow": runs_tomorrow
                        }
                        # Store shape_id if available
                        shape_id = row.get("shape_id", "")
                        if shape_id:
                            trip_to_shape[trip_id] = shape_id
        
        print(f"Found {len(trips)} ICE trips")
        
        # Load shapes.txt if available (actual railway track geometry)
        shapes_data = {}
        if "shapes.txt" in z.namelist():
            print("Loading shapes.txt for actual railway geometry...")
            try:
                with z.open("shapes.txt") as f:
                    for row in csv.DictReader(io.TextIOWrapper(f, encoding='utf-8-sig')):
                        shape_id = row.get("shape_id", "")
                        # Only load shapes for ICE/IC/EC trips
                        if shape_id and any(shape_id == trip_to_shape.get(tid) for tid in trips.keys()):
                            if shape_id not in shapes_data:
                                shapes_data[shape_id] = []
                            shapes_data[shape_id].append({
                                "lat": float(row["shape_pt_lat"]),
                                "lon": float(row["shape_pt_lon"]),
                                "seq": int(row["shape_pt_sequence"])
                            })
                
                # Sort each shape by sequence
                for shape_id in shapes_data:
                    shapes_data[shape_id].sort(key=lambda p: p["seq"])
                
                print(f"Loaded {len(shapes_data)} GTFS shapes for railway geometry")
            except Exception as e:
                print(f"Error loading shapes: {e}")
                shapes_data = {}
        else:
            print("No shapes.txt found - will use station waypoints for routes")
        
        # Load stop_times
        stop_times_by_trip = defaultdict(list)
        ice_stop_ids = set()
        with z.open("stop_times.txt") as f:
            for row in csv.DictReader(io.TextIOWrapper(f, encoding='utf-8-sig')):
                if row["trip_id"] in trips:
                    ice_stop_ids.add(row["stop_id"])
                    stop_times_by_trip[row["trip_id"]].append({
                        "stop_id": row["stop_id"], "arrival": row.get("arrival_time", ""),
                        "departure": row.get("departure_time", ""), "sequence": int(row.get("stop_sequence", "0"))
                    })
        
        # Load stops
        stops = {}
        with z.open("stops.txt") as f:
            for row in csv.DictReader(io.TextIOWrapper(f, encoding='utf-8-sig')):
                if row["stop_id"] in ice_stop_ids:
                    name = row.get("stop_name", "")
                    platform = ""
                    if " Gl." in name:
                        parts = name.split(" Gl.")
                        name, platform = parts[0], "Gl. " + parts[1]
                    stops[row["stop_id"]] = {"name": name, "lat":row.get("stop_lat", "0"), "lon": row.get("stop_lon", "0"), "platform": platform}
        
        print(f"Found {len(stops)} ICE stops")
        
        # Find trip destinations
        trip_destinations = {}
        for trip_id, st_list in stop_times_by_trip.items():
            sorted_stops = sorted(st_list, key=lambda x: x["sequence"])
            if sorted_stops:
                last_stop = stops.get(sorted_stops[-1]["stop_id"], {})
                trip_destinations[trip_id] = trips[trip_id].get("headsign") or last_stop.get("name", "")
        
        # Build caches with GTFS shapes
        new_trips, new_stops = {}, {}
        for trip_id, st_list in stop_times_by_trip.items():
            sorted_stops = sorted(st_list, key=lambda x: x["sequence"])
            route_stops = []
            for st in sorted_stops:
                stop = stops.get(st["stop_id"], {})
                if stop:
                    route_stops.append({
                        "stop_id": st["stop_id"], "name": stop.get("name", ""),
                        "lat": float(stop.get("lat", 0)), "lon": float(stop.get("lon", 0)),
                        "arrival": st.get("arrival", ""), "departure": st.get("departure", ""), "sequence": st["sequence"]
                    })
            if route_stops:
                trip_data = {
                    "stops": route_stops, "line": trips[trip_id].get("train_name", "ICE"),
                    "direction": trip_destinations.get(trip_id, ""), "route_type": trips[trip_id].get("route_type", "ICE")
                }
                
                # Add GTFS shape geometry if available
                shape_id = trip_to_shape.get(trip_id)
                if shape_id and shape_id in shapes_data:
                    # Convert shape points to [lon, lat] format for consistency
                    trip_data["shape_geometry"] = [[p["lon"], p["lat"]] for p in shapes_data[shape_id]]
                
                new_trips[trip_id] = trip_data
        
        for sid, s in stops.items():
            new_stops[sid] = {"name": s["name"], "lat": float(s["lat"]), "lon": float(s["lon"])}
        
        print(f"Processed {len(new_trips)} trip routes")
        
        # Create CSVs for morph-kgc and generate RDF
        with tempfile.TemporaryDirectory() as tmpdir:
            data_dir = os.path.join(tmpdir, "data")
            os.makedirs(data_dir)
            
            # Write stops.csv
            with open(os.path.join(data_dir, "stops.csv"), "w", newline="", encoding="utf-8") as f:
                w = csv.writer(f)
                w.writerow(["stop_id", "stop_name", "stop_lat", "stop_lon"])
                for sid, s in stops.items():
                    w.writerow([sid, s["name"], s["lat"], s["lon"]])
            
            # Write departures.csv
            departures = []
            dep_id = 0
            for trip_id, st_list in stop_times_by_trip.items():
                trip = trips.get(trip_id, {})
                dest = trip_destinations.get(trip_id, "")
                for st in st_list:
                    stop = stops.get(st["stop_id"], {})
                    dep_time = st["departure"] or st["arrival"]
                    if dep_time and stop.get("name") and dest and stop.get("name") != dest:
                        if trip.get("runs_today"):
                            departures.append([dep_id, st["stop_id"], stop["name"], trip["train_name"], trip["route_type"], dest, dep_time, f"{today_str}T{dep_time}", stop.get("platform", ""), trip_id])
                            dep_id += 1
                        if trip.get("runs_tomorrow"):
                            departures.append([dep_id, st["stop_id"], stop["name"], trip["train_name"], trip["route_type"], dest, dep_time, f"{tomorrow_str}T{dep_time}", stop.get("platform", ""), trip_id])
                            dep_id += 1
            
            departures.sort(key=lambda x: x[7])
            departures = departures[:30000]
            
            with open(os.path.join(data_dir, "departures.csv"), "w", newline="", encoding="utf-8") as f:
                w = csv.writer(f)
                w.writerow(["id", "stop_id", "stop_name", "line", "route_type", "direction", "time", "datetime", "platform", "trip_id"])
                w.writerows(departures)
            
            print(f"Generated CSVs: {len(stops)} stops, {len(departures)} departures")
            
            # Copy YARRRML to tmpdir first (before config references it)
            mappings_dir = os.path.join(tmpdir, "mappings")
            os.makedirs(mappings_dir)
            yarrrml_path = os.path.join(mappings_dir, "gtfs.yarrrml.yml")
            yarrrml_content = f"""prefixes:
  t: http://transport.example.org/ontology#
  xsd: http://www.w3.org/2001/XMLSchema#

mappings:
  stops:
    sources:
      - ['{data_dir}/stops.csv~csv']
    s: http://transport.example.org/stop/$(stop_id)
    po:
      - [a, t:TransportStop]
      - [t:hasStopId, $(stop_id)]
      - [t:hasName, $(stop_name)]
      - [t:hasLatitude, $(stop_lat), xsd:double]
      - [t:hasLongitude, $(stop_lon), xsd:double]

  departures:
    sources:
      - ['{data_dir}/departures.csv~csv']
    s: http://transport.example.org/departure/$(id)
    po:
      - [a, t:TransportDeparture]
      - [t:hasStopId, $(stop_id)]
      - [t:hasStopName, $(stop_name)]
      - [t:hasLine, $(line)]
      - [t:hasRouteType, $(route_type)]
      - [t:hasDirection, $(direction)]
      - [t:hasPlannedTime, $(time)]
      - [t:hasDateTime, $(datetime)]
      - [t:hasPlatform, $(platform)]
      - [t:hasTripId, $(trip_id)]
      - [t:hasType, high-speed]
"""
            with open(yarrrml_path, "w") as f:
                f.write(yarrrml_content)
            
            # Generate RDF using morph-kgc with absolute path
            config = f"""[CONFIGURATION]
output_format=N-TRIPLES

[GTFS]
mappings={yarrrml_path}
"""
            config_path = os.path.join(tmpdir, "config.ini")
            with open(config_path, "w") as f:
                f.write(config)
            
            print("Running morph-kgc to generate RDF...")
            graph = morph_kgc.materialize(config_path)
            triples = graph.serialize(format="nt")
            
            print(f"Generated {len(triples.splitlines())} RDF triples")
        
        # Clear and insert new data
        print("Clearing old data and inserting new...")
        await sparql_update("CLEAR ALL")
        trip_routes_cache = new_trips
        stops_cache = new_stops
        
        # Insert RDF triples in batches
        lines = [l for l in triples.splitlines() if l.strip()]
        batch_size = 500
        for i in range(0, len(lines), batch_size):
            batch = "\n".join(lines[i:i + batch_size])
            await sparql_update(f"INSERT DATA {{ {batch} }}")
        
        last_gtfs_refresh = datetime.now(timezone.utc)
        print(f"GTFS refresh completed at {last_gtfs_refresh.isoformat()}")

        # Update sync status - success
        cached_status["lastGtfsSync"] = {
            "timestamp": datetime.now(ZoneInfo("Europe/Berlin")).isoformat(),
            "success": True,
            "error": None
        }
        
        return {"stops": len(stops), "departures": len(departures), "routes": len(routes)}
    
    except Exception as e:
        print(f"GTFS load error: {e}")
        import traceback
        traceback.print_exc()
        return {"error": str(e)}


# --- API Endpoints ---

@app.get("/")
async def root():
    return {"status": "ICE Transport API v3.0 - YARRRML"}


@app.get("/api/status")
async def status():
    """Get service status (cached)."""
    return cached_status

@app.get("/api/gtfs-stats")
async def gtfs_stats():
    """Get GTFS stats (cached)."""
    return cached_status["gtfsStats"]

@app.websocket("/ws/status")
async def websocket_status(websocket: WebSocket):
    """WebSocket for real-time status updates."""
    await websocket.accept()
    try:
        while True:
            # Return cached status directly
            await websocket.send_json(cached_status)
            await asyncio.sleep(2) # Faster updates possible now
    except WebSocketDisconnect:
        pass

async def update_status_loop():
    """Background task to update status cache."""
    global cached_status
    print("Starting status update loop...")
    while True:
        try:
            station_count = departure_count = 0
            oxigraph_ok = False
            
            # 1. Update Counts
            try:
                result = await sparql_query("PREFIX t: <http://transport.example.org/ontology#> SELECT (COUNT(?s) AS ?c) WHERE { ?s a t:TransportStop }")
                if result:
                    station_count = int(result[0].get("c", {}).get("value", 0))
                    oxigraph_ok = True
                
                result = await sparql_query("PREFIX t: <http://transport.example.org/ontology#> SELECT (COUNT(?d) AS ?c) WHERE { ?d a t:TransportDeparture }")
                if result:
                    departure_count = int(result[0].get("c", {}).get("value", 0))

                result = await sparql_query('PREFIX t: <http://transport.example.org/ontology#> SELECT (COUNT(?d) AS ?c) WHERE { ?d a t:TransportDeparture ; t:hasSource "DB_API" }')
                db_dep_count = int(result[0].get("c", {}).get("value", 0)) if result else 0

            except:
                db_dep_count = 0
                pass
                
            # 2. Update Cache (preserve sync timestamps)
            # Check if we have in-memory cached data (faster than Oxigraph query)
            has_cached_data = len(trip_routes_cache) > 0 and len(stops_cache) > 0
            
            cached_status.update({
                "apiServer": {"ready": True, "port": 8080, "name": "FastAPI"},
                "oxigraph": {"ready": oxigraph_ok, "port": 3030},
                "stationIndex": {"ready": station_count > 0 or has_cached_data, "stationCount": station_count or len(stops_cache)},
                "departureData": {"loaded": departure_count > 0 or has_cached_data, "count": departure_count},
                "realtimeData": {"active": bool(rt_delays), "entries": len(rt_delays) + sum(len(v) for v in rt_delays.values() if isinstance(v, dict))},
                # Ready if we have in-memory cache OR Oxigraph data
                "allServicesReady": has_cached_data or (oxigraph_ok and station_count > 0 and departure_count > 0),
                "preloadProgress": preload_progress,
                "gtfsStats": {"stops": station_count, "routes": len(trip_routes_cache), "departures": departure_count},
                "dbStats": {"departures": db_dep_count}
                # Note: lastGtfsSync and lastDbSync are NOT updated here - they are set when data is actually loaded
            })
            
        except Exception as e:
            print(f"Status update error: {e}")
            
        await asyncio.sleep(5)


@app.get("/api/autocomplete")
async def autocomplete(q: str = Query("", max_length=50), limit: int = Query(10, le=30)):
    """Search stations."""
    if len(q) < 1:
        return []
    
    sq = sanitize(q)
    result = await sparql_query(f'''
        PREFIX t: <http://transport.example.org/ontology#>
        SELECT DISTINCT ?name ?id ?lat ?lon WHERE {{
            ?s a t:TransportStop ; t:hasName ?name ; t:hasStopId ?id .
            OPTIONAL {{ ?s t:hasLatitude ?lat ; t:hasLongitude ?lon }}
            FILTER(CONTAINS(LCASE(?name), LCASE("{sq}")))
        }} LIMIT {limit * 5}
    ''')
    
    stations = {}
    for r in result:
        name = r["name"]["value"]
        if name not in stations:
            stations[name] = {"name": name, "stopIds": [r["id"]["value"]], 
                             "latitude": float(r.get("lat", {}).get("value", 0)), 
                             "longitude": float(r.get("lon", {}).get("value", 0))}
        else:
            stations[name]["stopIds"].append(r["id"]["value"])
    
    return [{"name": s["name"], "stopId": s["stopIds"][0], "stopIds": s["stopIds"], 
             "latitude": s["latitude"], "longitude": s["longitude"]} for s in list(stations.values())[:limit]]


@app.get("/api/stations")
async def get_all_stations():
    """Get all stations for map."""
    result = await sparql_query('''
        PREFIX t: <http://transport.example.org/ontology#>
        SELECT DISTINCT ?name ?id ?lat ?lon WHERE {
            ?s a t:TransportStop ; t:hasName ?name ; t:hasStopId ?id .
            OPTIONAL { ?s t:hasLatitude ?lat ; t:hasLongitude ?lon }
        } LIMIT 2000
    ''')
    
    stations = {}
    for r in result:
        name, lat, lon = r["name"]["value"], float(r.get("lat", {}).get("value", 0)), float(r.get("lon", {}).get("value", 0))
        if lat == 0 and lon == 0:
            continue
        if name not in stations:
            stations[name] = {"name": name, "stopIds": [r["id"]["value"]], "latitude": lat, "longitude": lon}
        else:
            stations[name]["stopIds"].append(r["id"]["value"])
    
    return [{"name": s["name"], "stopId": s["stopIds"][0], "stopIds": s["stopIds"], 
             "latitude": s["latitude"], "longitude": s["longitude"]} for s in stations.values()]


@app.get("/api/departures")
async def departures(station: str = Query(...), stopId: Optional[str] = None, 
                    stopIds: Optional[str] = None, limit: int = Query(20, le=100), offset: int = Query(0)):
    """Get departures for a station."""
    # Use proper German timezone
    now = datetime.now(ZoneInfo("Europe/Berlin"))
    current_datetime = f"{now.strftime('%Y%m%d')}T{now.strftime('%H:%M:%S')}"
    
    # 1. Determine Target IDs
    target_ids = []
    if stopIds:
        target_ids = [s.strip() for s in stopIds.split(",")]
    elif stopId:
        target_ids = [stopId]
    else:
        # Resolve name to IDs if no IDs provided (handled by SPARQL filter usually)
        pass 
        
    # 2. Check for DB API Availability (Hybrid Logic)
    use_db_api = False
    eva_no = None
    
    for tid in target_ids:
        if tid in GTFS_TO_EVA:
            eva_no = GTFS_TO_EVA[tid]
            use_db_api = True
            break
            
    if use_db_api and eva_no:
        try:
             # Trigger Live Update
             # For performance, we could check if updated recently.
             # For extensive testing, we update on every request.
             rdf = await db_client.fetch_timetables(eva_no)
             if rdf:
                 await sparql_update(f"""
                     PREFIX t: <http://transport.example.org/ontology#>
                     PREFIX xsd: <http://www.w3.org/2001/XMLSchema#>
                     INSERT DATA {{ {rdf} }}
                 """)
                 print(f"DB API: Live data updated for EVA {eva_no}")
        except Exception as e:
            print(f"DB API Error: {e} - Falling back to GTFS")
            use_db_api = False

    # 3. Build Query
    
    # Case A: DB API (Official Data)
    if use_db_api:
        print(f"Querying DB Data for {eva_no}...")
        query = f'''
            PREFIX t: <http://transport.example.org/ontology#>
            PREFIX xsd: <http://www.w3.org/2001/XMLSchema#>
            SELECT ?line ?direction ?time ?plannedTime ?delay ?platform ?id WHERE {{
                ?d a t:TransportDeparture ; 
                   t:atStation <http://transport.example.org/station/{eva_no}> ;
                   t:hasLine ?line ; 
                   t:hasDirection ?direction ; 
                   t:hasPlannedTime ?plannedTime ;
                   t:hasDelay ?delay .
                OPTIONAL {{ ?d t:hasPlatform ?platform }}
                FILTER(?plannedTime >= "{now.strftime('%Y-%m-%dT%H:%M:%S')}"^^xsd:dateTime)
            }} ORDER BY ?plannedTime LIMIT {limit}
        '''
        result = await sparql_query(query)
        
        deps = []
        for r in result:
            deps.append({
                "line": r["line"]["value"],
                "direction": r["direction"]["value"],
                "plannedTime": r["plannedTime"]["value"],
                "datetime": r["plannedTime"]["value"],
                "platform": r.get("platform", {}).get("value", "?"),
                "delay": int(r["delay"]["value"]),
                "source": "db_api", 
                "type": "high-speed" 
            })
        return deps

    # Case B: Fallback / Standard GTFS Query
    if stopIds:
        ids = ", ".join([f'"{sanitize(s.strip())}"' for s in stopIds.split(",")])
        filter_clause = f"FILTER(?id IN ({ids}))"
    elif stopId:
        filter_clause = f'FILTER(?id = "{sanitize(stopId)}")'
    else:
        filter_clause = f'FILTER(CONTAINS(LCASE(?stopName), LCASE("{sanitize(station)}")))'
    
    result = await sparql_query(f'''
        PREFIX t: <http://transport.example.org/ontology#>
        SELECT ?line ?direction ?time ?datetime ?platform ?stopName ?id ?routeType ?tripId WHERE {{
            ?d a t:TransportDeparture ; t:hasStopId ?id ; t:hasStopName ?stopName ;
               t:hasLine ?line ; t:hasDirection ?direction ; t:hasPlannedTime ?time ; t:hasDateTime ?datetime .
            OPTIONAL {{ ?d t:hasPlatform ?platform }} 
            OPTIONAL {{ ?d t:hasRouteType ?routeType }}
            OPTIONAL {{ ?d t:hasTripId ?tripId }}
            {filter_clause} FILTER(?datetime >= "{current_datetime}")
        }} ORDER BY ?datetime LIMIT {limit * 3} OFFSET {offset}
    ''')
    
    seen, deps = set(), []
    for r in result:
        line, direction, time = r["line"]["value"], r.get("direction", {}).get("value", ""), r["time"]["value"]
        key = f"{line}_{direction}_{time}"
        if key in seen:
            continue
        seen.add(key)
        
        # GTFS Realtime matching - Try trip_id first, then stop_id + scheduled time
        delay = None
        
        # Priority 1: Match by trip_id (most accurate)
        trip_id = r.get("tripId", {}).get("value")
        if trip_id and trip_id in rt_delays:
            delay_candidate = rt_delays[trip_id]
            if isinstance(delay_candidate, int):
                delay = delay_candidate
        
        # Priority 2: Match by stop_id + scheduled time
        if delay is None and "id" in r:
            try:
                stop_id = r["id"]["value"]
                planned_time = r["time"]["value"]  # HH:MM:SS format
                date_str = r["datetime"]["value"].split("T")[0]  # YYYYMMDD format
                
                # Convert planned time to timestamp for matching
                # IMPORTANT: Use Europe/Berlin timezone to match GTFS-RT feed
                dt_parts = planned_time.split(":")
                hours, minutes = int(dt_parts[0]), int(dt_parts[1])
                seconds = int(dt_parts[2]) if len(dt_parts) > 2 else 0
                
                # Handle times >= 24:00:00 (next day in GTFS)
                days_offset = 0
                if hours >= 24:
                    days_offset = hours // 24
                    hours = hours % 24
                
                # Create a datetime in Europe/Berlin timezone
                year, month, day = int(date_str[:4]), int(date_str[4:6]), int(date_str[6:8])
                scheduled_dt = datetime(year, month, day, hours, minutes, seconds, tzinfo=ZoneInfo("Europe/Berlin"))
                if days_offset > 0:
                    scheduled_dt += timedelta(days=days_offset)
                scheduled_ts = int(scheduled_dt.timestamp())
                
                stop_key = f"stop:{stop_id}"
                if stop_key in rt_delays:
                    vals = rt_delays[stop_key]
                    if isinstance(vals, dict):
                        # Find the delay entry with matching or closest scheduled time
                        # The keys in vals are scheduled timestamps
                        matched_delay = None
                        if scheduled_ts in vals:
                            matched_delay = vals[scheduled_ts]
                        else:
                            # Try to find closest match within 5 minutes (300 seconds)
                            closest_ts = None
                            min_diff = float('inf')
                            for ts in vals.keys():
                                diff = abs(ts - scheduled_ts)
                                if diff < min_diff and diff <= 300:  # Within 5 minutes
                                    min_diff = diff
                                    closest_ts = ts
                            if closest_ts:
                                matched_delay = vals[closest_ts]
                        
                        # Use the matched delay if found
                        if matched_delay is not None:
                            delay = matched_delay
                    elif isinstance(vals, int):
                        delay = vals
            except Exception as e:
                # Silently fail on parsing errors
                pass


        deps.append({
            "line": line, 
            "direction": direction, 
            "plannedTime": time,
            "date": r["datetime"]["value"].split("T")[0], 
            "datetime": r["datetime"]["value"],
            "platform": r.get("platform", {}).get("value", ""),
            "routeType": r.get("routeType", {}).get("value", "ICE"), 
            "type": "high-speed",
            "delay": delay
        })
        
        if len(deps) >= limit:
            break
            
    return deps


@app.get("/api/gtfs-stats")
async def gtfs_stats():
    """Get GTFS statistics."""
    result = await sparql_query('''
        PREFIX t: <http://transport.example.org/ontology#>
        SELECT (COUNT(DISTINCT ?stop) AS ?stops) (COUNT(DISTINCT ?line) AS ?routes) (COUNT(?dep) AS ?departures)
        WHERE { { ?stop a t:TransportStop } UNION { ?dep a t:TransportDeparture . ?dep t:hasLine ?line } }
    ''')
    if result:
        r = result[0]
        return {"stops": int(r.get("stops", {}).get("value", 0)), "routes": int(r.get("routes", {}).get("value", 0)), 
                "departures": int(r.get("departures", {}).get("value", 0)), "trips": 0}
    return {"stops": 0, "routes": 0, "departures": 0, "trips": 0}


@app.get("/api/db-stats")
async def db_stats():
    """Get DB API statistics."""
    result = await sparql_query('''
        PREFIX t: <http://transport.example.org/ontology#>
        SELECT (COUNT(?dep) AS ?count) WHERE {{
            ?dep a t:TransportDeparture ; t:hasSource ?source .
            FILTER(LCASE(STR(?source)) = "db_api")
        }}
    ''')
    if result:
        return {"departures": int(result[0].get("count", {}).get("value", 0))}
    return {"departures": 0}


@app.get("/api/active-trains")
async def get_active_trains(stationId: Optional[str] = None):
    """Get currently active trains with interpolated positions."""
    print(f"\n[API] Getting active trains for stationId: {stationId}")
    print(f"[API] trip_routes_cache size: {len(trip_routes_cache)}")
    
    now = datetime.now(timezone.utc) + timedelta(hours=1)
    current_minutes = now.hour * 60 + now.minute
    print(f"[API] Current time: {now}, current_minutes: {current_minutes}")
    
    def time_to_minutes(t: str) -> int:
        if not t:
            return 0
        parts = t.split(":")
        return int(parts[0]) * 60 + (int(parts[1]) if len(parts) > 1 else 0)
    
    def interpolate_along_route(route_coords: list, progress: float) -> tuple:
        """Interpolate position along a route polyline based on progress (0.0 to 1.0)."""
        if not route_coords or len(route_coords) < 2:
            return None, None
        
        # If progress is at the boundaries, return exact positions
        if progress <= 0:
            return route_coords[0][1], route_coords[0][0]  # lat, lon
        if progress >= 1:
            return route_coords[-1][1], route_coords[-1][0]
        
        # Calculate cumulative distances along the route
        distances = [0]
        for i in range(1, len(route_coords)):
            p1 = route_coords[i-1]
            p2 = route_coords[i]
            # Simple Euclidean distance (good enough for small segments)
            dist = ((p2[0] - p1[0])**2 + (p2[1] - p1[1])**2) ** 0.5
            distances.append(distances[-1] + dist)
        
        total_distance = distances[-1]
        target_distance = total_distance * progress
        
        # Find the segment containing the target distance
        for i in range(len(distances) - 1):
            if distances[i] <= target_distance <= distances[i+1]:
                segment_start_dist = distances[i]
                segment_end_dist = distances[i+1]
                segment_length = segment_end_dist - segment_start_dist
                
                if segment_length > 0:
                    segment_progress = (target_distance - segment_start_dist) / segment_length
                else:
                    segment_progress = 0
                
                # Interpolate within this segment
                p1 = route_coords[i]
                p2 = route_coords[i+1]
                lon = p1[0] + (p2[0] - p1[0]) * segment_progress
                lat = p1[1] + (p2[1] - p1[1]) * segment_progress
                return lat, lon
        
        # Fallback (shouldn't reach here)
        return route_coords[-1][1], route_coords[-1][0]
    
    trains = []
    for trip_id, route in trip_routes_cache.items():
        stops = route.get("stops", [])
        if len(stops) < 2:
            continue
        if stationId and not any(s.get("stop_id") == stationId for s in stops):
            continue
        
        for i in range(len(stops) - 1):
            prev, next_ = stops[i], stops[i + 1]
            dep = time_to_minutes(prev.get("departure") or prev.get("arrival"))
            arr = time_to_minutes(next_.get("arrival") or next_.get("departure"))
            if arr < dep:
                arr += 24 * 60
            check = current_minutes if current_minutes >= dep or dep <= 12 * 60 else current_minutes + 24 * 60
            
            if dep <= check <= arr:
                # Calculate overall progress from first to last stop
                first_stop_time = time_to_minutes(stops[0].get("departure") or stops[0].get("arrival"))
                last_stop_time = time_to_minutes(stops[-1].get("arrival") or stops[-1].get("departure"))
                if last_stop_time < first_stop_time:
                    last_stop_time += 24 * 60
                
                overall_progress = (check - first_stop_time) / (last_stop_time - first_stop_time) if last_stop_time != first_stop_time else 0.5
                
                # Priority 1: Use GTFS shape geometry if available (actual railway tracks)
                shape_geometry = route.get("shape_geometry")
                if shape_geometry and len(shape_geometry) >= 2:
                    # Use actual GTFS railway track geometry
                    lat, lon = interpolate_along_route(shape_geometry, overall_progress)
                else:
                    # Priority 2: Build route from station coordinates as fallback
                    complete_route_coords = [[s["lon"], s["lat"]] for s in stops if s.get("lat") and s.get("lon")]
                    
                    if len(complete_route_coords) >= 2:
                        # Use route-aware interpolation along station waypoints
                        lat, lon = interpolate_along_route(complete_route_coords, overall_progress)
                    else:
                        # Last resort: straight-line between current segment
                        segment_progress = (check - dep) / (arr - dep) if arr != dep else 0.5
                        lat = prev["lat"] + (next_["lat"] - prev["lat"]) * segment_progress
                        lon = prev["lon"] + (next_["lon"] - prev["lon"]) * segment_progress
                
                if lat and lon:
                    past = [[s["lat"], s["lon"]] for s in stops[:i + 1] if s["lat"]] + [[lat, lon]]
                    future = [[lat, lon]] + [[s["lat"], s["lon"]] for s in stops[i + 1:] if s["lat"]]
                    
                    # Try to find delay: 1. Trip ID, 2. Route ID (if available), 3. Any stop on the route
                    delay = rt_delays.get(trip_id)
                    if delay is None and "route_id" in route:
                         delay = rt_delays.get(route["route_id"])
                    
                    if delay is None:
                        # Try to find delay for any stop in the future sequence
                        for s in stops[i:]: # Check current/future stops
                            stop_key = f"stop:{s.get('stop_id', '')}"
                            if stop_key in rt_delays:
                                d_val = rt_delays[stop_key]
                                if isinstance(d_val, int):
                                    delay = d_val
                                    break
                                elif isinstance(d_val, dict):
                                    # Just take the first one or valid delay from this stop
                                    # Since we don't have timestamp here easily (or we do?), just taking one is better than none
                                    if d_val:
                                         delay = next(iter(d_val.values()))
                                         break
                    
                    trains.append({
                        "tripId": trip_id, "line": route["line"], "direction": route["direction"],
                        "routeType": route.get("route_type", "ICE"), "position": [lat, lon],
                        "progress": round(overall_progress, 2), "prevStop": prev["name"], "nextStop": next_["name"],
                        "departureTime": prev.get("departure"), "arrivalTime": next_.get("arrival"),
                        "pastRoute": past, "futureRoute": future,
                        "delay": delay
                    })
                break
    
    print(f"[API] Found {len(trains)} active trains")
    if trains:
        print(f"[API] First train: {trains[0]}")
    return trains[:100]


@app.get("/api/train-route/{line}/{direction}")
async def get_routed_train_path(line: str, direction: str):
    """Get routed geometry for a train."""
    from urllib.parse import unquote
    line, direction = unquote(line), unquote(direction)
    
    for route in trip_routes_cache.values():
        if route.get("line") == line and route.get("direction") == direction:
            stops = route.get("stops", [])
            coords = [(s["lat"], s["lon"]) for s in stops if s.get("lat") and s["lat"] != 0]
            if len(coords) >= 2:
                geometry = await get_route_geometry(coords, f"{line}|{direction}")
                return {"line": line, "direction": direction, "geometry": geometry,
                        "stops": [{"name": s.get("name"), "lat": s.get("lat"), "lon": s.get("lon")} for s in stops]}
    return {"error": "Train not found"}


@app.post("/api/prefetch-routes")
async def prefetch_routes(request: Request):
    """Prefetch routes for given departures."""
    body = await request.json()
    routes = body.get("routes", [])[:10]
    
    async def prefetch(r):
        key = f"{r.get('line', '')}|{r.get('direction', '')}"
        if key in routed_geometry_cache:
            return True
        for route in trip_routes_cache.values():
            if route.get("line") == r.get("line") and route.get("direction") == r.get("direction"):
                coords = [(s["lat"], s["lon"]) for s in route.get("stops", []) if s.get("lat") and s["lat"] != 0]
                if len(coords) >= 2:
                    geom = await get_route_geometry(coords, key)
                    if geom and len(geom) > 2:
                        await save_route_to_db(key, geom)
                    return True
        return False
    
    results = await asyncio.gather(*[prefetch(r) for r in routes])
    return {"status": "ok", "prefetched": sum(results), "total": len(routes)}


# --- Startup ---

@app.on_event("startup")
async def startup():
    print("Server starting...")
    
    # CRITICAL: Load in-memory cache FIRST before any status checks
    # This ensures app is usable immediately with cached data
    print("Loading cached data from Oxigraph...")
    cache_loaded = await load_trip_routes_cache_from_db()
    if cache_loaded:
        print(f"✅ Loaded {len(trip_routes_cache)} trips, {len(stops_cache)} stops from cache - READY!")
    else:
        print("⏳ No cache found, will load in background...")
    
    # Load routed geometry cache
    await load_cached_routes_from_db()
    
    # Then start background tasks for updates
    asyncio.create_task(update_status_loop())
    asyncio.create_task(background_data_load())
    asyncio.create_task(background_db_fetch())
    print("Server ready!")

db_client = DBOpenDataClient()

@app.get("/api/db/refresh/{eva_no}")
async def refresh_db_data(eva_no: str):
    """Fetch live data from DB, convert to RDF, and insert into KG."""
    try:
        print(f"Fetching live data for EVA {eva_no}...")
        rdf_turtle = await db_client.fetch_timetables(eva_no)
        if not rdf_turtle:
            return {"status": "error", "message": "No data found"}
        
        # Insert into Oxigraph
        # Strategy: Use a specific Graph or just INSERT
        # For MVP: INSERT DATA. We don't delete old planned data yet (complex), 
        # but the new data has specific URIs which might shadow or coexist.
        # Ideally we filter by checking valid triples.
        
        # We wrap in INSERT DATA
        query = f"INSERT DATA {{ {rdf_turtle} }}"
        await sparql_update(query)
        
        return {"status": "ok", "message": f"inserted {len(rdf_turtle)} bytes of RDF"}
    except Exception as e:
        print(f"Error refreshing DB data: {e}")
        return {"status": "error", "message": str(e)}


@app.get("/api/construction-sites")
def get_construction_sites():
    """Get active railway construction sites."""
    try:
        # Check cache/refresh? For now just fetch (it has its own cache logic if needed, or we implement simple caching here)
        # Using a simple in-memory cache for 1 hour would be good
        return osm_railway_fetcher.get_construction_sites_from_osm()
    except Exception as e:
        print(f"Error fetching construction sites: {e}")
        return []


async def background_data_load():
    """Load data in background. Auto-refreshes if stale."""
    global last_gtfs_refresh
    await asyncio.sleep(3)
    
    try:
        print("Background: Checking data freshness...")
        
        # Check if cache was already loaded in startup (skip redundant load)
        cache_loaded = len(trip_routes_cache) > 0
        if not cache_loaded:
            print("Background: Loading from DB...")
            cache_loaded = await load_trip_routes_cache_from_db()
        else:
            print(f"Background: Using pre-loaded cache ({len(trip_routes_cache)} trips)")
        
        needs_refresh = not cache_loaded
        if cache_loaded and last_gtfs_refresh:
            age = (datetime.now(timezone.utc) - last_gtfs_refresh).total_seconds() / 3600
            print(f"Background: Data age = {age:.1f}h (max: {DATA_MAX_AGE_HOURS}h)")
            needs_refresh = age >= DATA_MAX_AGE_HOURS
        elif cache_loaded:
            print("Background: No timestamp, will refresh")
            needs_refresh = True
            
        # Verify Oxigraph has data
        if not needs_refresh:
            try:
                print("Background: Verifying Oxigraph consistency...")
                res = await sparql_query("PREFIX t: <http://transport.example.org/ontology#> SELECT (COUNT(?s) AS ?c) WHERE { ?s a t:TransportStop }")
                if not res or int(res[0].get("c", {}).get("value", 0)) == 0:
                    print("Background: Oxigraph is empty! Forcing refresh.")
                    needs_refresh = True
            except Exception as e:
                print(f"Background: DB check failed ({e}), checking connection...")
                needs_refresh = True
        
        if needs_refresh:
            print(f"Background: Refreshing GTFS...")
            result = await load_gtfs_ice_data()
            print(f"Background: Loaded: {result}")
            await save_trip_routes_cache_to_db()
        else:
            print("Background: Data is fresh")
        
        print("Background: Complete!")
        await load_cached_routes_from_db()
        asyncio.create_task(prewarm_route_cache())
        asyncio.create_task(poll_gtfs_rt())  # Start RT polling
    except Exception as e:
        print(f"Background error: {e}")


async def poll_gtfs_rt():
    """Poll GTFS-RT feed every 30s for real-time delays."""
    global rt_delays
    from google.transit import gtfs_realtime_pb2
    
    print("Starting GTFS-RT polling...")
    while True:
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                r = await client.get(GTFS_RT_URL)
                if r.status_code == 200:
                    feed = gtfs_realtime_pb2.FeedMessage()
                    feed.ParseFromString(r.content)
                    
                    new_delays = {}
                    for entity in feed.entity:
                        if entity.HasField("trip_update"):
                            tu = entity.trip_update
                            trip_id = tu.trip.trip_id
                            route_id = tu.trip.route_id if tu.trip.HasField("route_id") else ""

                            for stu in tu.stop_time_update:
                                delay = stu.arrival.delay if stu.HasField("arrival") else stu.departure.delay if stu.HasField("departure") else 0
                                stop_id = stu.stop_id if stu.stop_id else ""
                                
                                delay_min = delay // 60
                                
                                if delay:
                                    new_delays[trip_id] = delay_min
                                    if route_id:
                                        new_delays[route_id] = delay_min
                                
                                # Store by stop_id + scheduled_time matching
                                # Scheduled = Actual/Est Time - Delay
                                time_val = stu.arrival.time if stu.HasField("arrival") else stu.departure.time if stu.HasField("departure") else 0
                                if stop_id and time_val:
                                    scheduled_ts = time_val - delay
                                    stop_key = f"stop:{stop_id}"
                                    if stop_key not in new_delays:
                                        new_delays[stop_key] = {}
                                    new_delays[stop_key][scheduled_ts] = delay_min
                    
                    rt_delays = new_delays
                    if new_delays:
                        # Count total delay entries (trips + stop-times)
                        # Just counting keys is fine for 'entries'
                        print(f"GTFS-RT: {len(new_delays)} keys in cache")
        except Exception as e:
            print(f"GTFS-RT poll error: {e}")
        
        await asyncio.sleep(30)


async def prewarm_route_cache():
    """Pre-compute routes in background."""
    global preload_progress
    print("Pre-warming route cache...")
    
    seen, to_warm = set(), []
    for route in trip_routes_cache.values():
        key = f"{route.get('line', '')}|{route.get('direction', '')}"
        if key in seen or key in routed_geometry_cache:
            continue
        seen.add(key)
        coords = [(s["lat"], s["lon"]) for s in route.get("stops", []) if s.get("lat") and s["lat"] != 0]
        if len(coords) >= 2:
            to_warm.append((key, coords))
    
    preload_progress = {"current": 0, "total": len(to_warm), "done": False}
    
    for i, (key, coords) in enumerate(to_warm):
        try:
            geom = await get_route_geometry(coords, key)
            if geom and len(geom) > 2:
                await save_route_to_db(key, geom)
            preload_progress["current"] = i + 1
            if (i + 1) % 10 == 0:
                print(f"Pre-warmed {i + 1}/{len(to_warm)} routes")
            await asyncio.sleep(0.1)
        except:
            pass
    
    preload_progress["done"] = True
    print(f"Route cache complete: {len(to_warm)} routes")


@app.exception_handler(Exception)
async def error_handler(request, exc):
    return JSONResponse(status_code=500, content={"error": str(exc)})
