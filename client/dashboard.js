// Dashboard JavaScript - Fullscreen Map with Autocomplete

const API_BASE_URL = 'http://localhost:8080/api';
let map;
let markers = [];
let vehicleMarkers = [];
let vehiclePositions = new Map(); // Track previous positions for direction calculation
let selectedStation = null;
let autocompleteTimeout = null;
let selectedAutocompleteIndex = -1;
let realtimeUpdateInterval = null;

// Initialize the dashboard when page loads
document.addEventListener('DOMContentLoaded', () => {
    initializeMap();
    setupEventListeners();
    setupAutocomplete();
    checkServerHealth();
    startRealtimeUpdates();
});

/**
 * Initialize the Leaflet map (fullscreen)
 */
function initializeMap() {
    // Default center (Berlin, Germany)
    map = L.map('map').setView([52.5200, 13.4050], 10);
    
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors',
        maxZoom: 19
    }).addTo(map);
}

/**
 * Setup autocomplete for station input
 */
function setupAutocomplete() {
    const stationInput = document.getElementById('station-filter');
    const dropdown = document.getElementById('autocomplete-dropdown');
    
    stationInput.addEventListener('input', (e) => {
        const query = e.target.value.trim();
        
        if (query.length < 2) {
            dropdown.classList.remove('show');
            return;
        }
        
        // Debounce autocomplete requests
        clearTimeout(autocompleteTimeout);
        autocompleteTimeout = setTimeout(() => {
            fetchSuggestions(query);
        }, 300);
    });
    
    stationInput.addEventListener('keydown', (e) => {
        const items = dropdown.querySelectorAll('.autocomplete-item');
        
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            selectedAutocompleteIndex = Math.min(selectedAutocompleteIndex + 1, items.length - 1);
            updateAutocompleteSelection(items);
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            selectedAutocompleteIndex = Math.max(selectedAutocompleteIndex - 1, -1);
            updateAutocompleteSelection(items);
        } else if (e.key === 'Enter' && selectedAutocompleteIndex >= 0) {
            e.preventDefault();
            if (items[selectedAutocompleteIndex]) {
                items[selectedAutocompleteIndex].click();
            }
        } else if (e.key === 'Escape') {
            dropdown.classList.remove('show');
        }
    });
    
    // Close dropdown when clicking outside
    document.addEventListener('click', (e) => {
        if (!stationInput.contains(e.target) && !dropdown.contains(e.target)) {
            dropdown.classList.remove('show');
        }
    });
}

/**
 * Fetch autocomplete suggestions
 */
async function fetchSuggestions(query) {
    try {
        const response = await fetch(`${API_BASE_URL}/autocomplete?q=${encodeURIComponent(query)}`);
        const suggestions = await response.json();
        
        displaySuggestions(suggestions);
    } catch (error) {
        console.error('Error fetching suggestions:', error);
    }
}

/**
 * Display autocomplete suggestions
 */
function displaySuggestions(suggestions) {
    const dropdown = document.getElementById('autocomplete-dropdown');
    dropdown.innerHTML = '';
    
    if (suggestions.length === 0) {
        dropdown.classList.remove('show');
        return;
    }
    
    suggestions.forEach((suggestion, index) => {
        const item = document.createElement('div');
        item.className = 'autocomplete-item';
        item.innerHTML = `
            <div class="autocomplete-item-name">${escapeHtml(suggestion.name || '')}</div>
            ${suggestion.stopId ? `<div class="autocomplete-item-id">ID: ${escapeHtml(suggestion.stopId)}</div>` : ''}
        `;
        
        item.addEventListener('click', () => {
            selectStation(suggestion);
            dropdown.classList.remove('show');
            selectedAutocompleteIndex = -1;
        });
        
        // Also allow selection on mouseenter for better UX
        item.addEventListener('mouseenter', () => {
            selectedAutocompleteIndex = index;
            updateAutocompleteSelection(dropdown.querySelectorAll('.autocomplete-item'));
        });
        
        dropdown.appendChild(item);
    });
    
    dropdown.classList.add('show');
    selectedAutocompleteIndex = -1;
}

/**
 * Update autocomplete selection highlight
 */
function updateAutocompleteSelection(items) {
    items.forEach((item, index) => {
        if (index === selectedAutocompleteIndex) {
            item.classList.add('selected');
            item.scrollIntoView({ block: 'nearest' });
        } else {
            item.classList.remove('selected');
        }
    });
}

