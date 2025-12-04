#!/bin/bash
cd "$(dirname "$0")"
[ -d data/pids ] && kill $(cat data/pids/*.pid 2>/dev/null) 2>/dev/null || true
pkill -f "fuseki-server|spring-boot:run|vite" 2>/dev/null || true
rm -f data/pids/*.pid 2>/dev/null
echo "Stopped"

