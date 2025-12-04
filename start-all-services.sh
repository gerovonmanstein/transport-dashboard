#!/bin/bash
set +e
cd "$(dirname "$0")"
mkdir -p data/{gtfs,logs,fuseki,realtime,pids}

check_port() {
    local p=$1
    command -v lsof >/dev/null && lsof -i :$p >/dev/null 2>&1 && return 0
    command -v ss >/dev/null && ss -tuln | grep -q ":$p " && return 0
    command -v netstat >/dev/null && netstat -tuln | grep -q ":$p " && return 0
    return 1
}

# Quick cleanup
for p in 3030 8080 3000; do check_port $p && pkill -f "fuseki-server|spring-boot:run|vite" 2>/dev/null || true; done
[ -f data/realtime/.update_pid ] && kill $(cat data/realtime/.update_pid) 2>/dev/null || true
sleep 0.5

# Start Fuseki
if ! check_port 3030; then
    [ ! -d fuseki-setup/apache-jena-fuseki-4.10.0 ] && (mkdir -p fuseki-setup && cd fuseki-setup && curl -L -s https://dlcdn.apache.org/jena/binaries/apache-jena-fuseki-4.10.0.tar.gz | tar -xz)
    cd fuseki-setup/apache-jena-fuseki-4.10.0 && chmod +x fuseki-server 2>/dev/null
    # Use persistent TDB2 storage instead of in-memory
    mkdir -p ../../data/fuseki/databases/transport
    nohup ./fuseki-server --update --loc=../../data/fuseki/databases/transport /transport > ../../data/logs/fuseki.log 2>&1 &
    echo $! > ../../data/pids/fuseki.pid && cd ../..
fi

# Start server (parallel)
# Start server (parallel)
if ! check_port 8080; then
    [ ! -f kg-pipeline/target/kg-pipeline-1.0-SNAPSHOT.jar ] && (cd kg-pipeline && mvn clean install -DskipTests -q > ../data/logs/kg-build.log 2>&1 &)
    (cd server && nohup mvn spring-boot:run -Dspring-boot.run.jvmArguments="-Xmx4g" > ../data/logs/server.log 2>&1 &)
    echo $! > data/pids/server.pid
fi

# Start client (parallel)
if ! check_port 3000; then
    [ ! -d client/node_modules ] && (cd client && npm install --silent > ../data/logs/npm-install.log 2>&1 &)
    cd client
    nohup npm run dev > ../data/logs/client.log 2>&1 &
    CLIENT_PID=$!
    echo $CLIENT_PID > ../data/pids/client.pid
    cd ..
fi

# Quick readiness check (non-blocking)
(sleep 2 && curl -s http://localhost:3030 >/dev/null && curl -s http://localhost:8080/api/health >/dev/null && \
 [ -f data/gtfs/stops.txt ] && [ -f data/gtfs/routes.txt ] && \
 STOP_COUNT=$(curl -s -X POST "http://localhost:3030/transport/sparql" -H "Content-Type: application/sparql-query" \
   -d "PREFIX transport: <http://transport.example.org/ontology#> SELECT (COUNT(?stop) AS ?count) WHERE { ?stop a transport:TransportStop . }" 2>/dev/null | grep -o '[0-9]*' | head -1) && \
 [ "$STOP_COUNT" = "0" ] && curl -s -X POST "http://localhost:8080/api/load-gtfs?directory=$(pwd)/data/gtfs" >/dev/null 2>&1) &

echo "Starting services..."
echo "Client: http://localhost:3000 | API: http://localhost:8080 | Fuseki: http://localhost:3030"
echo "Logs: data/logs/"