/**
 * Select a station from autocomplete
 */
function selectStation(station) {
    selectedStation = station;
    
    // Update header
    document.getElementById('selected-station-name').textContent = station.name || 'Unknown Station';
    document.getElementById('selected-station-info').textContent = 
        station.stopId ? `Stop ID: ${station.stopId}` : 'Station selected';
    
    // Set input value
    document.getElementById('station-filter').value = station.name;
    
        // Center map on station if coordinates available
        if (station.latitude && station.longitude) {
            map.setView([station.latitude, station.longitude], 15);
            
            // Add marker for selected station
            clearMap();
            const stationIcon = L.icon({
                iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-red.png',
                iconSize: [30, 48],
                iconAnchor: [15, 48],
                popupAnchor: [1, -48]
            });
            
            const marker = L.marker([station.latitude, station.longitude], {
                icon: stationIcon
            })
            .addTo(map)
            .bindPopup(`<strong>📍 ${escapeHtml(station.name)}</strong>`);
            
            markers.push(marker);
        }
    
    // Load departures for this station
    loadDepartures(station.name);
}

/**
 * Load departures for selected station (with real-time updates)
 * Now handles multiple stations with the same name (e.g., München HBF variations)
 */
async function loadDepartures(stationName) {
    try {
        updateStatus('loading', 'Loading departures...');
        
        // Get static departures - API now handles fuzzy matching for station name variations
        const response = await fetch(`${API_BASE_URL}/departures?station=${encodeURIComponent(stationName)}`);
        const departures = await response.json();
        
        // Get real-time trip updates
        try {
            const realtimeResponse = await fetch(`${API_BASE_URL}/realtime/data`);
            const realtimeData = await realtimeResponse.json();
            
            // Merge real-time data with static departures
            const enrichedDepartures = enrichDeparturesWithRealtime(departures, realtimeData);
            renderDepartures(enrichedDepartures);
            
            // Show count of unique stations if multiple matches
            const uniqueStations = new Set(enrichedDepartures.map(d => d.stopName || stationName));
            if (uniqueStations.size > 1) {
                updateStatus('ready', `${enrichedDepartures.length} departures from ${uniqueStations.size} stations`);
            } else {
                updateStatus('ready', `${enrichedDepartures.length} departures (with real-time data)`);
            }
        } catch (error) {
            console.warn('Real-time data not available, using static data:', error);
            renderDepartures(departures);
            const uniqueStations = new Set(departures.map(d => d.stopName || stationName));
            if (uniqueStations.size > 1) {
                updateStatus('ready', `${departures.length} departures from ${uniqueStations.size} stations`);
            } else {
                updateStatus('ready', `${departures.length} departures loaded`);
            }
        }
    } catch (error) {
        console.error('Error loading departures:', error);
        updateStatus('error', 'Failed to load departures');
        document.getElementById('departures-list').innerHTML = 
            '<div class="no-data">Error loading departures</div>';
    }
}

/**
 * Enrich static departures with real-time trip updates
 */
function enrichDeparturesWithRealtime(departures, realtimeData) {
    if (!realtimeData || !realtimeData.tripUpdates) {
        return departures;
    }
    
    const tripUpdates = realtimeData.tripUpdates || [];
    const enriched = departures.map(dep => {
        const enriched = {...dep};
        
        // Find matching trip update
        for (const update of tripUpdates) {
            const stopTimeUpdates = update.stopTimeUpdates || [];
            for (const stopUpdate of stopTimeUpdates) {
                if (stopUpdate.stopId === dep.stopId || 
                    (update.routeId && update.routeId === dep.line)) {
                    // Add delay information
                    if (stopUpdate.departureDelay !== undefined) {
                        enriched.delay = stopUpdate.departureDelay;
                        enriched.actualTime = stopUpdate.departureTime 
                            ? formatTimestamp(stopUpdate.departureTime) 
                            : enriched.actualTime;
                    }
                    if (stopUpdate.arrivalDelay !== undefined && !enriched.delay) {
                        enriched.delay = stopUpdate.arrivalDelay;
                    }
                    if (stopUpdate.scheduleRelationship) {
                        enriched.status = stopUpdate.scheduleRelationship;
                    }
                    break;
                }
            }
        }
        
        return enriched;
    });
    
    return enriched;
}

