# Project Progress

## What This Project Does

This project creates a web dashboard for viewing public transport information in Germany. It shows:
- Interactive map with stations and live vehicle positions
- Station search with autocomplete
- Real-time departure information with delays
- Live vehicle tracking on the map (not working)

## Technologies Used

### Backend
- **Java 17** - Main programming language
- **Spring Boot 3.2** - Web server framework that handles HTTP requests
- **Apache Jena 4.9** - Library for working with RDF (Resource Description Framework) data
- **Apache Jena Fuseki 4.10** - SPARQL database server that stores the transport data
- **Maven** - Build tool for compiling and managing Java dependencies

### Frontend
- **React 18** - JavaScript framework for building the user interface
- **Vite** - Fast build tool and development server
- **Leaflet.js** - Map library for displaying interactive maps

### Data Formats
- **GTFS (CSV)** - Static schedule data (stops, routes, trips)
- **GTFS-RT (Protocol Buffers)** - Real-time vehicle positions and delays
- **RDF/Turtle** - Knowledge graph format for storing data relationships

## How It Works

### 1. Data Loading
- GTFS static data (CSV files) are loaded from `data/gtfs/` directory
- The `GtfsLoader` class reads CSV files and converts them into RDF triples
- Data is stored in Apache Fuseki (SPARQL database)
- Real-time data is downloaded every 10 seconds from `https://realtime.gtfs.de/realtime-free.pb`
- The `GtfsRealtimeParser` extracts vehicle positions and trip updates from protobuf format

### 2. Data Storage
- All data is stored as RDF triples in Fuseki
- RDF allows relationships between stations, routes, trips, and vehicles
- SPARQL queries are used to retrieve data from the knowledge graph
- The `SparqlInterface` class handles all database operations

### 3. API Layer
- Spring Boot server runs on port 8080
- REST API endpoints handle requests from the frontend:
  - `/api/departures` - Get departures for a station
  - `/api/autocomplete` - Get station name suggestions
  - `/api/realtime/vehicles` - Get live vehicle positions
  - `/api/load-gtfs` - Load GTFS data from files
- The `TransportService` class orchestrates data fetching and querying

### 4. Frontend
- React app runs on port 3000
- Components:
  - `Map.jsx` - Displays Leaflet map with stations and vehicles
  - `Departures.jsx` - Shows departure board with delays
  - `Autocomplete.jsx` - Station search with suggestions
  - `Filters.jsx` - Filter by transport type and time
- Data is fetched from the Spring Boot API using `fetch()` calls
- Real-time updates happen every 10 seconds for vehicle positions

### 5. Data Flow
```
GTFS CSV Files → GtfsLoader → RDF Triples → Fuseki Database
                                                      ↓
GTFS-RT Feed → GtfsRealtimeParser → RDF Triples → Fuseki Database
                                                      ↓
                                            SPARQL Queries
                                                      ↓
                                         Spring Boot API
                                                      ↓
                                            React Frontend
```

## Project Structure

- **server/** - Spring Boot REST API server
- **kg-pipeline/** - Data processing: GTFS loading, RDF mapping, SPARQL queries
- **client/** - React frontend application
- **data/** - GTFS files, logs, and Fuseki database (not in git)
- **fuseki-setup/** - Apache Fuseki installation files

## Key Components

### kg-pipeline Module
- `GtfsLoader` - Loads GTFS static data from CSV files
- `GtfsRealtimeLoader` - Downloads and processes real-time feeds
- `GtfsRealtimeParser` - Parses protobuf format to extract vehicle data
- `RdfMapper` - Converts data to RDF format using custom ontology
- `SparqlInterface` - Handles all SPARQL queries and updates

### server Module
- `Controller` - REST API endpoints
- `TransportService` - Business logic for data operations
- `Config` - Configuration (API URLs, database endpoints)

### client Module
- `App.jsx` - Main application component
- `Map.jsx` - Map visualization
- `Departures.jsx` - Departure board display
- `Autocomplete.jsx` - Station search
- `api.js` - API helper functions