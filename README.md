# Transport Application (ICE Network)

A Dockerized transport tracking application focused on the ICE high-speed train network in Germany.

## Features
- **Live Tracking**: Real-time positions of ICE trains on a map.
- **Departures**: Live departure info for ICE stations.
- **Fast Startup**: Optimized to load only relevant ICE data.

## Getting Started

### Prerequisites
- Docker & Docker Compose
- Windows (WSL 2) recommended

### Running
```bash
docker-compose up --build
```

The application will be available at:
- **Client**: http://localhost:3000
- **Server API**: http://localhost:8080
- **Database (Oxigraph)**: http://localhost:3030

### Data Persistence
Data is stored in the `oxigraph_data` volume. It will persist between restarts. The application checks for existing data on startup and skips loading if found.

## Project Structure
- `/server`: Java Spring Boot API
- `/client`: React Frontend (Vite)
- `/kg-pipeline`: Data processing library (GTFS/RDF)