/**
 * Format Unix timestamp to time string
 */
function formatTimestamp(timestamp) {
    if (!timestamp) return 'N/A';
    const date = new Date(timestamp * 1000);
    return date.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
}

/**
 * Render departures in the right panel
 */
function renderDepartures(departures) {
    const list = document.getElementById('departures-list');
    
    if (!departures || departures.length === 0) {
        list.innerHTML = '<div class="no-data">No departures found for this station</div>';
        return;
    }
    
    list.innerHTML = '';
    
    departures.forEach(departure => {
        const item = document.createElement('div');
        item.className = 'departure-item';
        
        const line = departure.line || 'N/A';
        const type = departure.type || 'N/A';
        const direction = departure.direction || 'N/A';
        const platform = departure.platform || 'N/A';
        const plannedTime = departure.plannedTime || 'N/A';
        const actualTime = departure.actualTime || plannedTime;
        const delay = departure.delay || departure.departureDelay || '0';
        const delaySeconds = parseInt(delay);
        const status = departure.status || departure.scheduleRelationship || '';
        
        // Format time
        const timeDisplay = formatTime(actualTime);
        const delayClass = delaySeconds > 0 ? 'delayed' : delaySeconds < 0 ? 'early' : '';
        const delayText = delaySeconds > 0 ? `+${Math.floor(delaySeconds / 60)} min` : 
                         delaySeconds < 0 ? `${Math.floor(delaySeconds / 60)} min` : 'On time';
        
        // Status indicator
        let statusBadge = '';
        if (status === 'CANCELED' || status === 'SKIPPED') {
            statusBadge = '<span style="color: #f44336; font-weight: bold;">CANCELED</span>';
        } else if (status === 'NO_DATA') {
            statusBadge = '<span style="color: #ff9800;">NO DATA</span>';
        }
        
        const transportEmoji = getTransportEmoji(type, line);
        const transportColor = getTransportColor(type, line);
        
        item.innerHTML = `
            <div class="departure-header">
                <div class="departure-line">${transportEmoji} ${escapeHtml(line)}</div>
                <div class="departure-type" style="background: ${getTransportColorHex(transportColor)}">${escapeHtml(type)}</div>
            </div>
            <div class="departure-details">
                <div class="departure-detail-item">
                    <span class="departure-detail-label">To:</span>
                    <span class="departure-detail-value">${escapeHtml(direction)}</span>
                </div>
                <div class="departure-detail-item">
                    <span class="departure-detail-label">Platform:</span>
                    <div class="departure-platform">${escapeHtml(platform)}</div>
                </div>
            </div>
            <div class="departure-time ${delayClass}">
                ${timeDisplay} ${delaySeconds !== 0 ? `<span style="font-size: 0.9em;">(${delayText})</span>` : ''}
                ${statusBadge}
            </div>
        `;
        
        list.appendChild(item);
    });
}

/**
 * Format time string
 */
function formatTime(timeStr) {
    if (!timeStr || timeStr === 'N/A') return 'N/A';
    
    // Handle GTFS time format (HH:MM:SS)
    if (timeStr.includes(':')) {
        const parts = timeStr.split(':');
        if (parts.length >= 2) {
            return `${parts[0]}:${parts[1]}`;
        }
    }
    
    return timeStr;
}

/**
 * Setup event listeners
 */
function setupEventListeners() {
    document.getElementById('apply-filters').addEventListener('click', applyFilters);
    document.getElementById('clear-filters').addEventListener('click', clearFilters);
    
    // Auto-apply filters on Enter key (when not in autocomplete)
    document.getElementById('station-filter').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            const dropdown = document.getElementById('autocomplete-dropdown');
            // If dropdown is showing and has items, select first one
            if (dropdown.classList.contains('show')) {
                const items = dropdown.querySelectorAll('.autocomplete-item');
                if (items.length > 0 && selectedAutocompleteIndex < 0) {
                    // Select first item if none selected
                    items[0].click();
                    e.preventDefault();
                    return;
                }
            }
            // Otherwise apply filters
            if (!dropdown.classList.contains('show')) {
                applyFilters();
            }
        }
    });
}

/**
 * Check server health and update status
 */
