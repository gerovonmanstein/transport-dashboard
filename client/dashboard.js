// Dashboard JavaScript
// Interfaces with the Java server/controller to send filter information
// and render received filtered data (e.g., mapping live train locations)

const API_BASE_URL = 'http://localhost:8080/api';
let map;
let markers = [];

// Initialize the dashboard when page loads
document.addEventListener('DOMContentLoaded', () => {
    initializeMap();
    setupEventListeners();
    checkServerHealth();
});

/**
 * Initialize the Leaflet map
 */
function initializeMap() {
    // Default center (can be adjusted based on your region)
    map = L.map('map').setView([52.5200, 13.4050], 10); // Berlin, Germany
    
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors',
        maxZoom: 19
    }).addTo(map);
}

/**
 * Setup event listeners for filter controls
 */
function setupEventListeners() {
    document.getElementById('apply-filters').addEventListener('click', applyFilters);
    document.getElementById('clear-filters').addEventListener('click', clearFilters);
    
    // Auto-apply filters on Enter key
    document.getElementById('station-filter').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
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
    const filters = {
        station: document.getElementById('station-filter').value,
        transportType: document.getElementById('transport-type-filter').value,
        timeRange: document.getElementById('time-range-filter').value
    };
    
    updateStatus('loading', 'Loading data...');
    
    try {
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
        const data = await dataResponse.json();
        
        // Render the data
        renderData(data);
        updateStatus('ready', 'Data loaded successfully');
        updateLastUpdate();
        
    } catch (error) {
        console.error('Error applying filters:', error);
        updateStatus('error', 'Failed to load data');
        showError('Failed to load data. Please check server connection.');
    }
}

/**
 * Clear all filters and reset view
 */
function clearFilters() {
    document.getElementById('station-filter').value = '';
    document.getElementById('transport-type-filter').value = '';
    document.getElementById('time-range-filter').value = '1h';
    
    clearMap();
    clearTable();
    updateStatus('ready', 'Filters cleared');
}

/**
 * Render data on map and table
 */
function renderData(data) {
    if (!data || data.length === 0) {
        clearTable();
        document.getElementById('departures-tbody').innerHTML = 
            '<tr><td colspan="8" class="no-data">No departures found matching the filters.</td></tr>';
        return;
    }
    
    clearMap();
    renderTable(data);
    renderMapMarkers(data);
}

/**
 * Render data in the table
 */
function renderTable(data) {
    const tbody = document.getElementById('departures-tbody');
    tbody.innerHTML = '';
    
    data.forEach(item => {
        const row = document.createElement('tr');
        
        const delay = item.delay || 0;
        const delayClass = delay > 0 ? 'delay' : delay < 0 ? 'early' : '';
        const delayText = delay > 0 ? `+${delay}` : delay < 0 ? delay.toString() : 'On time';
        
        row.innerHTML = `
            <td>${escapeHtml(item.line || 'N/A')}</td>
            <td>${escapeHtml(item.type || 'N/A')}</td>
            <td>${escapeHtml(item.direction || 'N/A')}</td>
            <td>${escapeHtml(item.stopName || 'N/A')}</td>
            <td>${escapeHtml(item.plannedTime || 'N/A')}</td>
            <td>${escapeHtml(item.actualTime || 'N/A')}</td>
            <td class="${delayClass}">${delayText}</td>
            <td>${escapeHtml(item.platform || 'N/A')}</td>
        `;
        
        tbody.appendChild(row);
    });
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
                    <strong>${escapeHtml(item.name || 'Transport')}</strong><br>
                    Type: ${escapeHtml(item.type || 'N/A')}<br>
                    Line: ${escapeHtml(item.line || 'N/A')}<br>
                    Direction: ${escapeHtml(item.direction || 'N/A')}<br>
                    Platform: ${escapeHtml(item.platform || 'N/A')}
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
 * Clear the data table
 */
function clearTable() {
    document.getElementById('departures-tbody').innerHTML = 
        '<tr><td colspan="8" class="no-data">No data available.</td></tr>';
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
 * Escape HTML to prevent XSS
 */
function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

