#!/bin/bash
# Start all services for the Transport Knowledge Graph Dashboard
# Comprehensive script: handles everything needed to run the application perfectly
# Optimized for fast startup: all slow operations run in background

set -e  # Exit on error (but we'll handle errors gracefully)

PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$PROJECT_DIR"

# Color codes for output
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# PID file directory
PID_DIR="$PROJECT_DIR/data/pids"
mkdir -p "$PID_DIR"

echo "=========================================="
echo "Starting Transport Knowledge Graph Services"
echo "=========================================="
echo ""

# ============================================
# PREREQUISITE CHECKS
# ============================================

echo "0. Checking prerequisites..."

# Check for required commands
MISSING_DEPS=()
command -v java >/dev/null 2>&1 || MISSING_DEPS+=("java")
command -v mvn >/dev/null 2>&1 || MISSING_DEPS+=("mvn")
command -v python3 >/dev/null 2>&1 || MISSING_DEPS+=("python3")
command -v curl >/dev/null 2>&1 || MISSING_DEPS+=("curl")

if [ ${#MISSING_DEPS[@]} -gt 0 ]; then
    echo "   ${RED}✗ Missing dependencies: ${MISSING_DEPS[*]}${NC}"
    echo "   Please install missing dependencies and try again."
    exit 1
fi
echo "   ${GREEN}✓ All prerequisites met${NC}"

# Initialize data directory structure
echo ""
echo "   Initializing data directories..."
mkdir -p data/gtfs data/logs data/fuseki data/realtime data/pids
echo "   ${GREEN}✓ Data directories ready${NC}"

GTFS_DIR="$PROJECT_DIR/data/gtfs"
REALTIME_DIR="$PROJECT_DIR/data/realtime"
LOGS_DIR="$PROJECT_DIR/data/logs"

# Function to check if a port is in use
check_port() {
    lsof -i :$1 > /dev/null 2>&1
}

# Function to save PID to file
save_pid() {
    local name=$1
    local pid=$2
    echo "$pid" > "$PID_DIR/${name}.pid" 2>/dev/null || true
}

# Function to check if process is running
is_process_running() {
    local pid=$1
    kill -0 "$pid" 2>/dev/null
}

# ============================================
# CLEANUP: Stop existing services if running
# ============================================

echo ""
echo "   Checking for existing services..."

# Check and stop existing services if needed
if check_port 3030; then
    echo "   ${YELLOW}⚠ Port 3030 in use - stopping existing Fuseki...${NC}"
    if [ -f "$PROJECT_DIR/data/fuseki/.pid" ]; then
        kill $(cat "$PROJECT_DIR/data/fuseki/.pid" 2>/dev/null) 2>/dev/null || true
    fi
    pkill -f "fuseki-server" 2>/dev/null || true
    sleep 2
fi

if check_port 8080; then
    echo "   ${YELLOW}⚠ Port 8080 in use - stopping existing server...${NC}"
    if [ -f "$LOGS_DIR/.server_pid" ]; then
        kill $(cat "$LOGS_DIR/.server_pid" 2>/dev/null) 2>/dev/null || true
    fi
    pkill -f "spring-boot:run" 2>/dev/null || true
    pkill -f "com.transport.server.Application" 2>/dev/null || true
    sleep 2
fi

if check_port 3000; then
    echo "   ${YELLOW}⚠ Port 3000 in use - stopping existing client...${NC}"
    pkill -f "http.server 3000" 2>/dev/null || true
    sleep 1
fi

# Stop existing background processes
if [ -f "$REALTIME_DIR/.update_pid" ]; then
    REALTIME_OLD_PID=$(cat "$REALTIME_DIR/.update_pid" 2>/dev/null)
    if [ ! -z "$REALTIME_OLD_PID" ] && is_process_running "$REALTIME_OLD_PID"; then
        echo "   ${YELLOW}⚠ Stopping existing real-time updater...${NC}"
        kill "$REALTIME_OLD_PID" 2>/dev/null || true
    fi
fi

echo "   ${GREEN}✓ Cleanup complete${NC}"

# ============================================
# BACKGROUND TASKS (non-blocking)
# ============================================

echo ""
echo "1. Starting background tasks..."

# Background task: Check and update GTFS data if needed
(
    set +e  # Don't exit on error in background task
    exec > "$LOGS_DIR/gtfs-update.log" 2>&1
    echo "[$(date)] Starting GTFS data check..."
    
    NEEDS_DOWNLOAD=false
    NEEDS_UPDATE=false
    
    if [ ! -f "$GTFS_DIR/stops.txt" ] || [ -z "$(ls -A $GTFS_DIR/*.txt 2>/dev/null)" ]; then
        NEEDS_DOWNLOAD=true
        echo "[$(date)] No GTFS data found. Downloading..."
    elif [ ! -f "$GTFS_DIR/.last_update" ] || [ $(find "$GTFS_DIR/.last_update" -mtime +1 2>/dev/null | wc -l) -gt 0 ]; then
        REMOTE_DATE=$(curl -s -I -L "https://download.gtfs.de/germany/free/latest.zip" 2>/dev/null | grep -i "last-modified:" | cut -d' ' -f2- | tr -d '\r')
        if [ ! -z "$REMOTE_DATE" ]; then
            REMOTE_TS=$(date -j -f "%a, %d %b %Y %H:%M:%S" "$REMOTE_DATE" "+%s" 2>/dev/null || \
                       date -d "$REMOTE_DATE" "+%s" 2>/dev/null || echo "0")
            LOCAL_TS=$(stat -f "%m" "$GTFS_DIR/.last_update" 2>/dev/null || \
                      stat -c "%Y" "$GTFS_DIR/.last_update" 2>/dev/null || echo "0")
            if [ "$REMOTE_TS" != "0" ] && [ "$LOCAL_TS" != "0" ] && [ "$REMOTE_TS" -gt "$LOCAL_TS" ]; then
                NEEDS_UPDATE=true
                echo "[$(date)] GTFS data outdated. Updating..."
            fi
        fi
    fi
    
    if [ "$NEEDS_DOWNLOAD" = true ] || [ "$NEEDS_UPDATE" = true ]; then
        if [ -f "$PROJECT_DIR/download-gtfs-feeds.sh" ]; then
            chmod +x "$PROJECT_DIR/download-gtfs-feeds.sh"
            "$PROJECT_DIR/download-gtfs-feeds.sh"
            touch "$GTFS_DIR/.last_update"
            echo "[$(date)] ✓ GTFS data updated"
        else
            echo "[$(date)] ⚠ Download script not found"
        fi
    else
        echo "[$(date)] ✓ GTFS data is up to date"
    fi
) &
GTFS_UPDATE_PID=$!
save_pid "gtfs-update" "$GTFS_UPDATE_PID"
echo "   ${GREEN}✓ GTFS update task started (PID: $GTFS_UPDATE_PID)${NC}"

# Background task: Download/update real-time feed
(
    set +e  # Don't exit on error in background task
    exec > "$LOGS_DIR/realtime-update.log" 2>&1
    echo "[$(date)] Starting real-time feed updater..."
    
    REALTIME_FILE="$REALTIME_DIR/realtime-free.pb"
    REALTIME_URL="https://realtime.gtfs.de/realtime-free.pb"
    
    # Initial download if needed
    if [ ! -f "$REALTIME_FILE" ] || [ $(find "$REALTIME_FILE" -mmin +1 2>/dev/null | wc -l) -gt 0 ]; then
        echo "[$(date)] Downloading real-time feed..."
        curl -L -f -s -o "$REALTIME_FILE" "$REALTIME_URL" && \
        echo "[$(date)] ✓ Real-time feed downloaded" || \
        echo "[$(date)] ⚠ Real-time feed download failed"
    else
        echo "[$(date)] ✓ Real-time feed exists (recent)"
    fi
    
    # Continuous update loop
    while true; do
        sleep 10
        curl -L -f -s -o "$REALTIME_FILE.tmp" "$REALTIME_URL" && \
        mv "$REALTIME_FILE.tmp" "$REALTIME_FILE" 2>/dev/null && \
        echo "[$(date)] Updated real-time feed" || \
        echo "[$(date)] ⚠ Real-time feed update failed"
    done
) &
REALTIME_UPDATE_PID=$!
save_pid "realtime-update" "$REALTIME_UPDATE_PID"
echo "$REALTIME_UPDATE_PID" > "$REALTIME_DIR/.update_pid" 2>/dev/null
echo "   ${GREEN}✓ Real-time feed updater started (PID: $REALTIME_UPDATE_PID)${NC}"

# ============================================
# START SERVICES (parallel, non-blocking)
# ============================================

echo ""
echo "2. Starting core services..."

# 1. Start Fuseki (SPARQL Endpoint)
echo ""
echo "   Starting Fuseki (SPARQL Endpoint)..."
if check_port 3030; then
    echo "   ${YELLOW}⚠ Port 3030 already in use${NC}"
else
    # Download Fuseki if needed
    if [ ! -d "fuseki-setup/apache-jena-fuseki-4.10.0" ]; then
        echo "   Downloading Fuseki (this may take a minute)..."
        mkdir -p fuseki-setup
        cd fuseki-setup
        if [ ! -f "fuseki.tar.gz" ]; then
            curl -L -o fuseki.tar.gz https://dlcdn.apache.org/jena/binaries/apache-jena-fuseki-4.10.0.tar.gz
        fi
        if [ ! -d "apache-jena-fuseki-4.10.0" ]; then
            tar -xzf fuseki.tar.gz
        fi
        cd ..
    fi
    
    cd fuseki-setup/apache-jena-fuseki-4.10.0
    chmod +x fuseki-server
    nohup ./fuseki-server --update --mem /transport > "$LOGS_DIR/fuseki.log" 2>&1 &
    FUSEKI_PID=$!
    save_pid "fuseki" "$FUSEKI_PID"
    echo "$FUSEKI_PID" > "$PROJECT_DIR/data/fuseki/.pid" 2>/dev/null
    echo "   ${GREEN}✓ Fuseki starting (PID: $FUSEKI_PID)${NC}"
    cd "$PROJECT_DIR"
fi

# 2. Start Spring Boot Server (in parallel with Fuseki)
echo ""
echo "   Starting Spring Boot Server..."
if check_port 8080; then
    echo "   ${YELLOW}⚠ Port 8080 already in use${NC}"
else
    cd server
    # Ensure kg-pipeline dependency is installed
    cd "$PROJECT_DIR/kg-pipeline"
    if [ ! -f "target/kg-pipeline-1.0-SNAPSHOT.jar" ]; then
        echo "   Installing kg-pipeline dependency..."
        mvn clean install -DskipTests -q > "$LOGS_DIR/kg-pipeline-install.log" 2>&1 || true
    fi
    cd "$PROJECT_DIR/server"
    # Ensure Maven dependencies are available
    if [ ! -d "target" ] || [ ! -f "target/classes/com/transport/server/Application.class" ]; then
        echo "   Compiling server (first time setup)..."
        mvn clean compile -q > "$LOGS_DIR/maven-compile.log" 2>&1 || true
    fi
    nohup mvn spring-boot:run > "$LOGS_DIR/server.log" 2>&1 &
    SERVER_PID=$!
    save_pid "server" "$SERVER_PID"
    echo "$SERVER_PID" > "$LOGS_DIR/.server_pid" 2>/dev/null
    echo "   ${GREEN}✓ Server starting (PID: $SERVER_PID)${NC}"
    cd "$PROJECT_DIR"
fi

# 3. Start Client Web Server (React/Vite)
echo ""
echo "   Starting Client Web Server (React/Vite)..."
if check_port 3000; then
    echo "   ${YELLOW}⚠ Port 3000 already in use${NC}"
else
    cd client
    # Check if node_modules exists, install if not
    if [ ! -d "node_modules" ]; then
        echo "   Installing dependencies..."
        npm install > "$LOGS_DIR/npm-install.log" 2>&1
    fi
    nohup npm run dev > "$LOGS_DIR/client.log" 2>&1 &
    CLIENT_PID=$!
    save_pid "client" "$CLIENT_PID"
    echo "   ${GREEN}✓ Client server starting (PID: $CLIENT_PID)${NC}"
    cd "$PROJECT_DIR"
fi

# ============================================
# WAIT FOR SERVICES (minimal waits)
# ============================================

echo ""
echo "3. Waiting for services to be ready..."

# Wait for Fuseki (max 15 seconds, check every 0.5s)
FUSEKI_READY=false
for i in {1..30}; do
    sleep 0.5
    if curl -s -X POST "http://localhost:3030/transport/sparql" -H "Content-Type: application/sparql-query" -d "ASK { ?s ?p ?o }" > /dev/null 2>&1; then
        FUSEKI_READY=true
        echo "   ${GREEN}✓ Fuseki is ready${NC}"
        break
    fi
done
if [ "$FUSEKI_READY" = false ]; then
    echo "   ${YELLOW}⚠ Fuseki may still be starting (will continue in background)${NC}"
fi

# Wait for Spring Boot (max 20 seconds, check every 0.5s)
SERVER_READY=false
for i in {1..40}; do
    sleep 0.5
    if curl -s http://localhost:8080/api/health > /dev/null 2>&1; then
        SERVER_READY=true
        echo "   ${GREEN}✓ Server is ready${NC}"
        break
    fi
done
if [ "$SERVER_READY" = false ]; then
    echo "   ${YELLOW}⚠ Server may still be starting (will continue in background)${NC}"
fi

# Client is ready immediately (just needs port check)
if check_port 3000; then
    echo "   ${GREEN}✓ Client is ready${NC}"
else
    echo "   ${YELLOW}⚠ Client may still be starting${NC}"
fi

# ============================================
# BACKGROUND: Load GTFS data into Fuseki
# ============================================

echo ""
echo "4. Setting up GTFS data loading..."

# Background task: Load GTFS data if available and not already loaded
(
    set +e  # Don't exit on error in background task
    exec >> "$LOGS_DIR/gtfs-load.log" 2>&1
    echo "[$(date)] Starting GTFS data loader..."
    
    # Wait for both services to be ready
    echo "[$(date)] Waiting for services to be ready..."
    for i in {1..60}; do
        if curl -s -X POST "http://localhost:3030/transport/sparql" -H "Content-Type: application/sparql-query" -d "ASK { ?s ?p ?o }" > /dev/null 2>&1 && \
           curl -s http://localhost:8080/api/health > /dev/null 2>&1; then
            echo "[$(date)] Services are ready"
            break
        fi
        sleep 1
    done
    
    # Check if GTFS data exists
    if [ -f "$GTFS_DIR/stops.txt" ] && [ -f "$GTFS_DIR/routes.txt" ]; then
        sleep 2  # Brief pause to ensure services are fully ready
        
        # Check if data is already in Fuseki
        STOP_COUNT_IN_FUSEKI=$(curl -s -X POST "http://localhost:3030/transport/sparql" \
            -H "Content-Type: application/sparql-query" \
            -d "PREFIX transport: <http://transport.example.org/ontology#> SELECT (COUNT(?stop) AS ?count) WHERE { ?stop a transport:TransportStop . }" \
            2>/dev/null | grep -o '"value" : "[0-9]*"' | grep -o '[0-9]*' | head -1)
        
        if [ -z "$STOP_COUNT_IN_FUSEKI" ]; then
            STOP_COUNT_IN_FUSEKI=0
        fi
        
        if [ "$STOP_COUNT_IN_FUSEKI" = "0" ]; then
            echo "[$(date)] Loading GTFS data into knowledge graph..."
            curl -s -X POST "http://localhost:8080/api/load-gtfs?directory=$GTFS_DIR" > /dev/null 2>&1
            echo "[$(date)] ✓ GTFS loading started (check server.log for progress)"
        else
            echo "[$(date)] ✓ GTFS data already loaded ($STOP_COUNT_IN_FUSEKI stops)"
        fi
    else
        echo "[$(date)] ⚠ GTFS data not found. Waiting for download to complete..."
        # Wait up to 10 minutes for GTFS download
        for i in {1..120}; do
            sleep 5
            if [ -f "$GTFS_DIR/stops.txt" ] && [ -f "$GTFS_DIR/routes.txt" ]; then
                echo "[$(date)] GTFS data found, loading into knowledge graph..."
                curl -s -X POST "http://localhost:8080/api/load-gtfs?directory=$GTFS_DIR" > /dev/null 2>&1
                echo "[$(date)] ✓ GTFS loading started"
                break
            fi
        done
    fi
) &
GTFS_LOAD_PID=$!
save_pid "gtfs-load" "$GTFS_LOAD_PID"
echo "   ${GREEN}✓ GTFS loader started (PID: $GTFS_LOAD_PID)${NC}"

# ============================================
# STATUS SUMMARY
# ============================================

echo ""
echo "=========================================="
echo "Service Status"
echo "=========================================="
echo ""

# Quick status check
if curl -s http://localhost:3030 > /dev/null 2>&1; then
    echo "${GREEN}✓ Fuseki:     http://localhost:3030${NC}"
else
    echo "${YELLOW}✗ Fuseki:     Starting...${NC}"
fi

if curl -s http://localhost:8080/api/health > /dev/null 2>&1; then
    echo "${GREEN}✓ Server:     http://localhost:8080/api/health${NC}"
else
    echo "${YELLOW}✗ Server:     Starting...${NC}"
fi

if curl -s http://localhost:3000 > /dev/null 2>&1; then
    echo "${GREEN}✓ Client:     http://localhost:3000${NC}"
else
    echo "${YELLOW}✗ Client:     Starting...${NC}"
fi

echo ""
echo "=========================================="
echo "${GREEN}🎉 Services Started!${NC}"
echo "=========================================="
echo ""
echo "Access Points:"
echo "  Dashboard:  http://localhost:3000"
echo "  API:        http://localhost:8080/api/health"
echo "  Fuseki:     http://localhost:3030"
echo ""
echo "Background Tasks:"
echo "  • GTFS data update: PID $GTFS_UPDATE_PID"
echo "  • Real-time feed:   PID $REALTIME_UPDATE_PID"
echo "  • GTFS loading:     PID $GTFS_LOAD_PID"
echo ""
echo "Note:"
echo "  • Services are ready to use immediately"
echo "  • GTFS data updates happen in background"
echo "  • Station index loads automatically after GTFS data is ready"
echo "  • Fallback stations are available while data loads"
echo ""
echo "Logs:"
echo "  Fuseki:  $LOGS_DIR/fuseki.log"
echo "  Server:  $LOGS_DIR/server.log"
echo "  Client:  $LOGS_DIR/client.log"
echo "  GTFS:    $LOGS_DIR/gtfs-update.log"
echo "  Load:    $LOGS_DIR/gtfs-load.log"
echo "  Realtime: $LOGS_DIR/realtime-update.log"
echo ""
echo "PIDs saved in: $PID_DIR/"
echo ""
echo "To stop all services:"
echo "  ./stop-all-services.sh"
echo ""
