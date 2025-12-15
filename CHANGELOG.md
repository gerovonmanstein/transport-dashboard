# Changelog

## Transport Knowledge Graph Dashboard

A complete data engineering pipeline that converts public transport data (GTFS) into RDF triples and provides an interactive web dashboard for visualization.

## Version 2.0 (December 2025) Architecture Modernization

### Major Changes

**Backend Migration**
Replaced Java Spring Boot with Python FastAPI for a leaner, more maintainable backend.

**Database Migration**
Switched from Apache Jena Fuseki to Oxigraph for improved performance and simpler deployment.

**Real-Time Updates**
Implemented WebSocket for status and statistics updates, eliminating HTTP polling overhead.

**Docker Simplification**
Reduced from four containers to three by integrating the data loader into the server.

### Features Added

**WebSocket Status Updates**
* Single persistent connection replaces repeated HTTP polling
* Combined status and GTFS statistics in one message
* Automatic reconnection on disconnect

**Map Tile Improvements**
* Fixed OpenRailwayMap in light mode (missing base layer)
* Improved dark mode contrast for street view
* Proper layer stacking for railway overlay

**Departure Display Enhancements**
* Date separators between days (e.g., "Monday 16.12.2025")
* Relative date labels (Today, Tomorrow)
* Unified dark mode color scheme
* Infinite scroll loading

**Station Consolidation**
* Large stations with multiple platforms merged into single entries
* Departures aggregated across all platform stop IDs
* Improved search relevance

**Unicode Normalization**
* Fixed station name matching for names with umlauts
* Consistent handling of Ü/ü, Ö/ö, Ä/ä characters

### Technical Stack

| Layer | Technology |
|-------|------------|
| Frontend | React 18, TypeScript, Vite, Leaflet.js |
| Backend | FastAPI, Python 3.9, uvicorn |
| Database | Oxigraph (RDF triple store) |
| Deployment | Docker Compose, nginx |

## Version 1.0 (Original Implementation)

### Phase 1: Core Infrastructure
* Maven project structure (server, kg-pipeline modules)
* Spring Boot REST API
* React client with Leaflet map
* Custom RDF ontology for transport data
* Apache Jena Fuseki SPARQL endpoint

### Phase 2: Knowledge Graph Pipeline
* ApiConnector for Deutsche Bahn and GTFS.de APIs
* DataProcessor for JSON parsing
* RdfMapper for RDF triple generation
* SparqlInterface for graph database operations

### Phase 3: GTFS Data Loading
* Complete GTFS static loader (stops, routes, trips, stop_times)
* Support for 433K+ stops, 24K+ routes, 1.5M+ trips
* Batch storage for large datasets

### Phase 4: GTFS Realtime Integration
* Protobuf feed parsing
* Vehicle positions and trip updates
* Service alerts
* Scheduled 10-second updates

### Phase 5: Client Features
* Station autocomplete with fuzzy matching
* Real-time vehicle markers on map
* Departure boards with delay information
* Color-coded transport types

## Data Sources

* GTFS Static: https://gtfs.de (free German rail feed)
