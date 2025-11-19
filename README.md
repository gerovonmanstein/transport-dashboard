# Public Transport Knowledge Graph Dashboard

A complete data engineering pipeline that converts public transport data (GTFS static and real-time) into RDF triples and provides an interactive web dashboard for visualization.

## Features

- **GTFS Static Data**: Load complete German transport network (433K+ stops)
- **GTFS Realtime**: Live vehicle positions and trip updates
- **Interactive Map**: Real-time visualization with Leaflet.js
- **Autocomplete Search**: Fast station name lookup with fuzzy matching
- **RESTful API**: Complete API for data access
- **Knowledge Graph**: RDF-based data storage using Apache Jena Fuseki

## Quick Start

### Prerequisites

- Java 17 or higher
- Apache Maven 3.6+
- Node.js and npm (for React client)
- Apache Jena Fuseki 4.10.0 (auto-downloaded by start script)

### Start All Services

```bash
./start-all-services.sh
```

This will start:
- **Fuseki** (SPARQL endpoint) on http://localhost:3030
- **Server** (Spring Boot API) on http://localhost:8080
- **Client** (Dashboard) on http://localhost:3000

### Load GTFS Data

After services are running, load GTFS static data:

```bash
curl -X POST 'http://localhost:8080/api/load-gtfs?directory=./data/gtfs'
```

**Note**: This takes 6-12 minutes for the full German dataset.

### Access Dashboard

Open http://localhost:3000 in your browser.

## Project Structure

```
project/
├── server/              # Spring Boot REST API
├── kg-pipeline/        # Data processing and RDF mapping
├── client/             # React web dashboard
├── data/               # Data files (GTFS, logs, Fuseki data)
│   ├── gtfs/          # GTFS CSV files
│   ├── logs/          # Application logs
│   └── fuseki/        # Fuseki database files
└── fuseki-setup/      # Fuseki installation
```

## API Endpoints

- `GET /api/health` - Health check
- `POST /api/filters` - Send filter criteria
- `GET /api/data` - Query transport data
- `POST /api/load-gtfs` - Load GTFS static data
- `POST /api/realtime/update` - Update real-time data
- `GET /api/realtime/vehicles` - Get vehicle positions
- `GET /api/realtime/data` - Get all real-time data
- `GET /api/departures?station=NAME` - Get departures
- `GET /api/autocomplete?q=QUERY` - Station suggestions

## Development

### Build

```bash
cd server && mvn clean install
cd ../kg-pipeline && mvn clean install
```

### Run Server

```bash
cd server && mvn spring-boot:run
```

### Run Client

```bash
cd client && npm install && npm run dev
```

## Configuration

Edit `server/src/main/java/com/transport/server/Config.java` for:
- SPARQL endpoint URLs
- API keys (via environment variables)
- GTFS feed URLs
- Update intervals

## Data Folder

Large files are stored in `data/` directory:
- GTFS CSV files: `data/gtfs/`
- Logs: `data/logs/`
- Fuseki database: `data/fuseki/`

The `data/` folder is gitignored to avoid committing large files.

## Documentation

- `README.md` - This file (quick start and overview)
- `CHANGELOG.md` - Complete development history
- `progress.md` - Simple explanation of technologies and implementation

## License

[Add your license here]
