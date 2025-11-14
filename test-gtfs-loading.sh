#!/bin/bash
# Test script for GTFS data loading

echo "=========================================="
echo "GTFS Data Loading Test"
echo "=========================================="
echo ""

# Check if server is running
echo "1. Checking if server is running..."
if curl -s http://localhost:8080/api/health > /dev/null 2>&1; then
    echo "   ✓ Server is running"
else
    echo "   ✗ Server is not running. Please start it first:"
    echo "     cd server && mvn spring-boot:run"
    exit 1
fi

echo ""
echo "2. Loading GTFS static data..."
echo "   This may take several minutes due to the large dataset size..."
echo ""

# Get absolute path to gtfs directory
GTFS_DIR=$(cd "$(dirname "$0")/gtfs" && pwd)
echo "   GTFS directory: $GTFS_DIR"

# Trigger GTFS loading
RESPONSE=$(curl -s -X POST "http://localhost:8080/api/load-gtfs?directory=$GTFS_DIR")

echo ""
echo "3. Loading response:"
echo "$RESPONSE" | python3 -m json.tool 2>/dev/null || echo "$RESPONSE"

echo ""
echo "4. Testing data query..."
QUERY_RESPONSE=$(curl -s "http://localhost:8080/api/data?station=München")
echo "   Query results count: $(echo "$QUERY_RESPONSE" | python3 -c 'import sys, json; data=json.load(sys.stdin); print(len(data))' 2>/dev/null || echo "N/A")"

echo ""
echo "=========================================="
echo "Test complete!"
echo "=========================================="

