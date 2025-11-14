# 🚀 Project Running Status

## ✅ Currently Running Services

### 1. Dashboard (Client) - ✅ RUNNING
- **URL:** http://localhost:3000
- **Status:** Active
- **What you can do:** View the dashboard UI, interact with filters, see the map

### 2. API Server (Spring Boot) - ✅ RUNNING  
- **URL:** http://localhost:8080/api/health
- **Status:** Active
- **Endpoints:**
  - `GET /api/health` - Health check
  - `POST /api/filters` - Send filter criteria
  - `GET /api/data` - Query transport data
  - `POST /api/load-gtfs` - Load GTFS static data

### 3. Fuseki (SPARQL Endpoint) - ⚠️ NOT RUNNING
- **URL:** http://localhost:3030
- **Status:** Not started
- **Why needed:** Required to store and query GTFS data
- **Impact:** GTFS loading will fail without Fuseki

## 📱 Access the Dashboard

**👉 Open in your browser:** http://localhost:3000

You should see:
- Interactive map (Leaflet)
- Filter controls (station, transport type, time range)
- Data table for departures
- Status indicators

## 🔧 To Complete Setup (Fuseki)

Fuseki is required to store the GTFS data. Here are options:

### Option 1: Homebrew (macOS)
```bash
brew install jena
fuseki-server --update --mem /transport
```

### Option 2: Manual Download
1. Visit: https://jena.apache.org/download/
2. Download: `apache-jena-fuseki-4.10.0.tar.gz`
3. Extract: `tar -xzf apache-jena-fuseki-4.10.0.tar.gz`
4. Run: `cd apache-jena-fuseki-4.10.0 && ./fuseki-server --update --mem /transport`

### Option 3: Docker (if available)
```bash
docker run -d --name fuseki -p 3030:3030 stain/jena-fuseki
```

## 📊 Current Capabilities

### ✅ What Works Now:
- Dashboard UI is accessible
- API server is responding
- Health checks work
- Filter UI is functional
- Map displays (empty until data loaded)

### ⚠️ What Needs Fuseki:
- Loading GTFS static data
- Storing data in knowledge graph
- Querying transport data
- Real-time data updates

## 🧪 Test the Running Services

### 1. Test Dashboard
```bash
# Open in browser
open http://localhost:3000
# Or visit manually
```

### 2. Test API Health
```bash
curl http://localhost:8080/api/health
# Should return: {"status":"healthy","service":"transport-server"}
```

### 3. Test API Endpoints
```bash
# Send filters
curl -X POST http://localhost:8080/api/filters \
  -H "Content-Type: application/json" \
  -d '{"station":"München"}'

# Query data (will be empty without Fuseki)
curl http://localhost:8080/api/data?station=München
```

## 📝 Logs

View service logs:
```bash
# Server logs
tail -f server.log

# Client logs  
tail -f client.log

# Fuseki logs (when running)
tail -f fuseki.log
```

## 🛑 Stop Services

To stop all services:
```bash
# Stop server
pkill -f spring-boot:run

# Stop client
pkill -f "http.server 3000"

# Stop Fuseki (when running)
pkill -f fuseki-server
```

## 🎯 Next Steps

1. **Open Dashboard:** http://localhost:3000 ✅ (Ready now!)
2. **Install Fuseki:** Follow one of the options above
3. **Load GTFS Data:** After Fuseki is running:
   ```bash
   curl -X POST "http://localhost:8080/api/load-gtfs?directory=./gtfs"
   ```
4. **Query Data:** After loading:
   ```bash
   curl "http://localhost:8080/api/data?station=München"
   ```

---

**Last Updated:** 2025-11-13  
**Status:** Dashboard and API running, Fuseki needed for data storage

