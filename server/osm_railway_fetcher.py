import overpy
import math
from typing import List, Dict, Optional, Tuple

api = overpy.Overpass()

def get_construction_sites_from_osm() -> List[Dict]:
    """
    Fetches railway construction sites from OpenStreetMap.
    Returns a list of dicts with {lat, lon, description, severity}.
    """
    # Query for railway construction
    # Look for railway=construction or construction=railway
    # Also restrict to bounding box of Germany (rough) to speed up/limit
    query = """
    [out:json][timeout:25];
    (
      way["railway"="construction"](47.2,5.8,55.1,15.1);
      way["construction"="railway"](47.2,5.8,55.1,15.1);
      node["railway"="construction"](47.2,5.8,55.1,15.1);
    );
    out body;
    >;
    out skel qt;
    """
    
    try:
        result = api.query(query)
        sites = []
        
        for way in result.ways:
            # Calculate center of the way
            lats = [float(n.lat) for n in way.nodes]
            lons = [float(n.lon) for n in way.nodes]
            
            if not lats or not lons:
                continue
                
            center_lat = sum(lats) / len(lats)
            center_lon = sum(lons) / len(lons)
            
            # Determine info
            tags = way.tags
            name = tags.get("name", "Railway Construction")
            description = tags.get("description", tags.get("note", name))
            
            # severity heuristic
            severity = "low"
            if "high_speed" in tags.get("service", "") or "ICE" in description:
                severity = "high"
            elif "main_stream" in tags.get("usage", ""):
                severity = "medium"
                
            sites.append({
                "lat": center_lat,
                "lon": center_lon,
                "description": description,
                "severity": severity,
                "type": "way"
            })
            
        return sites
        
    except Exception as e:
        print(f"Error fetching OSM data: {e}")
        return []
