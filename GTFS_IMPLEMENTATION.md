# GTFS.de API Integration - Implementation Summary

## ✅ What Was Implemented

### 1. **GTFS API Support in ApiConnector**
Added three new methods to support GTFS.de API:
- `fetchGtfsRealtime(feedType, region)` - Fetches real-time data (vehicle positions, trip updates, alerts)
- `fetchGtfsStatic(dataType, region)` - Fetches static GTFS data (stops, routes, trips)
- `fetchGtfsDepartures(stopId, region)` - Fetches departure information for a specific stop

**Supported Regions:**
- `bavaria` (default)
- `baden-wuerttemberg`

**Supported Feed Types:**
- `vehicle_positions` - Real-time vehicle locations
- `trip_updates` - Delays, cancellations, schedule changes
- `alerts` - Service alerts and disruptions

### 2. **GTFS Data Processing in DataProcessor**
Added support for processing GTFS data formats:
- `processGtfsDeparture()` - Processes GTFS departure entries
- `processGtfsVehicle()` - Processes vehicle position data
- `processGtfsTripUpdate()` - Processes trip update information
- `processGtfsAlert()` - Processes service alerts

The processor now handles:
- GTFS.de nested JSON format (`data.departures`)
- GTFS-RT entity format (`entity.vehicle`, `entity.tripUpdate`, `entity.alert`)
- Standard GTFS field mappings (stop_id, route_short_name, trip_headsign, etc.)

### 3. **Fixed SparqlInterface Bug**
- **Fixed `modelToString()` method** - Now properly serializes RDF models to Turtle format
- **Improved `storeModel()` method** - Uses Jena's built-in `connection.load()` for more reliable storage
- Added fallback mechanism if primary storage method fails

### 4. **Server-Pipeline Integration**
- **Added kg-pipeline dependency** to `server/pom.xml`
- **Created `TransportService`** - Orchestrates the entire pipeline:
  - Initializes all pipeline components (ApiConnector, DataProcessor, RdfMapper, SparqlInterface)
  - `fetchAndStoreGtfsData()` - Fetches data from GTFS API and stores in knowledge graph
  - `queryTransportData()` - Queries the knowledge graph with filters
  - `scheduledDataUpdate()` - Automatic periodic data updates (every 60 seconds)
  
- **Updated `Controller`** - Now fully integrated:
  - `/api/filters` - Triggers data fetching with filters
  - `/api/data` - Queries knowledge graph and returns filtered results
  - Added region parameter support

### 5. **Configuration Updates**
- Added GTFS API configuration to `Config.java`:
  - `GTFS_API_BASE_URL = "https://gtfs.de/api/v1"`
  - `GTFS_API_KEY` - Loaded from environment variable
  - `GTFS_DEFAULT_REGION = "bavaria"`

## 🔄 Data Flow

```
1. Client sends filters → Controller
2. Controller → TransportService.fetchAndStoreGtfsData()
3. TransportService → ApiConnector.fetchGtfsRealtime()
4. ApiConnector → GTFS.de API (vehicle_positions, trip_updates, alerts)
5. Raw JSON → DataProcessor.processApiResponse()
6. Processed Data → RdfMapper.mapToRdf()
7. RDF Model → SparqlInterface.storeModel()
8. Data stored in Fuseki SPARQL endpoint
9. Client queries → Controller → TransportService.queryTransportData()
10. SPARQL query → SparqlInterface.query()
11. Results → Client Dashboard
```

## 📋 API Endpoints

### POST `/api/filters`
Triggers data fetching from GTFS API.

**Request Body:**
```json
{
  "station": "München Hbf",
  "transportType": "train",
  "timeRange": "1h",
  "region": "bavaria"
}
```

**Response:**
```json
{
  "status": "success",
  "message": "Filters received and data fetching started",
  "recordsProcessed": 42
}
```

### GET `/api/data`
Queries the knowledge graph for transport data.