async function checkServerHealth() {
    try {
        const response = await fetch(`${API_BASE_URL}/health`);
        if (response.ok) {
            updateStatus('connected', 'Connected to server');
        } else {
            updateStatus('error', 'Server error');
        }
    } catch (error) {
        updateStatus('disconnected', 'Cannot connect to server');
        console.error('Health check failed:', error);
    }
}

/**
 * Apply filters and fetch data from server
 */
async function applyFilters() {
    const stationName = document.getElementById('station-filter').value;
    
    if (!stationName || stationName.trim() === '') {
        showError('Please select a station');
        return;
    }
    
    // If station was selected from autocomplete, use that
    if (selectedStation && selectedStation.name === stationName) {
        selectStation(selectedStation);
        return;
    }
    
    // Otherwise, search for the station
    updateStatus('loading', 'Searching station...');
    
    try {
        const filters = {
            station: stationName,
            transportType: document.getElementById('transport-type-filter').value,
            timeRange: document.getElementById('time-range-filter').value
        };
        
        // Send filters to server
        const filterResponse = await fetch(`${API_BASE_URL}/filters`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(filters)
        });
        
        if (!filterResponse.ok) {
            throw new Error('Failed to send filters');
        }
        
        // Fetch filtered data
        const params = new URLSearchParams();
        if (filters.station) params.append('station', filters.station);
        if (filters.transportType) params.append('transportType', filters.transportType);
        if (filters.timeRange) params.append('timeRange', filters.timeRange);
        
        const dataResponse = await fetch(`${API_BASE_URL}/data?${params.toString()}`);
        
        if (!dataResponse.ok) {
            throw new Error(`Server error: ${dataResponse.status}`);
        }
        
        const data = await dataResponse.json();
        
        // If we got results, select the first one as the main station
        if (data && data.length > 0) {
            const firstResult = data[0];
            if (firstResult.stopName) {
                selectStation({
                    name: firstResult.stopName,
                    stopId: firstResult.stopId || null,
                    latitude: firstResult.latitude || null,
                    longitude: firstResult.longitude || null
                });
                
                // Also render all results on map
                renderMapMarkers(data);
            }
        } else {
            updateStatus('ready', 'No data found');
            showError('No stations found matching your search');
        }
        
        updateLastUpdate();
        
    } catch (error) {
        console.error('Error applying filters:', error);
        updateStatus('error', 'Failed to load data');
        showError(`Failed to load data: ${error.message}`);
    }
}

/**
 * Clear all filters and reset view
 */
function clearFilters() {
    document.getElementById('station-filter').value = '';
    document.getElementById('transport-type-filter').value = '';
    document.getElementById('time-range-filter').value = '1h';
    
    selectedStation = null;
    document.getElementById('selected-station-name').textContent = 'Select a Station';
    document.getElementById('selected-station-info').textContent = 'Start typing a station name to search';
    
    clearMap();
    document.getElementById('departures-list').innerHTML = 
        '<div class="no-data">Select a station to see departures</div>';
    updateStatus('ready', 'Filters cleared');
}

/**
 * Render markers on the map
 */
function renderMapMarkers(data) {
    data.forEach(item => {
        if (item.latitude && item.longitude) {
            const marker = L.marker([item.latitude, item.longitude])
                .addTo(map)
                .bindPopup(`
                    <strong>${escapeHtml(item.stopName || 'Stop')}</strong><br>
                    ${item.line ? `Line: ${escapeHtml(item.line)}<br>` : ''}
                    ${item.type ? `Type: ${escapeHtml(item.type)}<br>` : ''}
                `);
            
            markers.push(marker);
        }
    });
    
    // Fit map to show all markers
    if (markers.length > 0) {
        const group = new L.featureGroup(markers);
        map.fitBounds(group.getBounds().pad(0.1));
    }
}

/**
 * Clear all map markers
 */
function clearMap() {
    markers.forEach(marker => map.removeLayer(marker));
    markers = [];
}

/**
 * Update status indicator
 */
function updateStatus(status, text) {
    const indicator = document.getElementById('status-indicator');
    const statusDot = indicator.querySelector('.status-dot');
    const statusText = document.getElementById('status-text');
    
    statusDot.className = 'status-dot ' + status;
    statusText.textContent = text;
}

/**
 * Update last update timestamp
 */
