#!/bin/bash
# Start script for the entire application

echo "Starting Public Transport Knowledge Graph Dashboard..."
echo ""

# Check if Fuseki is running
if ! curl -s http://localhost:3030 > /dev/null 2>&1; then
    echo "Starting Fuseki..."
    cd ~/apache-jena-fuseki-4.9.0
    ./fuseki-server --update --mem /transport > ~/fuseki.log 2>&1 &
    sleep 3
    echo "Fuseki started on http://localhost:3030"
else
    echo "Fuseki is already running"
fi

# Start the server
echo "Starting Spring Boot server..."
cd /mnt/c/Users/konst/IdeaProjects/inhn0021/server
mvn spring-boot:run > ~/server.log 2>&1 &
SERVER_PID=$!
echo "Server starting (PID: $SERVER_PID)"
echo "Waiting for server to be ready..."
sleep 15

# Check server health
if curl -s http://localhost:8080/api/health > /dev/null 2>&1; then
    echo "✓ Server is running on http://localhost:8080"
else
    echo "⚠ Server may still be starting. Check ~/server.log"
fi

# Start client server
echo "Starting client web server..."
cd /mnt/c/Users/konst/IdeaProjects/inhn0021/client
python3 -m http.server 3000 > ~/client.log 2>&1 &
CLIENT_PID=$!
echo "Client server started (PID: $CLIENT_PID) on http://localhost:3000"

echo ""
echo "=========================================="
echo "All services started!"
echo "=========================================="
echo "Fuseki:     http://localhost:3030"
echo "Server API: http://localhost:8080/api/health"
echo "Dashboard:  http://localhost:3000"
echo ""
echo "To stop all services:"
echo "  pkill -f fuseki-server"
echo "  pkill -f spring-boot:run"
echo "  pkill -f 'http.server 3000'"
echo ""
echo "Logs:"
echo "  Fuseki:  ~/fuseki.log"
echo "  Server:  ~/server.log"
echo "  Client:  ~/client.log"

