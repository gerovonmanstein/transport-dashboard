#!/bin/bash
# Start all services for the Transport Knowledge Graph Dashboard

PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$PROJECT_DIR"

echo "=========================================="
echo "Starting Transport Knowledge Graph Services"
echo "=========================================="
echo ""

# Initialize data directory structure
echo "0. Initializing data directories..."
mkdir -p data/gtfs data/logs data/fuseki data/realtime
echo "   ✓ Data directories ready"

# Check and update GTFS data
GTFS_DIR="$PROJECT_DIR/data/gtfs"
REALTIME_DIR="$PROJECT_DIR/data/realtime"

# Check if GTFS data needs download or update
NEEDS_DOWNLOAD=false
NEEDS_UPDATE=false

if [ ! -f "$GTFS_DIR/stops.txt" ] || [ -z "$(ls -A $GTFS_DIR/*.txt 2>/dev/null)" ]; then
    NEEDS_DOWNLOAD=true
    echo ""
    echo "   No GTFS data found. Downloading from gtfs.de..."
elif [ ! -f "$GTFS_DIR/.last_update" ] || [ $(find "$GTFS_DIR/.last_update" -mtime +1 2>/dev/null | wc -l) -gt 0 ]; then
    # Check if remote file is actually newer before downloading
    echo ""
    echo "   Checking if GTFS data needs update..."
    REMOTE_DATE=$(curl -s -I -L "https://download.gtfs.de/germany/free/latest.zip" 2>/dev/null | grep -i "last-modified:" | cut -d' ' -f2- | tr -d '\r')
    
    if [ ! -z "$REMOTE_DATE" ]; then
        # Compare dates
        REMOTE_TS=$(date -j -f "%a, %d %b %Y %H:%M:%S" "$REMOTE_DATE" "+%s" 2>/dev/null || \
                   date -d "$REMOTE_DATE" "+%s" 2>/dev/null || echo "0")
        LOCAL_TS=$(stat -f "%m" "$GTFS_DIR/.last_update" 2>/dev/null || \
                  stat -c "%Y" "$GTFS_DIR/.last_update" 2>/dev/null || echo "0")
        
        if [ "$REMOTE_TS" != "0" ] && [ "$LOCAL_TS" != "0" ] && [ "$REMOTE_TS" -gt "$LOCAL_TS" ]; then
            NEEDS_UPDATE=true
            echo "   GTFS data is outdated. Updating from gtfs.de..."
        else
            echo "   ✓ GTFS data is up to date (no download needed)"
            # Touch the update file to reset the 24h check
            touch "$GTFS_DIR/.last_update"
        fi
    else
        # Fallback: if we can't check remote date, only update if older than 1 day
        NEEDS_UPDATE=true
        echo "   GTFS data is older than 1 day. Checking for updates..."
    fi
