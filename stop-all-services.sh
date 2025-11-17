#!/bin/bash
# Stop all services for the Transport Knowledge Graph Dashboard
# Comprehensive script: stops all services and background processes

PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$PROJECT_DIR"

PID_DIR="$PROJECT_DIR/data/pids"
LOGS_DIR="$PROJECT_DIR/data/logs"
REALTIME_DIR="$PROJECT_DIR/data/realtime"

echo "=========================================="
echo "Stopping Transport Knowledge Graph Services"
echo "=========================================="
echo ""

# Function to stop process by PID file
stop_by_pid_file() {
    local name=$1
    local pid_file=$2
    if [ -f "$pid_file" ]; then
        local pid=$(cat "$pid_file" 2>/dev/null)
        if [ ! -z "$pid" ] && kill -0 "$pid" 2>/dev/null; then
            kill "$pid" 2>/dev/null && echo "   ✓ $name stopped (PID: $pid)" || echo "   ⚠ $name was not running"
        fi
        rm -f "$pid_file" 2>/dev/null
    fi
}

# Stop Fuseki
echo "1. Stopping Fuseki..."
stop_by_pid_file "Fuseki" "$PROJECT_DIR/data/fuseki/.pid"
stop_by_pid_file "Fuseki" "$PID_DIR/fuseki.pid"
pkill -f "fuseki-server" 2>/dev/null && echo "   ✓ Fuseki processes stopped" || echo "   ⚠ No Fuseki processes found"

# Stop Spring Boot Server
echo ""
echo "2. Stopping Spring Boot Server..."
stop_by_pid_file "Server" "$LOGS_DIR/.server_pid"
stop_by_pid_file "Server" "$PID_DIR/server.pid"
pkill -f "spring-boot:run" 2>/dev/null && echo "   ✓ Server processes stopped" || echo "   ⚠ No server processes found"
pkill -f "com.transport.server.Application" 2>/dev/null || true

# Stop Client Web Server (Vite/React)
echo ""
echo "3. Stopping Client Web Server..."
stop_by_pid_file "Client" "$PID_DIR/client.pid"
pkill -f "http.server 3000" 2>/dev/null || true
pkill -f "vite" 2>/dev/null && echo "   ✓ Client server stopped" || echo "   ⚠ Client server was not running"

# Stop Real-time Feed Updater
echo ""
echo "4. Stopping Real-time Feed Updater..."
stop_by_pid_file "Real-time updater" "$REALTIME_DIR/.update_pid"
stop_by_pid_file "Real-time updater" "$PID_DIR/realtime-update.pid"
pkill -f "realtime.*update" 2>/dev/null || true

# Stop GTFS Update Task
echo ""
echo "5. Stopping GTFS Update Task..."
stop_by_pid_file "GTFS updater" "$PID_DIR/gtfs-update.pid"
pkill -f "download-gtfs-feeds" 2>/dev/null || true

# Stop GTFS Load Task
echo ""
echo "6. Stopping GTFS Load Task..."
stop_by_pid_file "GTFS loader" "$PID_DIR/gtfs-load.pid"

# Clean up all PID files
echo ""
echo "7. Cleaning up PID files..."
rm -f "$PID_DIR"/*.pid 2>/dev/null
rm -f "$REALTIME_DIR/.update_pid" 2>/dev/null
rm -f "$LOGS_DIR/.server_pid" 2>/dev/null
rm -f "$PROJECT_DIR/data/fuseki/.pid" 2>/dev/null
echo "   ✓ Cleanup complete"

echo ""
echo "=========================================="
echo "✅ All services stopped"
echo "=========================================="
echo ""
