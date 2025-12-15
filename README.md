# Transport Knowledge Graph Dashboard

A containerized application for exploring ICE/IC/EC train departures across Germany, powered by a semantic knowledge graph.

## Quick Start

Prerequisites: Docker Desktop must be running.

1. Clone and start:
```bash
git clone <repository-url>
cd BPC
docker compose up --build
```

2. Open http://localhost:3000 in your browser.

First startup takes approximately 30 seconds while GTFS data loads.

## Architecture

The application consists of three Docker containers:

| Container | Technology | Port | Purpose |
|-----------|------------|------|---------|
| client | React + Vite + Nginx | 3000 | User interface with map and departure boards |
| server | FastAPI (Python) | 8080 | REST API and WebSocket for real-time updates |
| oxigraph | Oxigraph | 3030 | RDF triple store for semantic queries |

### Data Flow

1. On startup, the server downloads GTFS data from gtfs.de
2. Data is filtered for ICE/IC/EC routes and preprocessed into CSV
3. YARRRML mappings (via Morph-KGC) transform CSV → RDF triples
4. RDF triples are stored in Oxigraph
5. Client connects via WebSocket for real-time status updates
6. User searches for stations and views departure information

## Features

### Map View
Displays all ICE/IC/EC stations across Germany. Click on a station marker or use the search to select a station.

### Departure Board
Shows upcoming departures with:
* Train line and destination
* Scheduled departure time
* Platform information
* Date separators for multi-day views

### Dark Mode
Toggle between light and dark themes. The map tiles adapt accordingly.

### Map Layers
Switch between standard OpenStreetMap view and OpenRailwayMap overlay showing rail infrastructure.

### Real-Time Updates
Status and statistics are pushed via WebSocket rather than HTTP polling, reducing server load.

## API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| /api/status | GET | Service health and data statistics |
| /api/autocomplete | GET | Station name search |
| /api/departures | GET | Departures for a station |
| /api/stations | GET | All stations for map display |
| /api/gtfs-stats | GET | GTFS data statistics |
| /ws/status | WebSocket | Real-time status and stats updates |

## Development

### Running Locally

```bash
docker compose up --build
```

To view logs:
```bash
docker compose logs -f server
```

### Project Structure

```
BPC/
  client/           React frontend
    src/
      components/   UI components
      hooks/        Custom React hooks (WebSocket)
      utils/        API utilities
  server/           FastAPI backend
    main.py         All server logic
  docker-compose.yml
```

## Data Sources

* GTFS Static: https://gtfs.de (free German rail data)

## Troubleshooting

**No stations on map**: Wait for data loading to complete. Check server logs for progress.

**WebSocket not connecting**: Clear browser cache (Ctrl+Shift+R) and reload.

**Departures not showing**: Ensure the station has ICE/IC/EC service. Regional trains are not included.