function updateLastUpdate() {
    const now = new Date();
    document.getElementById('last-update').textContent = 
        `Last update: ${now.toLocaleTimeString()}`;
}

/**
 * Show error message
 */
function showError(message) {
    // Simple error display - can be enhanced with a toast notification
    alert(message);
}

/**
 * Start real-time updates (vehicles on map)
 */
function startRealtimeUpdates() {
    // Update real-time vehicles every 10 seconds
    loadRealtimeVehicles();
    realtimeUpdateInterval = setInterval(() => {
        loadRealtimeVehicles();
    }, 10000); // 10 seconds
}

/**
 * Get icon for transport type
 */
function getTransportIcon(type, routeId) {
    const iconColor = getTransportColor(type, routeId);
    return L.icon({
        iconUrl: `https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-${iconColor}.png`,
        iconSize: [25, 41],
        iconAnchor: [12, 41],
        popupAnchor: [1, -34]
    });
}

/**
 * Get color based on transport type
 */
function getTransportColor(type, routeId) {
    if (!type) type = '';
    const typeLower = type.toLowerCase();
    const routeLower = routeId ? routeId.toLowerCase() : '';
    
    // High-speed trains (ICE, TGV, etc.)
    if (typeLower.includes('high-speed') || typeLower.includes('ice') || 
        routeLower.includes('ice') || routeLower.includes('tgv')) {
        return 'red';
    }
    
    // Regional trains (RE, RB, etc.)
    if (typeLower.includes('regional') || typeLower.includes('regional train') ||
        routeLower.startsWith('re') || routeLower.startsWith('rb')) {
        return 'orange';
    }
    
    // Local trains (S-Bahn)
    if (typeLower.includes('subway') || typeLower.includes('s-bahn') ||
        routeLower.startsWith('s')) {
        return 'green';
    }
    
    // Buses
    if (typeLower.includes('bus') || routeLower.startsWith('bus')) {
        return 'blue';
    }
    
    // Trams
    if (typeLower.includes('tram')) {
        return 'violet';
    }
    
    // Default
    return 'blue';
}

/**
 * Load and display real-time vehicles on map with direction and movement
 */
