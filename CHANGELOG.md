# Changelog

## Project: Public Transport Knowledge Graph Dashboard

### Summary
A complete data engineering pipeline that converts public transport data (GTFS static and real-time) into RDF triples and provides an interactive web dashboard for visualization.

---

## Development Timeline

### Phase 1: Core Infrastructure (Initial Setup)
- **Project Structure**: Created Maven modules (server, kg-pipeline)
- **Spring Boot Server**: Basic REST API with health endpoint
- **Client Dashboard**: React application with Leaflet map visualization
- **Ontology**: Defined RDF ontology for transport data (`ontology.ttl`)
- **Fuseki Setup**: Configured Apache Jena Fuseki as SPARQL endpoint

### Phase 2: Knowledge Graph Pipeline Implementation
- **ApiConnector**: HTTP client for fetching transport API data
  - Support for Deutsche Bahn API
  - Support for Flixbus API
  - GTFS.de API integration (realtime and static feeds)
- **DataProcessor**: JSON parsing and data transformation
  - Multiple API response format handling
  - Data filtering capabilities
  - GTFS data processing methods
- **RdfMapper**: Converts processed data to RDF triples
  - Uses custom transport ontology
  - Creates related resources (stops, lines, trips)
  - Generates unique IDs for entities
- **SparqlInterface**: SPARQL query and update interface
  - Connection to Fuseki endpoint
  - Batch storage for large models
  - Multiple query methods for different use cases
  - Fixed `modelToString()` bug (proper Turtle serialization)

### Phase 3: Server-Pipeline Integration
- **TransportService**: Service layer orchestrating pipeline components
  - `fetchAndStoreGtfsData()`: Fetches and stores API data
  - `queryTransportData()`: Queries knowledge graph with filters
  - `loadGtfsStaticData()`: Loads GTFS static CSV files
  - `loadGtfsRealtimeData()`: Downloads and processes GTFS-RT feeds
  - Scheduled tasks for automatic updates
- **Controller Updates**: Full REST API integration
  - `/api/filters`: Receive filter criteria
  - `/api/data`: Query and return filtered data
  - `/api/load-gtfs`: Load GTFS static data from files
  - `/api/realtime/update`: Trigger real-time data update
  - `/api/realtime/vehicles`: Get real-time vehicle positions
  - `/api/realtime/data`: Get all real-time data
  - `/api/departures`: Get departures for a station
  - `/api/autocomplete`: Station name autocomplete
- **Dependency Integration**: Added kg-pipeline as dependency to server module

### Phase 4: GTFS Static Data Loading
- **GtfsLoader**: Complete GTFS static data loader
  - Parses CSV files (stops.txt, routes.txt, trips.txt, stop_times.txt, etc.)
  - Converts to RDF triples using transport ontology
  - Handles large datasets (3.59M+ statements)
  - Incremental loading support
- **Data Statistics**: 
  - 433,464+ stops loaded
  - 24,858+ routes loaded
  - 1,536,088+ trips loaded
  - 31,064+ stop times loaded
- **Query Enhancements**: Multiple SPARQL query methods
  - `queryGtfsDataByStation()`: Comprehensive station queries
  - `queryStopsByStation()`: Stop information queries
  - `queryDeparturesForStation()`: Departure board queries
  - `queryStationSuggestions()`: Autocomplete support

### Phase 5: GTFS Realtime Integration
- **GtfsRealtimeDownloader**: Downloads GTFS-RT protobuf feeds
  - Support for free feed: `https://realtime.gtfs.de/realtime-free.pb`
  - Automatic feed download
- **GtfsRealtimeParser**: Parses GTFS-RT protobuf data
  - Vehicle positions extraction
  - Trip updates (delays, cancellations)
  - Service alerts parsing
- **GtfsRealtimeLoader**: Complete real-time data loader
  - Downloads and parses protobuf feeds
  - Converts to RDF format
  - Stores in knowledge graph
- **Scheduled Updates**: Automatic real-time data updates every 10 seconds
- **Real-time Features**:
  - Live vehicle positions on map
  - Real-time departures with delays
  - Trip update information
  - Service alerts

### Phase 6: Client Dashboard Enhancements
- **Autocomplete**: Station name search with suggestions
  - Fuzzy matching for station name variations
  - Keyboard navigation (arrow keys, Enter, Escape)
  - Debounced API calls
- **Real-time Updates**: 
  - Live vehicle markers on map (updates every 10 seconds)
  - Vehicle direction indicators
  - Smooth animation for vehicle movement
  - Color-coded transport types
- **Departures Panel**: 
  - Real-time delay information
  - Color-coded delays (red/green)
  - Cancellation status
  - Platform information
- **Map Features**:
  - Interactive markers
  - Station selection
  - Auto-zoom to results
  - Vehicle position tracking

### Phase 7: Bug Fixes and Improvements
- **Fixed SparqlInterface.modelToString()**: Proper RDF serialization
- **Fixed coordinate extraction**: Better RDF literal parsing
- **Improved error handling**: Comprehensive try-catch blocks
- **Batch storage**: Efficient storage of large models
- **Query fallbacks**: Multiple query strategies for better results
- **Station name normalization**: Handles variations (HBF, Hbf, Hauptbahnhof)
- **Data folder organization**: Moved large files to `data/` directory
- **Log management**: Centralized logging in `data/logs/`

### Phase 8: Documentation and Cleanup
- **Consolidated documentation**: Reduced from 25+ markdown files to essential docs (README, CHANGELOG, progress.md)
- **Updated start scripts**: Path updates for data folder
- **Created CHANGELOG**: Complete development history
- **Created progress.md**: Simple explanation of technologies and implementation
- **Gitignore**: Added for data folder

---

## Technical Details

### Technologies Used
- **Backend**: Java 17, Spring Boot 3.2.0, Apache Jena 4.9.0
- **Frontend**: React 18, Vite, Leaflet.js
- **Data Formats**: GTFS (CSV), GTFS-RT (Protocol Buffers), RDF/Turtle
- **SPARQL Endpoint**: Apache Jena Fuseki 4.10.0
- **Build Tools**: Apache Maven 3.6+, npm/Vite

### Key Features
1. **GTFS Static Data**: Complete German transport network (433K+ stops)
2. **GTFS Realtime**: Live vehicle positions and trip updates
3. **Interactive Map**: Real-time visualization with Leaflet
4. **Autocomplete Search**: Fast station name lookup
5. **RESTful API**: Complete API for data access
6. **Knowledge Graph**: RDF-based data storage and querying

### Data Sources
- **GTFS Static**: GTFS.de free feeds
- **GTFS Realtime**: `https://realtime.gtfs.de/realtime-free.pb`
- **Coverage**: All of Germany

---

## Current Status: ✅ Fully Operational

All systems tested and working:
- ✅ Fuseki SPARQL endpoint
- ✅ Spring Boot server
- ✅ Client dashboard
- ✅ GTFS static data loading
- ✅ GTFS realtime integration
- ✅ Real-time vehicle tracking
- ✅ Station search and autocomplete
- ✅ Departure information with delays

