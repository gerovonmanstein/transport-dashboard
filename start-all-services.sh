#!/bin/bash
set +e
cd "$(dirname "$0")"
mkdir -p data/{gtfs,logs,oxigraph,realtime,pids}

# Cleanup
echo "Cleaning up previous processes..."
pkill -f "oxigraph" || true
pkill -f "spring-boot" || true
pkill -f "vite" || true
rm -f data/pids/*.pid

# Network IP (WSL)
export SPARQL_HOST=$(ip route show | grep default | awk '{print $3}')
if [ -z "$SPARQL_HOST" ]; then
    export SPARQL_HOST="localhost"
fi
echo "Windows Host IP: $SPARQL_HOST"

# 1. Start Oxigraph Pipeline (Data Load + DB)
echo "Starting Oxigraph/RML pipeline..."
nohup bash kg-pipeline/convert_and_serve.sh > data/logs/oxigraph_new.log 2>&1 &
echo $! > data/pids/oxigraph.pid

# 2. Start Backend
echo "Starting Spring Boot Server..."
cd server
# Use global maven
nohup mvn spring-boot:run -Dspring-boot.run.jvmArguments="-Xmx2g" > ../data/logs/server.log 2>&1 &
echo $! > ../data/pids/server.pid
cd ..

# 3. Start Frontend
echo "Starting Client..."
cd client
nohup npm run dev -- --host > ../data/logs/client.log 2>&1 &
echo $! > ../data/pids/client.pid
cd ..

echo "---------------------------------------------------"
echo "ALL SERVICES STARTED (Background)"
echo "---------------------------------------------------"
echo "Client:   http://localhost:3000"
echo "API:      http://localhost:8080"
echo "Oxigraph: http://localhost:3030"
echo "---------------------------------------------------"
echo "Logs:"
echo "  - Data Load: tail -f data/logs/oxigraph_new.log"
echo "  - Server:    tail -f data/logs/server.log"
echo "  - Client:    tail -f data/logs/client.log"
echo "---------------------------------------------------"
