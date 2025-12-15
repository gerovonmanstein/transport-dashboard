# Transport Dashboard Server

FastAPI backend for the Transport Knowledge Graph Dashboard.

## Technology Stack

| Technology | Purpose |
|------------|---------|
| FastAPI | Web framework |
| Python 3.9 | Runtime |
| uvicorn | ASGI server |
| httpx | Async HTTP client |
| websockets | WebSocket support |

## API Endpoints

### REST Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| /api/status | GET | Service health and data statistics |
| /api/autocomplete | GET | Station name search |
| /api/departures | GET | Departures for a station |
| /api/stations | GET | All stations for map display |
| /api/gtfs-stats | GET | GTFS data statistics |
| /api/load-gtfs | POST | Trigger GTFS data reload |

### WebSocket Endpoints

| Endpoint | Description |
|----------|-------------|
| /ws/status | Real-time status and GTFS statistics |

The WebSocket sends combined status data every 3 seconds:
```json
{
  "apiServer": {"ready": true, "port": 8080},
  "oxigraph": {"ready": true, "port": 3030},
  "stationIndex": {"ready": true, "stationCount": 439},
  "departureData": {"loaded": true, "count": 12500},
  "allServicesReady": true,
  "gtfsStats": {"stops": 439, "routes": 150, "departures": 12500}
}
```

## Data Loading

On startup, the server:
1. Checks if Oxigraph has existing data
2. If empty, downloads GTFS data from gtfs.de
3. Parses CSV files and creates RDF triples
4. Stores triples in Oxigraph via SPARQL UPDATE

## SPARQL Queries

The server queries Oxigraph using SPARQL. Key queries:

**Station Search**
```sparql
SELECT ?name ?id ?lat ?lon WHERE {
  ?s a t:TransportStop ;
     t:hasName ?name ;
     t:hasStopId ?id .
  FILTER(CONTAINS(LCASE(?name), LCASE("search term")))
}
```

**Departures**
```sparql
SELECT ?line ?direction ?time ?platform WHERE {
  ?d a t:TransportDeparture ;
     t:hasLine ?line ;
     t:hasHeadsign ?direction ;
     t:hasTime ?time .
  FILTER(?stopId = "station_id")
  FILTER(?datetime >= "current_datetime")
}
```

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| OXIGRAPH_URL | http://oxigraph:3030 | Oxigraph SPARQL endpoint |

## Development

Install dependencies:
```bash
pip install -r requirements.txt
```

Run locally:
```bash
uvicorn main:app --host 0.0.0.0 --port 8080 --reload
```

## Docker

The Dockerfile:
1. Uses python:3.9-slim base image
2. Installs dependencies from requirements.txt
3. Copies main.py
4. Runs uvicorn on port 8080
