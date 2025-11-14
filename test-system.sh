#!/bin/bash
# Test script for the complete system

echo "=========================================="
echo "🧪 Testing Transport Knowledge Graph System"
echo "=========================================="
echo ""

# 1. Check services
echo "1. Checking services..."
echo -n "   Dashboard: "
curl -s http://localhost:3000 > /dev/null 2>&1 && echo "✓ Running" || echo "✗ Not running"

echo -n "   API Server: "
curl -s http://localhost:8080/api/health > /dev/null 2>&1 && echo "✓ Running" || echo "✗ Not running"

echo -n "   Fuseki: "
curl -s http://localhost:3030 > /dev/null 2>&1 && echo "✓ Running" || echo "✗ Not running"

echo ""

# 2. Test API health
echo "2. Testing API health..."
curl -s http://localhost:8080/api/health | python3 -m json.tool 2>/dev/null || curl -s http://localhost:8080/api/health
echo ""

# 3. Test data query
echo "3. Testing data query..."
RESULT=$(curl -s "http://localhost:8080/api/data?station=München" 2>&1)
COUNT=$(echo "$RESULT" | python3 -c "import sys, json; data=json.load(sys.stdin); print(len(data))" 2>/dev/null || echo "0")
echo "   Found $COUNT results for 'München'"
if [ "$COUNT" -gt "0" ]; then
    echo "   ✓ Data is available!"
    echo "$RESULT" | python3 -m json.tool 2>/dev/null | head -30
else
    echo "   ⚠ No data yet (GTFS may still be loading)"
fi
echo ""

# 4. Check GTFS loading status
echo "4. Checking GTFS loading status..."
if tail -100 server.log 2>/dev/null | grep -q "Successfully loaded GTFS"; then
    echo "   ✓ GTFS loading completed!"
    tail -100 server.log | grep "Successfully loaded GTFS" | tail -1
elif tail -100 server.log 2>/dev/null | grep -q "Loading GTFS"; then
    echo "   ⏳ GTFS loading in progress..."
    tail -100 server.log | grep -E "Loading|stops|routes" | tail -3
else
    echo "   ⚠ GTFS loading not started or completed"
fi
echo ""

echo "=========================================="
echo "✅ Test Complete"
echo "=========================================="
echo ""
echo "Access Dashboard: http://localhost:3000"
echo "View Logs: tail -f server.log"
echo ""
