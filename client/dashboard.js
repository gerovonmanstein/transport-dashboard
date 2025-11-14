// Dashboard JavaScript - Fullscreen Map with Autocomplete

const API_BASE_URL = 'http://localhost:8080/api';
let map;
let markers = [];
let vehicleMarkers = [];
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
 */
async function loadDepartures(stationName) {
    try {
        updateStatus('loading', 'Loading departures...');
        
        // Get static departures
        const response = await fetch(`${API_BASE_URL}/departures?station=${encodeURIComponent(stationName)}`);
        const departures = await response.json();
        
        // Get real-time trip updates
        try {
            const realtimeResponse = await fetch(`${API_BASE_URL}/realtime/data`);
            const realtimeData = await realtimeResponse.json();
            
            // Merge real-time data with static departures
            const enrichedDepartures = enrichDeparturesWithRealtime(departures, realtimeData);
            renderDepartures(enrichedDepartures);
            updateStatus('ready', `${enrichedDepartures.length} departures (with real-time data)`);
        } catch (error) {
            console.warn('Real-time data not available, using static data:', error);
            renderDepartures(departures);
            updateStatus('ready', `${departures.length} departures loaded`);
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
        if (e.key === 'Enter' && !document.getElementById('autocomplete-dropdown').classList.contains('show')) {
            applyFilters();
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
 * Load and display real-time vehicles on map
 */
async function loadRealtimeVehicles() {
    try {
        const response = await fetch(`${API_BASE_URL}/realtime/vehicles`);
        const vehicles = await response.json();
        
        // Clear existing vehicle markers
        vehicleMarkers.forEach(marker => map.removeLayer(marker));
        vehicleMarkers = [];
        
        // Add vehicle markers
        vehicles.forEach(vehicle => {
            if (vehicle.latitude && vehicle.longitude) {
                const icon = getTransportIcon(vehicle.type, vehicle.routeId);
                
                const transportType = vehicle.type || 'Vehicle';
                const emoji = getTransportEmoji(vehicle.type, vehicle.routeId);
                
                const popupContent = `
                    <strong>${emoji} Live ${transportType}</strong><br>
                    ${vehicle.vehicleLabel ? `Vehicle: ${escapeHtml(vehicle.vehicleLabel)}<br>` : ''}
                    ${vehicle.routeId ? `Route: ${escapeHtml(vehicle.routeId)}<br>` : ''}
                    ${vehicle.tripId ? `Trip: ${escapeHtml(vehicle.tripId)}<br>` : ''}
                    ${vehicle.currentStatus ? `Status: ${escapeHtml(vehicle.currentStatus)}<br>` : ''}
                    ${vehicle.speed ? `Speed: ${vehicle.speed} km/h` : ''}
                `;
                
                const marker = L.marker([vehicle.latitude, vehicle.longitude], { icon })
                    .addTo(map)
                    .bindPopup(popupContent);
                
                vehicleMarkers.push(marker);
            }
        });
        
        if (vehicles.length > 0) {
            console.log(`Displayed ${vehicles.length} real-time vehicles on map`);
        }
    } catch (error) {
        console.warn('Error loading real-time vehicles:', error);
    }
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