async function loadRealtimeVehicles() {
    try {
        const response = await fetch(`${API_BASE_URL}/realtime/vehicles`);
        const vehicles = await response.json();
        
        // Filter only trains that are driving (not stopped)
        const movingTrains = vehicles.filter(vehicle => {
            // Only show vehicles that are in transit or moving
            const status = vehicle.currentStatus || '';
            const isStopped = status === 'STOPPED_AT' || status === 'INCOMING_AT';
            return !isStopped && vehicle.latitude && vehicle.longitude;
        });
        
        // Update vehicle positions map and calculate directions
        const currentVehicleIds = new Set();
        
        movingTrains.forEach(vehicle => {
            const vehicleId = vehicle.vehicleId || vehicle.id || `${vehicle.latitude}_${vehicle.longitude}`;
            currentVehicleIds.add(vehicleId);
            
            const currentPos = {
                lat: vehicle.latitude,
                lng: vehicle.longitude,
                timestamp: Date.now()
            };
            
            // Calculate direction from bearing or previous position
            let direction = null;
            if (vehicle.bearing !== null && vehicle.bearing !== undefined) {
                direction = parseFloat(vehicle.bearing);
            } else if (vehiclePositions.has(vehicleId)) {
                const prevPos = vehiclePositions.get(vehicleId);
                const timeDiff = (currentPos.timestamp - prevPos.timestamp) / 1000; // seconds
                
                // Only calculate direction if position changed significantly and recently
                if (timeDiff < 60 && (Math.abs(currentPos.lat - prevPos.lat) > 0.0001 || 
                    Math.abs(currentPos.lng - prevPos.lng) > 0.0001)) {
                    direction = calculateBearing(prevPos.lat, prevPos.lng, currentPos.lat, currentPos.lng);
                } else if (prevPos.direction !== null && prevPos.direction !== undefined) {
                    direction = prevPos.direction; // Keep previous direction if no movement
                }
            }
            
            // Store position with direction
            vehiclePositions.set(vehicleId, {
                ...currentPos,
                direction: direction,
                vehicle: vehicle
            });
        });
        
        // Remove vehicles that are no longer in the feed
        const vehiclesToRemove = [];
        for (const [vehicleId] of vehiclePositions) {
            if (!currentVehicleIds.has(vehicleId)) {
                vehiclePositions.delete(vehicleId);
                // Find and remove markers for vehicles no longer in feed
                const markerToRemove = vehicleMarkers.find(m => m._vehicleId === vehicleId);
                if (markerToRemove) {
                    vehiclesToRemove.push(markerToRemove);
                }
            }
        }
        
        // Remove markers for vehicles no longer in feed
        vehiclesToRemove.forEach(marker => {
            if (marker._animationFrame) {
                cancelAnimationFrame(marker._animationFrame);
            }
            map.removeLayer(marker);
            const index = vehicleMarkers.indexOf(marker);
            if (index !== -1) {
                vehicleMarkers.splice(index, 1);
            }
        });
        
        // Add train dots with direction and smooth movement
        vehiclePositions.forEach((positionData, vehicleId) => {
            const vehicle = positionData.vehicle;
            const direction = positionData.direction;
            
            // Check if marker already exists for this vehicle
            const existingMarker = vehicleMarkers.find(m => m._vehicleId === vehicleId);
            
            if (existingMarker) {
                // Update vehicle data in marker
                existingMarker._vehicle = vehicle;
                
                // Update existing marker with smooth animation
                const oldLat = existingMarker.getLatLng().lat;
                const oldLng = existingMarker.getLatLng().lng;
                const newLat = vehicle.latitude;
                const newLng = vehicle.longitude;
                
                // Only animate if position changed significantly
                const distance = map.distance([oldLat, oldLng], [newLat, newLng]);
                if (distance > 10) { // More than 10 meters
                    animateTrainMovement(existingMarker, [oldLat, oldLng], [newLat, newLng], direction);
                } else {
                    // Small movement - just update position
                    existingMarker.setLatLng([newLat, newLng]);
                }
                
                // Update direction if changed
                if (direction !== null && existingMarker._direction !== direction) {
                    updateTrainDirection(existingMarker, direction);
                    existingMarker._direction = direction;
                }
                
                // Update popup content
                const transportType = vehicle.type || 'Train';
                const emoji = getTransportEmoji(vehicle.type, vehicle.routeId);
                const popupContent = `
                    <strong>${emoji} Live ${transportType}</strong><br>
                    ${vehicle.vehicleLabel ? `Vehicle: ${escapeHtml(vehicle.vehicleLabel)}<br>` : ''}
                    ${vehicle.routeId ? `Route: ${escapeHtml(vehicle.routeId)}<br>` : ''}
                    ${vehicle.tripId ? `Trip: ${escapeHtml(vehicle.tripId)}<br>` : ''}
                    ${vehicle.currentStatus ? `Status: ${escapeHtml(vehicle.currentStatus)}<br>` : ''}
                    ${vehicle.speed ? `Speed: ${vehicle.speed} km/h<br>` : ''}
                    ${direction !== null ? `Direction: ${Math.round(direction)}°` : 'Direction: Unknown'}
                `;
                existingMarker.setPopupContent(popupContent);
            } else {
                // Create new train dot
                const trainDot = createTrainDot(vehicle, direction, map.getZoom());
                
                // Add to map
                trainDot.addTo(map);
                
                // Create popup content
                const transportType = vehicle.type || 'Train';
                const emoji = getTransportEmoji(vehicle.type, vehicle.routeId);
                
                const popupContent = `
                    <strong>${emoji} Live ${transportType}</strong><br>
                    ${vehicle.vehicleLabel ? `Vehicle: ${escapeHtml(vehicle.vehicleLabel)}<br>` : ''}
                    ${vehicle.routeId ? `Route: ${escapeHtml(vehicle.routeId)}<br>` : ''}
                    ${vehicle.tripId ? `Trip: ${escapeHtml(vehicle.tripId)}<br>` : ''}
                    ${vehicle.currentStatus ? `Status: ${escapeHtml(vehicle.currentStatus)}<br>` : ''}
                    ${vehicle.speed ? `Speed: ${vehicle.speed} km/h<br>` : ''}
                    ${direction !== null ? `Direction: ${Math.round(direction)}°` : 'Direction: Unknown'}
                `;
                
                trainDot.bindPopup(popupContent);
                
                // Store reference
                trainDot._vehicleId = vehicleId;
                vehicleMarkers.push(trainDot);
            }
        });
        
        // Update zoom handler to resize dots
        if (!map._trainZoomHandler) {
            map.on('zoomend', () => {
                updateTrainDotSizes();
            });
            map._trainZoomHandler = true;
        }
        
        if (movingTrains.length > 0) {
            console.log(`✓ Displayed ${movingTrains.length} moving trains on map with direction indicators`);
        } else {
            console.log('ℹ No moving trains found in real-time feed (this is normal if feed is empty or all trains are stopped)');
        }
    } catch (error) {
        console.warn('Error loading real-time vehicles:', error);
    }
}

