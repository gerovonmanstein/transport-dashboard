#!/bin/bash
# Comprehensive test script for Transport Knowledge Graph Dashboard

echo "=========================================="
echo "Testing Transport Knowledge Graph Dashboard"
echo "=========================================="
echo ""

API_BASE="http://localhost:8080/api"
FRONTEND="http://localhost:3000"

# Colors
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m'

# Test counter
TESTS_PASSED=0
TESTS_FAILED=0

test_endpoint() {
    local name=$1
    local url=$2
    local expected=$3
    
    echo -n "Testing $name... "
    response=$(curl -s -w "\n%{http_code}" "$url" 2>/dev/null)
    http_code=$(echo "$response" | tail -1)
    body=$(echo "$response" | head -n -1)
    
    if [ "$http_code" = "$expected" ]; then
        echo -e "${GREEN}✓${NC} (HTTP $http_code)"
        ((TESTS_PASSED++))
        return 0
    else
        echo -e "${RED}✗${NC} (Expected $expected, got $http_code)"
        ((TESTS_FAILED++))
        return 1
    fi
}

test_json_response() {
    local name=$1
    local url=$2
    
    echo -n "Testing $name... "
    response=$(curl -s "$url" 2>/dev/null)
    if echo "$response" | python3 -m json.tool > /dev/null 2>&1; then
        count=$(echo "$response" | python3 -c "import sys, json; d=json.load(sys.stdin); print(len(d) if isinstance(d, list) else 1)" 2>/dev/null)
        echo -e "${GREEN}✓${NC} (Valid JSON, $count items)"
        ((TESTS_PASSED++))
        return 0
    else
        echo -e "${RED}✗${NC} (Invalid JSON)"
        ((TESTS_FAILED++))
        return 1
    fi
}

echo "1. Testing Core Endpoints"
echo "-------------------------"
test_endpoint "Health Check" "$API_BASE/health" "200"
test_endpoint "Status" "$API_BASE/status" "200"
test_endpoint "GTFS Stats" "$API_BASE/gtfs-stats" "200"

echo ""
echo "2. Testing Autocomplete"
echo "----------------------"
# Properly URL-encode the query parameters
MUNCHEN_ENCODED=$(python3 -c "from urllib.parse import quote; print(quote('München'))" 2>/dev/null || echo "M%C3%BCnchen")
test_json_response "Autocomplete: München" "$API_BASE/autocomplete?q=$MUNCHEN_ENCODED&limit=5"
test_json_response "Autocomplete: Berlin" "$API_BASE/autocomplete?q=Berlin&limit=5"
test_json_response "Autocomplete: Frankfurt" "$API_BASE/autocomplete?q=Frankfurt&limit=5"

echo ""
echo "3. Testing Departures"
echo "-------------------"
# Get a real station name first
STATION=$(curl -s "$API_BASE/autocomplete?q=München%20Hbf&limit=1" 2>/dev/null | python3 -c "import sys, json; d=json.load(sys.stdin); print(d[0]['name'] if d and len(d) > 0 else '')" 2>/dev/null)
if [ ! -z "$STATION" ]; then
    ENCODED=$(echo "$STATION" | python3 -c "import sys; from urllib.parse import quote; print(quote(sys.stdin.read().strip()))" 2>/dev/null)
    test_json_response "Departures: $STATION" "$API_BASE/departures?station=$ENCODED"
else
    echo -e "${YELLOW}⚠${NC} No station found for testing"
fi

echo ""
echo "4. Testing Frontend"
echo "------------------"
if curl -s "$FRONTEND" > /dev/null 2>&1; then
    echo -e "${GREEN}✓${NC} Frontend accessible"
    ((TESTS_PASSED++))
else
    echo -e "${RED}✗${NC} Frontend not accessible"
    ((TESTS_FAILED++))
fi

echo ""
echo "5. Testing Service Status"
echo "------------------------"
STATUS=$(curl -s "$API_BASE/status" 2>/dev/null)
if echo "$STATUS" | python3 -c "import sys, json; d=json.load(sys.stdin); exit(0 if d.get('allServicesReady') else 1)" 2>/dev/null; then
    echo -e "${GREEN}✓${NC} All services ready"
    ((TESTS_PASSED++))
else
    echo -e "${YELLOW}⚠${NC} Services not all ready"
    echo "$STATUS" | python3 -m json.tool 2>/dev/null | head -20
fi

echo ""
echo "=========================================="
echo "Test Results: ${GREEN}$TESTS_PASSED passed${NC}, ${RED}$TESTS_FAILED failed${NC}"
echo "=========================================="