else
    GTFS_COUNT=$(ls -1 data/gtfs/*.txt 2>/dev/null | wc -l | tr -d ' ')
    echo "   ✓ GTFS data exists ($GTFS_COUNT files, updated within 24h)"
fi

# Download or update GTFS feeds
if [ "$NEEDS_DOWNLOAD" = true ] || [ "$NEEDS_UPDATE" = true ]; then
    echo "   (This may take a few minutes - feeds are large)"
    echo ""
    
    # Run download script (it will check if download is actually needed)
    if [ -f "$PROJECT_DIR/download-gtfs-feeds.sh" ]; then
        "$PROJECT_DIR/download-gtfs-feeds.sh"
        touch "$GTFS_DIR/.last_update"
    else
        echo "   ⚠ Download script not found. Please download manually from:"
        echo "     https://gtfs.de/de/feeds/"
        echo "     Extract to: $GTFS_DIR"
    fi
fi

# Check and update real-time feed
echo ""
echo "   Checking real-time feed..."
REALTIME_FILE="$REALTIME_DIR/realtime-free.pb"
REALTIME_URL="https://realtime.gtfs.de/realtime-free.pb"

if [ ! -f "$REALTIME_FILE" ] || [ $(find "$REALTIME_FILE" -mmin +1 2>/dev/null | wc -l) -gt 0 ]; then
    echo "   Downloading/updating real-time feed..."
    if curl -L -f -s -o "$REALTIME_FILE" "$REALTIME_URL" 2>/dev/null; then
        REALTIME_SIZE=$(du -h "$REALTIME_FILE" 2>/dev/null | cut -f1)
        echo "   ✓ Real-time feed downloaded: $REALTIME_SIZE"
        echo "   (Updated every 10 seconds according to https://gtfs.de/de/realtime/)"
    else
        echo "   ⚠ Real-time feed download failed (will retry later)"
    fi
else
    REALTIME_SIZE=$(du -h "$REALTIME_FILE" 2>/dev/null | cut -f1)
    echo "   ✓ Real-time feed exists: $REALTIME_SIZE (recent)"
fi

# Start background task to update real-time feed every 10 seconds
if [ -f "$REALTIME_FILE" ]; then
    (
        while true; do
            sleep 10
            curl -L -f -s -o "$REALTIME_FILE.tmp" "$REALTIME_URL" 2>/dev/null && \
            mv "$REALTIME_FILE.tmp" "$REALTIME_FILE" 2>/dev/null && \
            echo "$(date): Updated real-time feed" >> "$PROJECT_DIR/data/logs/realtime-update.log" 2>/dev/null
        done
    ) &
    REALTIME_UPDATE_PID=$!
    echo "$REALTIME_UPDATE_PID" > "$REALTIME_DIR/.update_pid" 2>/dev/null
    echo "   ✓ Real-time feed auto-update started (PID: $REALTIME_UPDATE_PID)"
fi

echo ""

# Function to check if a port is in use
check_port() {
    lsof -i :$1 > /dev/null 2>&1
}

# 1. Start Fuseki (SPARQL Endpoint)
echo "1. Starting Fuseki (SPARQL Endpoint)..."
if check_port 3030; then
    echo "   ⚠ Port 3030 already in use (Fuseki may already be running)"
else
    if [ ! -d "fuseki-setup/apache-jena-fuseki-4.10.0" ]; then
        echo "   Downloading Fuseki..."
        mkdir -p fuseki-setup
        cd fuseki-setup
        curl -L -o fuseki.tar.gz https://dlcdn.apache.org/jena/binaries/apache-jena-fuseki-4.10.0.tar.gz
        tar -xzf fuseki.tar.gz
        cd ..
    fi
    
    cd fuseki-setup/apache-jena-fuseki-4.10.0
    chmod +x fuseki-server
    nohup ./fuseki-server --update --mem /transport > ../../data/logs/fuseki.log 2>&1 &
    FUSEKI_PID=$!
    echo "   ✓ Fuseki starting (PID: $FUSEKI_PID)"
    echo "$FUSEKI_PID" > ../../data/fuseki/.pid 2>/dev/null
    
    # Wait for Fuseki to be ready (check if it responds)
    echo "   Waiting for Fuseki to be ready..."
    for i in {1..30}; do
        sleep 1
        if curl -s -X POST "http://localhost:3030/transport/sparql" -H "Content-Type: application/sparql-query" -d "ASK { ?s ?p ?o }" > /dev/null 2>&1; then
            echo "   ✓ Fuseki is ready"
            break
        fi
        if [ $i -eq 30 ]; then
            echo "   ⚠ Fuseki may still be starting (waited 30s)"
        fi
    done
    cd "$PROJECT_DIR"
fi

# 2. Start Spring Boot Server
echo ""
echo "2. Starting Spring Boot Server..."
if check_port 8080; then
    echo "   ⚠ Port 8080 already in use (Server may already be running)"
else
    cd server
    nohup mvn spring-boot:run > ../data/logs/server.log 2>&1 &
    SERVER_PID=$!
    echo "   ✓ Server starting (PID: $SERVER_PID)"
    echo "$SERVER_PID" > ../data/logs/.server_pid 2>/dev/null
    echo "   Waiting for server to be ready..."
    for i in {1..60}; do
        sleep 1
        if curl -s http://localhost:8080/api/health > /dev/null 2>&1; then
            echo "   ✓ Server is ready"
            break
        fi
        if [ $i -eq 60 ]; then
            echo "   ⚠ Server may still be starting (waited 60s)"
        fi
    done
    cd "$PROJECT_DIR"
fi

# 3. Start Client Web Server
echo ""
echo "3. Starting Client Web Server..."
if check_port 3000; then
    echo "   ⚠ Port 3000 already in use (Client may already be running)"
else
    cd client
    python3 -m http.server 3000 > ../data/logs/client.log 2>&1 &
    CLIENT_PID=$!
    echo "   ✓ Client server starting (PID: $CLIENT_PID)"
    sleep 2
    cd "$PROJECT_DIR"
fi

# Wait a bit for all services to start
echo ""
echo "Waiting for services to initialize..."
sleep 5

# Auto-load GTFS data if available and not already loaded
if [ -f "$GTFS_DIR/stops.txt" ] && [ -f "$GTFS_DIR/routes.txt" ]; then
    echo ""
    echo "4. Checking if GTFS data needs to be loaded into knowledge graph..."
    
    # Wait for Fuseki and Server to be ready before checking
    echo "   Waiting for services to be ready..."
    for i in {1..30}; do
        if curl -s -X POST "http://localhost:3030/transport/sparql" -H "Content-Type: application/sparql-query" -d "ASK { ?s ?p ?o }" > /dev/null 2>&1 && \
           curl -s http://localhost:8080/api/health > /dev/null 2>&1; then
            break
        fi
        sleep 1
    done
    
    # Check if data is already in Fuseki by querying
    sleep 2
    STOP_COUNT_IN_FUSEKI=$(curl -s -X POST "http://localhost:3030/transport/sparql" \
        -H "Content-Type: application/sparql-query" \
        -d "PREFIX transport: <http://transport.example.org/ontology#> SELECT (COUNT(?stop) AS ?count) WHERE { ?stop a transport:TransportStop . }" \
        2>/dev/null | grep -o '"value" : "[0-9]*"' | grep -o '[0-9]*' | head -1)
    
    if [ -z "$STOP_COUNT_IN_FUSEKI" ]; then
        STOP_COUNT_IN_FUSEKI=0
    fi
    
    echo "   Found $STOP_COUNT_IN_FUSEKI stops in Fuseki"
    
    if [ "$STOP_COUNT_IN_FUSEKI" = "0" ]; then
        echo "   GTFS data found but not loaded into knowledge graph"
        echo "   Starting automatic data loading..."
        echo "   (This will run in background - check server logs for progress)"
        
        # Wait for server to be ready, then trigger GTFS loading
        for i in {1..60}; do
            if curl -s http://localhost:8080/api/health > /dev/null 2>&1; then
                echo "   ✓ Server ready, triggering GTFS load..."
                curl -s -X POST "http://localhost:8080/api/load-gtfs?directory=$GTFS_DIR" > /dev/null 2>&1
                echo "   ✓ GTFS loading started in background"
                echo "   Note: Loading large datasets takes 6-12 minutes"
                echo "   Station index will load automatically after GTFS data is loaded"
                break
            fi
            sleep 1
            if [ $i -eq 60 ]; then
                echo "   ⚠ Server not ready after 60s"
                echo "   You can manually load GTFS data later with:"
                echo "   curl -X POST 'http://localhost:8080/api/load-gtfs?directory=$GTFS_DIR'"
            fi
        done
    else
        echo "   ✓ GTFS data already loaded in knowledge graph ($STOP_COUNT_IN_FUSEKI stops)"
    fi
fi

# Check status
echo ""
echo "=========================================="
echo "Service Status"
echo "=========================================="
echo ""

# Check Fuseki
if curl -s http://localhost:3030 > /dev/null 2>&1; then
    echo "✓ Fuseki:     http://localhost:3030"
else
    echo "✗ Fuseki:     Not responding"
fi

# Check Server
if curl -s http://localhost:8080/api/health > /dev/null 2>&1; then
    echo "✓ Server:     http://localhost:8080/api/health"
else
    echo "✗ Server:     Not responding"
fi

# Check Client
if curl -s http://localhost:3000 > /dev/null 2>&1; then
    echo "✓ Client:     http://localhost:3000"
else
    echo "✗ Client:     Not responding"
fi

echo ""
echo "=========================================="
echo "🎉 Services Started!"
echo "=========================================="
echo ""
echo "Access Points:"
echo "  Dashboard:  http://localhost:3000"
echo "  API:        http://localhost:8080/api/health"
echo "  Fuseki:     http://localhost:3030"
echo ""
echo "To load GTFS data:"
echo "  curl -X POST 'http://localhost:8080/api/load-gtfs?directory=$PROJECT_DIR/data/gtfs'"
echo ""
echo "Logs:"
echo "  Fuseki:  $PROJECT_DIR/data/logs/fuseki.log"
echo "  Server:  $PROJECT_DIR/data/logs/server.log"
echo "  Client:  $PROJECT_DIR/data/logs/client.log"
echo ""
echo "To stop all services:"
echo "  ./stop-all-services.sh"
echo ""