/**
 * Calculate bearing between two points
 */
function calculateBearing(lat1, lng1, lat2, lng2) {
    const dLng = (lng2 - lng1) * Math.PI / 180;
    const lat1Rad = lat1 * Math.PI / 180;
    const lat2Rad = lat2 * Math.PI / 180;
    
    const y = Math.sin(dLng) * Math.cos(lat2Rad);
    const x = Math.cos(lat1Rad) * Math.sin(lat2Rad) - 
              Math.sin(lat1Rad) * Math.cos(lat2Rad) * Math.cos(dLng);
    
    let bearing = Math.atan2(y, x) * 180 / Math.PI;
    bearing = (bearing + 360) % 360; // Normalize to 0-360
    return bearing;
}

/**
 * Create a scalable train dot with direction indicator
 */
function createTrainDot(vehicle, direction, zoom) {
    // Calculate dot size based on zoom level (proportional scaling)
    const baseSize = 8;
    const zoomFactor = Math.pow(1.2, zoom - 10); // Exponential scaling
    const dotSize = Math.max(6, Math.min(30, baseSize * zoomFactor));
    
    // Create custom icon with direction arrow
    const iconHtml = createTrainDotIcon(dotSize, direction, vehicle);
    
    const trainIcon = L.divIcon({
        html: iconHtml,
        className: 'train-dot-container',
        iconSize: [dotSize * 2, dotSize * 2],
        iconAnchor: [dotSize, dotSize]
    });
    
    const marker = L.marker([vehicle.latitude, vehicle.longitude], {
        icon: trainIcon,
        zIndexOffset: 1000 // Ensure trains appear above other markers
    });
    
    // Store zoom level for updates
    marker._currentZoom = zoom;
    marker._direction = direction;
    marker._vehicle = vehicle;
    
    return marker;
}

/**
 * Create HTML for train dot with direction arrow
 */
function createTrainDotIcon(size, direction, vehicle) {
    const color = getTrainColor(vehicle);
    const rotation = direction !== null ? direction : 0;
    
    // Create arrow pointing in direction of travel
    const arrowSize = size * 0.6;
    const dotRadius = size;
    
    return `
        <div class="train-dot-wrapper" style="position: relative; width: ${size * 2}px; height: ${size * 2}px;">
            <div class="train-dot" style="
                width: ${dotRadius * 2}px;
                height: ${dotRadius * 2}px;
                border-radius: 50%;
                background: ${color};
                border: 2px solid white;
                box-shadow: 0 2px 8px rgba(0,0,0,0.3), 0 0 0 2px ${color}40;
                position: absolute;
                left: 50%;
                top: 50%;
                transform: translate(-50%, -50%);
                transition: all 0.3s ease;
            "></div>
            ${direction !== null ? `
            <div class="train-direction-arrow" style="
                position: absolute;
                left: 50%;
                top: 50%;
                width: 0;
                height: 0;
                border-left: ${arrowSize * 0.3}px solid transparent;
                border-right: ${arrowSize * 0.3}px solid transparent;
                border-bottom: ${arrowSize}px solid ${color};
                transform: translate(-50%, -50%) rotate(${rotation}deg);
                transform-origin: center bottom;
                transition: transform 0.5s ease;
            "></div>
            ` : ''}
        </div>
    `;
}

/**
 * Get color for train based on type
 */
function getTrainColor(vehicle) {
    const type = vehicle.type || '';
    const routeId = vehicle.routeId || '';
    const typeLower = type.toLowerCase();
    const routeLower = routeId.toLowerCase();
    
    if (typeLower.includes('high-speed') || routeLower.includes('ice')) return '#e74c3c';
    if (typeLower.includes('regional') || routeLower.startsWith('re') || routeLower.startsWith('rb')) return '#f39c12';
    if (typeLower.includes('subway') || routeLower.startsWith('s')) return '#27ae60';
    return '#3498db'; // Default blue
}

