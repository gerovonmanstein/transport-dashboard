#!/bin/bash
# Complete test and run script for GTFS Transport Dashboard

PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$PROJECT_DIR"

echo "=========================================="
echo "🚀 GTFS Transport Dashboard - Full Test"
echo "=========================================="
echo ""

# Check if services are running
echo "1. Checking services..."
FUSEKI_RUNNING=$(curl -s http://localhost:3030 > /dev/null 2>&1 && echo "yes" || echo "no")
SERVER_RUNNING=$(curl -s http://localhost:8080/api/health > /dev/null 2>&1 && echo "yes" || echo "no")
CLIENT_RUNNING=$(curl -s http://localhost:3000 > /dev/null 2>&1 && echo "yes" || echo "no")

echo "   Fuseki:  $FUSEKI_RUNNING"
echo "   Server:  $SERVER_RUNNING"
echo "   Client:  $CLIENT_RUNNING"
echo ""

if [ "$FUSEKI_RUNNING" = "no" ]; then
    echo "⚠️  Fuseki is not running. Starting..."
    # Try to start Fuseki if available
    if [ -d "fuseki-setup/apache-jena-fuseki-4.10.0" ]; then
        cd fuseki-setup/apache-jena-fuseki-4.10.0
        ./fuseki-server --update --mem /transport > ../../fuseki.log 2>&1 &
        sleep 3
        cd "$PROJECT_DIR"
    else
        echo "   Please start Fuseki manually or install it first"
    fi
fi

if [ "$SERVER_RUNNING" = "no" ]; then
    echo "⚠️  Server is not running. Starting..."
    cd server
    mvn spring-boot:run > ../server.log 2>&1 &
    sleep 15
    cd "$PROJECT_DIR"
fi

if [ "$CLIENT_RUNNING" = "no" ]; then
    echo "⚠️  Client is not running. Starting..."
    cd client
    python3 -m http.server 3000 > ../client.log 2>&1 &
    sleep 2
    cd "$PROJECT_DIR"
fi

echo ""
echo "2. Testing API health..."
HEALTH=$(curl -s http://localhost:8080/api/health)
echo "   $HEALTH"
echo ""

echo "3. Loading GTFS data..."
echo "   This will take 6-12 minutes..."
echo "   Directory: $PROJECT_DIR/gtfs"
echo ""

GTFS_DIR="$PROJECT_DIR/gtfs"
LOAD_RESPONSE=$(curl -s -X POST "http://localhost:8080/api/load-gtfs?directory=$GTFS_DIR")

echo "$LOAD_RESPONSE" | python3 -m json.tool 2>/dev/null || echo "$LOAD_RESPONSE"
echo ""

echo "4. Waiting for loading to complete..."
echo "   (This may take several minutes - checking progress every 30 seconds)"
echo ""

# Monitor loading progress
for i in {1..20}; do
    sleep 30
    PROGRESS=$(tail -5 server.log 2>/dev/null | grep -E "(Loaded|stops|routes|trips)" | tail -1)
    if [ ! -z "$PROGRESS" ]; then
        echo "   Progress: $PROGRESS"
    fi
    
    # Check if loading is complete by testing a query
    TEST_QUERY=$(curl -s "http://localhost:8080/api/data?station=München" 2>/dev/null)
    RESULT_COUNT=$(echo "$TEST_QUERY" | python3 -c "import sys, json; data=json.load(sys.stdin); print(len(data))" 2>/dev/null || echo "0")
    
    if [ "$RESULT_COUNT" != "0" ] && [ "$RESULT_COUNT" != "" ]; then
        echo ""
        echo "   ✓ Loading appears complete! Found $RESULT_COUNT results for München"
        break
    fi
    
    echo "   Still loading... ($i/20 checks)"
done

echo ""
echo "5. Testing queries..."
echo ""

# Test query for München
echo "   Query: München"
MUNICH_RESULTS=$(curl -s "http://localhost:8080/api/data?station=München")
MUNICH_COUNT=$(echo "$MUNICH_RESULTS" | python3 -c "import sys, json; data=json.load(sys.stdin); print(len(data))" 2>/dev/null || echo "0")
echo "   Found: $MUNICH_COUNT results"

# Test query for Berlin
echo "   Query: Berlin"
BERLIN_RESULTS=$(curl -s "http://localhost:8080/api/data?station=Berlin")
BERLIN_COUNT=$(echo "$BERLIN_RESULTS" | python3 -c "import sys, json; data=json.load(sys.stdin); print(len(data))" 2>/dev/null || echo "0")
echo "   Found: $BERLIN_COUNT results"

echo ""
echo "=========================================="
echo "✅ Setup Complete!"
echo "=========================================="
echo ""
echo "📊 Access Points:"
echo "   Dashboard:  http://localhost:3000"
echo "   API Health: http://localhost:8080/api/health"
echo "   Fuseki:     http://localhost:3030"
echo ""
echo "🧪 Test Queries:"
echo "   curl 'http://localhost:8080/api/data?station=München'"
echo "   curl 'http://localhost:8080/api/data?station=Berlin'"
echo ""
echo "📝 Logs:"
echo "   Server: tail -f $PROJECT_DIR/server.log"
echo "   Client: tail -f $PROJECT_DIR/client.log"
echo "   Fuseki: tail -f $PROJECT_DIR/fuseki.log"
echo ""
echo "🎉 Ready to use! Open http://localhost:3000 in your browser"
echo ""