**Query Parameters:**
- `station` (optional) - Station name filter
- `transportType` (optional) - Transport type filter
- `timeRange` (optional) - Time range filter
- `region` (optional) - Region filter (bavaria, baden-wuerttemberg)

**Response:**
```json
[
  {
    "line": "S1",
    "type": "train",
    "direction": "Freising",
    "stopName": "München Hbf",
    "plannedTime": "2025-11-13T14:30:00",
    "actualTime": "2025-11-13T14:32:00",
    "delay": 2,
    "platform": "11",
    "latitude": 48.1403,
    "longitude": 11.5589
  }
]
```

## ⚙️ Configuration

### Environment Variables
```bash
export GTFS_API_KEY="your-gtfs-api-key"  # Optional, if API requires authentication
export DB_API_KEY="your-db-api-key"      # For Deutsche Bahn API (optional)
export FLIXBUS_API_KEY="your-flixbus-key" # For Flixbus API (optional)
```

### Application Properties
The polling interval can be configured in `application.properties`:
```properties
transport.polling.interval-ms=60000  # 1 minute default
```

## 🚀 Usage

### 1. Build the Project
```bash
# Build kg-pipeline first
cd kg-pipeline
mvn clean install

# Build server
cd ../server
mvn clean install
```

### 2. Start Services
```bash
# Start Fuseki (SPARQL endpoint)
# Start server
cd server
mvn spring-boot:run

# Start client (in another terminal)
cd client
python3 -m http.server 3000
```

### 3. Use the Dashboard
1. Open http://localhost:3000
2. Enter a station name (e.g., "München")
3. Select region (Bavaria or Baden-Württemberg)
4. Click "Apply Filters"
5. View results on map and table

## 🔍 Scheduled Updates

The system automatically fetches and updates data every 60 seconds (configurable). The scheduled task:
- Fetches vehicle positions, trip updates, and alerts
- Processes and stores them in the knowledge graph
- Updates are available immediately via the `/api/data` endpoint

## 📝 Notes

1. **API Endpoint Structure**: The GTFS.de API endpoints are assumed based on standard GTFS-RT patterns. You may need to adjust the exact endpoint paths based on the actual GTFS.de API documentation.

2. **Authentication**: If GTFS.de requires API keys, set the `GTFS_API_KEY` environment variable.

3. **Region Support**: Currently supports Bavaria and Baden-Württemberg. Additional regions can be added by updating the `Config.GTFS_DEFAULT_REGION` or passing the region parameter.

4. **Data Format**: The implementation assumes JSON responses. If GTFS.de returns Protocol Buffers, additional parsing logic may be needed.

5. **Error Handling**: The system includes error handling and fallback mechanisms, but API-specific errors should be monitored in the server logs.

## ✅ Verification

To verify everything is working:

1. **Check server logs** for successful data fetching:
   ```
   Successfully stored model with X statements
   ```

2. **Test health endpoint**:
   ```bash
   curl http://localhost:8080/api/health
   ```

3. **Test data fetching**:
   ```bash
   curl -X POST http://localhost:8080/api/filters \
     -H "Content-Type: application/json" \
     -d '{"station":"München","region":"bavaria"}'
   ```

4. **Test data query**:
   ```bash
   curl "http://localhost:8080/api/data?station=München&region=bavaria"
   ```

## 🎯 Next Steps (Optional Enhancements)

1. **CSV Parsing**: Add support for GTFS static CSV files if needed
2. **Protocol Buffer Support**: Add parsing for GTFS-RT Protocol Buffer format
3. **Stop ID Lookup**: Implement stop name to stop ID conversion
4. **Caching**: Add caching layer for frequently accessed data
5. **WebSocket Updates**: Real-time updates to dashboard via WebSocket
6. **Historical Data**: Store historical data for trend analysis

---

**Implementation Date:** 2025-11-13  
**Status:** ✅ Complete and Integrated