/**
 * Animate train movement smoothly along track
 */
function animateTrainMovement(marker, fromLatLng, toLatLng, direction) {
    const duration = 9000; // 9 seconds (slightly less than 10s update interval for smoothness)
    const startTime = Date.now();
    
    // Cancel any existing animation
    if (marker._animationFrame) {
        cancelAnimationFrame(marker._animationFrame);
    }
    
    const animate = () => {
        const elapsed = Date.now() - startTime;
        const progress = Math.min(elapsed / duration, 1);
        
        // Use easing function for smooth movement (ease-in-out)
        const eased = progress < 0.5 
            ? 2 * progress * progress 
            : 1 - Math.pow(-2 * progress + 2, 2) / 2;
        
        // Interpolate position
        const lat = fromLatLng[0] + (toLatLng[0] - fromLatLng[0]) * eased;
        const lng = fromLatLng[1] + (toLatLng[1] - fromLatLng[1]) * eased;
        
        marker.setLatLng([lat, lng]);
        
        if (progress < 1) {
            marker._animationFrame = requestAnimationFrame(animate);
        } else {
            marker._animationFrame = null;
        }
    };
    
    marker._animationFrame = requestAnimationFrame(animate);
}

/**
 * Update train direction smoothly
 */
function updateTrainDirection(marker, newDirection) {
    if (marker._direction === newDirection) return;
    
    marker._direction = newDirection;
    
    // Update the arrow rotation
    const iconElement = marker.getElement();
    if (iconElement) {
        const arrow = iconElement.querySelector('.train-direction-arrow');
        if (arrow) {
            arrow.style.transform = `translate(-50%, -50%) rotate(${newDirection}deg)`;
        }
    }
}

/**
 * Update train dot sizes when zoom changes
 */
function updateTrainDotSizes() {
    const currentZoom = map.getZoom();
    
    vehicleMarkers.forEach(marker => {
        if (marker._currentZoom !== currentZoom) {
            const vehicle = marker._vehicle;
            const direction = marker._direction;
            const currentLatLng = marker.getLatLng();
            const vehicleId = marker._vehicleId;
            
            // Cancel any ongoing animation
            if (marker._animationFrame) {
                cancelAnimationFrame(marker._animationFrame);
            }
            
            // Remove old marker
            map.removeLayer(marker);
            
            // Create new marker with updated size
            const newMarker = createTrainDot(vehicle, direction, currentZoom);
            newMarker.setLatLng(currentLatLng);
            newMarker.addTo(map);
            
            // Restore popup if it was open
            if (marker.isPopupOpen()) {
                const popupContent = marker.getPopup().getContent();
                newMarker.bindPopup(popupContent).openPopup();
            } else {
                newMarker.bindPopup(marker.getPopup().getContent());
            }
            
            // Preserve vehicle ID
            newMarker._vehicleId = vehicleId;
            
            // Update reference
            const index = vehicleMarkers.indexOf(marker);
            if (index !== -1) {
                vehicleMarkers[index] = newMarker;
            }
        }
    });
}

/**
 * Get emoji for transport type
 */
function getTransportEmoji(type, routeId) {
    if (!type) type = '';
    const typeLower = type.toLowerCase();
    const routeLower = routeId ? routeId.toLowerCase() : '';
    
    if (typeLower.includes('high-speed') || routeLower.includes('ice')) return '🚄';
    if (typeLower.includes('regional') || routeLower.startsWith('re') || routeLower.startsWith('rb')) return '🚆';
    if (typeLower.includes('subway') || routeLower.startsWith('s')) return '🚇';
    if (typeLower.includes('bus')) return '🚌';
    if (typeLower.includes('tram')) return '🚋';
    return '🚌';
}

/**
 * Get hex color for transport type
 */
function getTransportColorHex(color) {
    const colors = {
        'red': '#f44336',
        'orange': '#ff9800',
        'green': '#4caf50',
        'blue': '#2196f3',
        'violet': '#9c27b0'
    };
    return colors[color] || colors['blue'];
}

/**
 * Escape HTML to prevent XSS
 */
function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}
