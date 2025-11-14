#!/bin/bash
# Start all services for the Transport Knowledge Graph Dashboard

PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$PROJECT_DIR"

echo "=========================================="
echo "Starting Transport Knowledge Graph Services"
echo "=========================================="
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
    ./fuseki-server --update --mem /transport > ../../data/logs/fuseki.log 2>&1 &
    FUSEKI_PID=$!
    echo "   ✓ Fuseki starting (PID: $FUSEKI_PID)"
    sleep 3
    cd "$PROJECT_DIR"
fi

# 2. Start Spring Boot Server
echo ""
echo "2. Starting Spring Boot Server..."
if check_port 8080; then
    echo "   ⚠ Port 8080 already in use (Server may already be running)"
else
    cd server
    mvn spring-boot:run > ../data/logs/server.log 2>&1 &
    SERVER_PID=$!
    echo "   ✓ Server starting (PID: $SERVER_PID)"
    echo "   Waiting for server to be ready..."
    sleep 10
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

