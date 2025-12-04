#!/bin/bash
set +e
cd "$(dirname "$0")"
mkdir -p data/{gtfs,logs,fuseki,realtime,pids}

# Install deps if needed
if command -v apt-get >/dev/null 2>&1; then
    MISSING=""
    command -v java >/dev/null || MISSING+="openjdk-17-jdk "
    command -v mvn >/dev/null || MISSING+="maven "
    command -v node >/dev/null || MISSING+="nodejs npm "
    command -v curl >/dev/null || MISSING+="curl "
    command -v unzip >/dev/null || MISSING+="unzip "
    [ -n "$MISSING" ] && sudo apt-get update -qq && sudo apt-get install -y $MISSING 2>/dev/null || true
    # Fix nodejs -> node symlink
    command -v node >/dev/null || (command -v nodejs >/dev/null && sudo ln -sf $(which nodejs) /usr/local/bin/node) || true
fi

# Check deps
for cmd in java mvn node npm curl unzip; do command -v $cmd >/dev/null 2>&1 || { echo "Missing: $cmd (install manually)"; exit 1; }; done

# Build
[ ! -d client/node_modules ] && (cd client && npm install --silent 2>&1 | tail -1)
[ ! -f kg-pipeline/target/kg-pipeline-1.0-SNAPSHOT.jar ] && (cd kg-pipeline && mvn clean install -DskipTests -q 2>&1 | tail -1)
chmod +x *.sh 2>/dev/null || true
echo "Setup complete"

