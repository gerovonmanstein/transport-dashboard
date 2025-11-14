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
    // Lock input fields immediately until first status check completes
    updateInputFieldsState(false);
    
    initializeMap();
    setupEventListeners();
    setupAutocomplete();
    checkServerHealth(); // Check immediately
    setInterval(checkServerHealth, 3000); // Check every 3 seconds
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
    
    if (!stationInput || !dropdown) {
        console.error('Autocomplete elements not found!');
        return;
    }
    
    // Trigger autocomplete on EVERY character change (no debounce for instant response)
    stationInput.addEventListener('input', (e) => {
        const query = e.target.value.trim();
        
        // Cancel any pending request
        if (autocompleteTimeout) {
            clearTimeout(autocompleteTimeout);
            autocompleteTimeout = null;
        }
        
        // Reset selection index when typing
        selectedAutocompleteIndex = -1;
        
        if (query.length < 1) {
            dropdown.classList.remove('show');
            dropdown.innerHTML = '';
            // Cancel any pending requests when clearing
            if (activeRequestController) {
                activeRequestController.abort();
                activeRequestController = null;
            }
            if (loadingTimeoutId) {
                clearTimeout(loadingTimeoutId);
                loadingTimeoutId = null;
            }
            
            // Clear countdown interval
            const countdownIntervalId = dropdown.getAttribute('data-countdown-interval');
            if (countdownIntervalId) {
                clearInterval(parseInt(countdownIntervalId));
                dropdown.removeAttribute('data-countdown-interval');
            }
            
            return;
        }
        
        // Show loading indicator immediately with spinner
        // Use a unique identifier to track this loading state
        const loadingId = Date.now();
        const requestStartTime = Date.now();
        dropdown.setAttribute('data-loading-id', loadingId);
        dropdown.setAttribute('data-request-start', requestStartTime);
        dropdown.innerHTML = '<div class="autocomplete-item text-gray-500 flex items-center gap-2 p-3" data-loading="true"><svg class="animate-spin h-4 w-4 text-indigo-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg><span>Loading...</span></div>';
        dropdown.classList.add('show');
        updateDropdownPosition();
        
        // Set up countdown timer and 5-second timeout
        // This ensures the timeout always fires if the request hangs
        if (loadingTimeoutId) {
            clearTimeout(loadingTimeoutId);
        }
        
        // Start countdown timer (updates every second)
        let secondsElapsed = 0;
        const countdownInterval = setInterval(() => {
            secondsElapsed++;
            const currentDropdown = document.getElementById('autocomplete-dropdown');
            const currentLoadingId = currentDropdown ? currentDropdown.getAttribute('data-loading-id') : null;
            
            // Only update if this is still the active loading state
            if (currentDropdown && currentDropdown.classList.contains('show') && 
                currentLoadingId === String(loadingId)) {
                const loadingElement = currentDropdown.querySelector('[data-loading="true"]');
                if (loadingElement) {
                    // Update the loading text with countdown
                    const spinner = loadingElement.querySelector('svg');
                    loadingElement.innerHTML = `${spinner.outerHTML} <span>Loading... (${secondsElapsed}s)</span>`;
                } else {
                    // Loading finished, stop countdown
                    clearInterval(countdownInterval);
                }
            } else {
                // Different request active, stop countdown
                clearInterval(countdownInterval);
            }
        }, 1000);
        
        // Store interval ID for cleanup
        dropdown.setAttribute('data-countdown-interval', countdownInterval);
        
        // Set up 5-second timeout to show error
        loadingTimeoutId = setTimeout(() => {
            clearInterval(countdownInterval);
            const currentDropdown = document.getElementById('autocomplete-dropdown');
            const currentLoadingId = currentDropdown ? currentDropdown.getAttribute('data-loading-id') : null;
            
            // Only show error if this is still the active loading state
            if (currentDropdown && currentDropdown.classList.contains('show') && 
                currentLoadingId === String(loadingId)) {
                const hasLoading = currentDropdown.querySelector('[data-loading="true"]');
                if (hasLoading) {
                    // Show concise error message explaining why it's stuck
                    const errorMessage = '⚠️ Request timed out (5s). Server did not respond. Possible causes: server overload, network issues, or slow SPARQL query. Please try again.';
                    
                    currentDropdown.innerHTML = `<div class="autocomplete-item text-red-600 font-semibold p-3 border-2 border-red-300 rounded bg-red-50">${errorMessage}</div>`;
                    currentDropdown.removeAttribute('data-loading-id');
                    currentDropdown.removeAttribute('data-request-start');
                    currentDropdown.removeAttribute('data-countdown-interval');
                    console.warn('Autocomplete loading exceeded 5 seconds for query:', query);
                }
            }
            loadingTimeoutId = null;
        }, 5000);
        
        // Fetch immediately (no debounce - instant search on every keystroke)
        fetchSuggestions(query);
    });
    
    // Handle keyboard navigation and selection
    stationInput.addEventListener('keydown', (e) => {
        const items = dropdown.querySelectorAll('.autocomplete-item');
        
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            if (items.length > 0) {
            selectedAutocompleteIndex = Math.min(selectedAutocompleteIndex + 1, items.length - 1);
            updateAutocompleteSelection(items);
                // Scroll selected item into view
                if (items[selectedAutocompleteIndex]) {
                    items[selectedAutocompleteIndex].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
                }
            }
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            selectedAutocompleteIndex = Math.max(selectedAutocompleteIndex - 1, -1);
            updateAutocompleteSelection(items);
            // Scroll selected item into view
            if (selectedAutocompleteIndex >= 0 && items[selectedAutocompleteIndex]) {
                items[selectedAutocompleteIndex].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
            }
        } else if (e.key === 'Enter') {
            e.preventDefault();
            // If dropdown is open and has items, select the highlighted one or first one
            if (dropdown.classList.contains('show') && items.length > 0) {
                const indexToSelect = selectedAutocompleteIndex >= 0 ? selectedAutocompleteIndex : 0;
                if (items[indexToSelect]) {
                    items[indexToSelect].click();
                }
            }
        } else if (e.key === 'Escape') {
            dropdown.classList.remove('show');
            selectedAutocompleteIndex = -1;
        } else if (e.key === 'Tab') {
            // Allow tab to select if something is highlighted
            if (selectedAutocompleteIndex >= 0 && items[selectedAutocompleteIndex]) {
                e.preventDefault();
                items[selectedAutocompleteIndex].click();
            }
        }
    });
    
    // Focus event - show suggestions if there's text
    stationInput.addEventListener('focus', (e) => {
        const query = e.target.value.trim();
        if (query.length >= 1) {
            updateDropdownPosition();
            // Always show dropdown when focused and has text
            dropdown.classList.add('show');
            if (dropdown.innerHTML === '' || dropdown.querySelector('[data-loading="true"]') === null) {
                // Re-fetch suggestions if input has text and not already loading
                fetchSuggestions(query);
            }
        } else {
            // If empty, show placeholder message
            dropdown.innerHTML = '<div class="autocomplete-item text-gray-500 p-3">Start typing a station name...</div>';
            dropdown.classList.add('show');
            updateDropdownPosition();
        }
    });
    
    // Update position on scroll/resize to keep dropdown aligned
    window.addEventListener('scroll', updateDropdownPosition, true);
    window.addEventListener('resize', updateDropdownPosition);
    
    // Close dropdown when clicking outside (but keep it open when typing)
    document.addEventListener('click', (e) => {
        // Don't close if clicking on the input or dropdown
        if (!stationInput.contains(e.target) && !dropdown.contains(e.target)) {
            // Only close if input is not focused and has no text
            if (document.activeElement !== stationInput && stationInput.value.trim().length === 0) {
                dropdown.classList.remove('show');
            }
        }
    });
}

/**
 * Fetch autocomplete suggestions
 */
// Cache for autocomplete results to avoid redundant requests
const autocompleteCache = new Map();
const CACHE_TTL = 60000; // 1 minute cache

// Track active requests to cancel previous ones
let activeRequestController = null;
let loadingTimeoutId = null;

async function fetchSuggestions(query) {
    try {
        // Cancel any previous request
        if (activeRequestController) {
            activeRequestController.abort();
        }
        
        // Clear any existing loading timeout
        if (loadingTimeoutId) {
            clearTimeout(loadingTimeoutId);
            loadingTimeoutId = null;
        }
        
        // Check cache first (instant response)
        const cacheKey = query.toLowerCase().trim();
        const cached = autocompleteCache.get(cacheKey);
        if (cached && (Date.now() - cached.timestamp) < CACHE_TTL) {
            console.log('Using cached suggestions for:', query);
            displaySuggestions(cached.data);
            return;
        }
        
        console.log('Fetching autocomplete suggestions for:', query);
        
        // Note: Loading timeout is set in the input event handler
        // This ensures it's always set before the request starts
        
        // Create new AbortController for this request
        activeRequestController = new AbortController();
        const controller = activeRequestController;
        
        // Strict 2 second timeout for the actual request
        const requestTimeoutId = setTimeout(() => {
            controller.abort();
        }, 2000);
        
        const startTime = Date.now();
        
        // Make the fetch request
        let response;
        try {
            response = await fetch(`${API_BASE_URL}/autocomplete?q=${encodeURIComponent(query)}&limit=15`, {
                signal: controller.signal
            });
        } catch (fetchError) {
            // Clear timeouts on fetch error
            clearTimeout(requestTimeoutId);
            if (loadingTimeoutId) {
                clearTimeout(loadingTimeoutId);
                loadingTimeoutId = null;
            }
            
            // Clear countdown interval
            const dropdownForError = document.getElementById('autocomplete-dropdown');
            if (dropdownForError) {
                const countdownIntervalId = dropdownForError.getAttribute('data-countdown-interval');
                if (countdownIntervalId) {
                    clearInterval(parseInt(countdownIntervalId));
                    dropdownForError.removeAttribute('data-countdown-interval');
                }
            }
            
            throw fetchError; // Re-throw to be handled by outer catch
        }
        
        // Clear timeouts on successful response
        clearTimeout(requestTimeoutId);
        if (loadingTimeoutId) {
            clearTimeout(loadingTimeoutId);
            loadingTimeoutId = null;
        }
        
        // Clear countdown interval
        const dropdown = document.getElementById('autocomplete-dropdown');
        if (dropdown) {
            const countdownIntervalId = dropdown.getAttribute('data-countdown-interval');
            if (countdownIntervalId) {
                clearInterval(parseInt(countdownIntervalId));
                dropdown.removeAttribute('data-countdown-interval');
            }
        }
        
        const duration = Date.now() - startTime;
        
        if (!response.ok) {
            console.error('Autocomplete request failed:', response.status, response.statusText);
            const dropdown = document.getElementById('autocomplete-dropdown');
            if (dropdown) {
                dropdown.removeAttribute('data-loading-id');
                dropdown.removeAttribute('data-request-start');
                
                // Clear countdown interval
                const countdownIntervalId = dropdown.getAttribute('data-countdown-interval');
                if (countdownIntervalId) {
                    clearInterval(parseInt(countdownIntervalId));
                    dropdown.removeAttribute('data-countdown-interval');
                }
                
                let errorMessage = '';
                if (response.status === 500) {
                    errorMessage = '⚠️ Server error (500): Internal server error. Possible causes: SPARQL query error, database connection issue, or server configuration problem. Please try again.';
                } else if (response.status === 404) {
                    errorMessage = '⚠️ Not found (404): The autocomplete endpoint was not found. Please check server configuration.';
                } else if (response.status === 503) {
                    errorMessage = '⚠️ Service unavailable (503): The server is temporarily unavailable. Please try again in a moment.';
                } else {
                    errorMessage = `⚠️ Server error (${response.status}): ${response.statusText}. Please try again.`;
                }
                
                dropdown.innerHTML = `<div class="autocomplete-item text-red-600 font-semibold p-3 border-2 border-red-300 rounded bg-red-50">${errorMessage}</div>`;
                dropdown.classList.add('show'); // Keep it visible
            }
            activeRequestController = null;
            return;
        }
        
        const suggestions = await response.json();
        console.log(`Received ${suggestions.length} suggestions in ${duration}ms`);
        
        // Only update if this is still the active request
        if (controller.signal.aborted) {
            console.log('Request was cancelled, ignoring results');
            return;
        }
        
        // Cache the results
        autocompleteCache.set(cacheKey, {
            data: suggestions,
            timestamp: Date.now()
        });
        
        // Clean old cache entries (keep only last 200 for better coverage)
        if (autocompleteCache.size > 200) {
            const entries = Array.from(autocompleteCache.entries());
            entries.sort((a, b) => b[1].timestamp - a[1].timestamp);
            autocompleteCache.clear();
            entries.slice(0, 200).forEach(([key, value]) => autocompleteCache.set(key, value));
        }
        
        displaySuggestions(suggestions);
        activeRequestController = null;
    } catch (error) {
        // Clear loading timeout
        if (loadingTimeoutId) {
            clearTimeout(loadingTimeoutId);
            loadingTimeoutId = null;
        }
        
        // Clear countdown interval
        const dropdownForCleanup = document.getElementById('autocomplete-dropdown');
        if (dropdownForCleanup) {
            const countdownIntervalId = dropdownForCleanup.getAttribute('data-countdown-interval');
            if (countdownIntervalId) {
                clearInterval(parseInt(countdownIntervalId));
                dropdownForCleanup.removeAttribute('data-countdown-interval');
            }
        }
        
        if (error.name === 'AbortError') {
            console.log('Autocomplete request aborted (timeout or cancelled)');
            // Keep dropdown open - don't hide it, just show that request was cancelled
            // The next keystroke will trigger a new request
            const dropdown = document.getElementById('autocomplete-dropdown');
            if (dropdown) {
                const hasLoading = dropdown.querySelector('[data-loading="true"]');
                // Only update if still showing loading (user might have typed more)
                if (hasLoading) {
                    // Keep dropdown open but show a message that we're retrying
                    // Actually, just keep loading - the next input event will handle it
                    // Don't hide the dropdown - keep it visible
                }
            }
        } else {
            console.error('Error fetching suggestions:', error);
            const dropdown = document.getElementById('autocomplete-dropdown');
            if (dropdown) {
                dropdown.removeAttribute('data-loading-id');
                dropdown.removeAttribute('data-request-start');
                
                // Clear countdown interval
                const countdownIntervalId = dropdown.getAttribute('data-countdown-interval');
                if (countdownIntervalId) {
                    clearInterval(parseInt(countdownIntervalId));
                    dropdown.removeAttribute('data-countdown-interval');
                }
                
                // Determine error type and show appropriate message
                let errorMessage = '';
                if (error.message && error.message.includes('fetch')) {
                    errorMessage = '⚠️ Network error: Could not connect to server. Check: server running (http://localhost:8080), network connection, or CORS settings. Please try again.';
                } else if (error.message && error.message.includes('timeout')) {
                    errorMessage = '⚠️ Request timeout: Request took too long. Possible causes: server overload, slow SPARQL query, or network latency. Please try again.';
                } else {
                    errorMessage = `⚠️ Error loading suggestions: ${error.message || 'Unknown error'}. Please try again.`;
                }
                
                dropdown.innerHTML = `<div class="autocomplete-item text-red-600 font-semibold p-3 border-2 border-red-300 rounded bg-red-50">${errorMessage}</div>`;
                dropdown.classList.add('show'); // Keep it visible
            }
        }
        activeRequestController = null;
    }
}

/**
 * Display autocomplete suggestions
 */
function displaySuggestions(suggestions) {
    const dropdown = document.getElementById('autocomplete-dropdown');
    if (!dropdown) {
        console.error('Autocomplete dropdown element not found!');
        return;
    }
    
    // Clear any loading timeout when displaying results
    if (loadingTimeoutId) {
        clearTimeout(loadingTimeoutId);
        loadingTimeoutId = null;
    }
    
    // Clear loading state marker
    dropdown.removeAttribute('data-loading-id');
    dropdown.removeAttribute('data-request-start');
    
    // Clear countdown interval
    const countdownIntervalId = dropdown.getAttribute('data-countdown-interval');
    if (countdownIntervalId) {
        clearInterval(parseInt(countdownIntervalId));
        dropdown.removeAttribute('data-countdown-interval');
    }
    
    dropdown.innerHTML = '';
    
    if (!suggestions || suggestions.length === 0) {
        console.log('No suggestions to display');
        dropdown.innerHTML = '<div class="autocomplete-item text-gray-500">No stations found</div>';
        dropdown.classList.add('show');
        return;
    }
    
    console.log('Displaying', suggestions.length, 'suggestions');
    
    suggestions.forEach((suggestion, index) => {
        const item = document.createElement('div');
        item.className = 'autocomplete-item';
        item.setAttribute('data-index', index);
        
        // Build the HTML content
        let itemHTML = `<div class="autocomplete-item-name">${escapeHtml(suggestion.name || 'Unknown Station')}</div>`;
        if (suggestion.stopId) {
            itemHTML += `<div class="autocomplete-item-id">ID: ${escapeHtml(suggestion.stopId)}</div>`;
        }
        item.innerHTML = itemHTML;
        
        // Click to select
        item.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            console.log('Station selected:', suggestion);
            selectStation(suggestion);
            dropdown.classList.remove('show');
            selectedAutocompleteIndex = -1;
        });
        
        // Mouse enter to highlight
        item.addEventListener('mouseenter', () => {
            selectedAutocompleteIndex = index;
            updateAutocompleteSelection(dropdown.querySelectorAll('.autocomplete-item'));
        });
        
        // Mouse leave to keep current selection
        item.addEventListener('mouseleave', () => {
            // Don't reset selection on mouse leave - keep keyboard navigation state
        });
        
        dropdown.appendChild(item);
    });
    
    dropdown.classList.add('show');
    console.log('Dropdown shown with', suggestions.length, 'items');
    selectedAutocompleteIndex = -1;
    
    // Update dropdown position after displaying
    updateDropdownPosition();
}

/**
 * Update dropdown position to always be below the input field
 */
function updateDropdownPosition() {
    const dropdown = document.getElementById('autocomplete-dropdown');
    const stationInput = document.getElementById('station-filter');
    
    if (!dropdown || !stationInput) return;
    
    // The dropdown is already positioned relative to the autocomplete-container
    // Just ensure it has the correct width
    const container = stationInput.closest('.autocomplete-container');
    if (container) {
        const containerRect = container.getBoundingClientRect();
        dropdown.style.width = containerRect.width + 'px';
    } else {
        const inputRect = stationInput.getBoundingClientRect();
        dropdown.style.width = inputRect.width + 'px';
    }
    
    // Ensure z-index is high enough
    dropdown.style.zIndex = '1001';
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
    
    // Close autocomplete dropdown immediately
    const dropdown = document.getElementById('autocomplete-dropdown');
    if (dropdown) {
        dropdown.classList.remove('show');
        dropdown.innerHTML = '';
    }
    
    // Cancel any pending autocomplete requests
    if (activeRequestController) {
        activeRequestController.abort();
        activeRequestController = null;
    }
    if (loadingTimeoutId) {
        clearTimeout(loadingTimeoutId);
        loadingTimeoutId = null;
    }
    
    // Update top bar with station name
    const stationNameElement = document.getElementById('selected-station-name');
    if (stationNameElement) {
        stationNameElement.textContent = station.name || 'Select a Station';
        // Add animation
        stationNameElement.style.animation = 'none';
        setTimeout(() => {
            stationNameElement.style.animation = 'pulse 0.3s ease-in-out';
        }, 10);
    }
    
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
    const TIMEOUT_MS = 10000; // 10 seconds timeout
    
    try {
        updateStatus('loading', 'Loading departures...');
        
        // Create timeout promise
        const timeoutPromise = new Promise((_, reject) => {
            setTimeout(() => reject(new Error('Request timeout')), TIMEOUT_MS);
        });
        
        // Get static departures with timeout
        const departuresPromise = fetch(`${API_BASE_URL}/departures?station=${encodeURIComponent(stationName)}`);
        const response = await Promise.race([departuresPromise, timeoutPromise]);
        
        if (!response.ok) {
            throw new Error(`Server error: ${response.status} ${response.statusText}`);
        }
        
        const departures = await response.json();
        
        // Get real-time trip updates (with timeout, but don't fail if it times out)
        let realtimeData = null;
        try {
            const realtimePromise = fetch(`${API_BASE_URL}/realtime/data`);
            const realtimeResponse = await Promise.race([
                realtimePromise,
                new Promise((_, reject) => setTimeout(() => reject(new Error('Realtime timeout')), 5000))
            ]);
            
            if (realtimeResponse.ok) {
                realtimeData = await realtimeResponse.json();
            }
        } catch (error) {
            console.warn('Real-time data not available:', error.message);
            // Continue with static data only
        }
        
        // Merge real-time data with static departures if available
        if (realtimeData) {
            const enrichedDepartures = enrichDeparturesWithRealtime(departures, realtimeData);
            renderDepartures(enrichedDepartures);
            
            const uniqueStations = new Set(enrichedDepartures.map(d => d.stopName || stationName));
            if (uniqueStations.size > 1) {
                updateStatus('ready', `${enrichedDepartures.length} departures from ${uniqueStations.size} stations`);
            } else {
                updateStatus('ready', `${enrichedDepartures.length} departures (with real-time data)`);
            }
        } else {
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
        updateStatus('error', error.message.includes('timeout') ? 'Request timed out - no data available' : 'Failed to load departures');
        document.getElementById('departures-list').innerHTML = 
            `<div class="text-center text-red-500 py-8">${error.message.includes('timeout') ? 'No departures data available. Please load GTFS data first.' : 'Error loading departures: ' + error.message}</div>`;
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
        list.innerHTML = '<div class="text-center text-gray-500 py-8">No departures found for this station</div>';
        return;
    }
    
    list.innerHTML = '';
    
    departures.forEach(departure => {
        const item = document.createElement('div');
        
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
        const delayColor = delaySeconds > 0 ? 'text-red-600' : delaySeconds < 0 ? 'text-green-600' : 'text-gray-800';
        const delayText = delaySeconds > 0 ? `+${Math.floor(delaySeconds / 60)} min` : 
                         delaySeconds < 0 ? `${Math.floor(delaySeconds / 60)} min` : 'On time';
        
        // Status indicator
        let statusBadge = '';
        if (status === 'CANCELED' || status === 'SKIPPED') {
            statusBadge = '<span class="text-red-600 font-bold text-sm">CANCELED</span>';
        } else if (status === 'NO_DATA') {
            statusBadge = '<span class="text-orange-500 text-sm">NO DATA</span>';
        }
        
        const transportEmoji = getTransportEmoji(type, line);
        
        item.className = 'p-4 mb-3 bg-white border-2 border-gray-200 rounded-lg hover:border-indigo-400 hover:shadow-md transition-all';
        
        item.innerHTML = `
            <div class="flex justify-between items-center mb-2">
                <div class="flex items-center gap-2">
                    <span class="text-xl">${transportEmoji}</span>
                    <span class="text-lg font-bold text-indigo-600">${escapeHtml(line)}</span>
            </div>
                <span class="text-xs font-semibold text-gray-600 bg-gray-100 px-2 py-1 rounded">${escapeHtml(type)}</span>
                </div>
            <div class="flex justify-between items-center mb-2">
                <div class="flex-1">
                    <div class="text-sm text-gray-600">
                        <span class="font-medium">To:</span> ${escapeHtml(direction)}
                </div>
            </div>
                <div class="text-center ml-4">
                    <div class="text-xs text-gray-500 mb-1">Platform</div>
                    <div class="text-lg font-bold text-indigo-600 bg-indigo-50 px-3 py-1 rounded">${escapeHtml(platform)}</div>
                </div>
            </div>
            <div class="flex items-center justify-between pt-2 border-t border-gray-100">
                <div class="text-lg font-semibold ${delayColor}">
                    ${timeDisplay}
                    ${delaySeconds !== 0 ? `<span class="text-sm ml-2">(${delayText})</span>` : ''}
                </div>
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
 * Check all service statuses and update UI
 */
let allServicesReady = false;
let wasReadyBeforeCheck = false; // Track previous ready state

async function checkServerHealth() {
    // Remember previous ready state - don't disable if we were ready before
    wasReadyBeforeCheck = allServicesReady;
    
    // Only disable fields if we weren't ready before (first check or service went down)
    if (!wasReadyBeforeCheck) {
        updateInputFieldsState(false);
    }
    
    try {
        const response = await fetch(`${API_BASE_URL}/status`);
        if (!response.ok) {
            throw new Error('Status check failed');
        }
        
        const status = await response.json();
        updateServiceStatus(status);
        
        // Check if all services are ready
        const newReadyState = status.allServicesReady === true;
        
        // Only update fields if state actually changed
        if (newReadyState !== allServicesReady) {
            allServicesReady = newReadyState;
            updateInputFieldsState(allServicesReady);
        }
        
    } catch (error) {
        console.error('Error checking service status:', error);
        // Show error status
        updateServiceStatusError();
        
        // Only disable if we were ready before (service went down)
        if (allServicesReady) {
            allServicesReady = false;
            updateInputFieldsState(false);
        }
    }
}

/**
 * Update service status display
 */
function updateServiceStatus(status) {
    // Update Spring Boot Server status
    const serverStatus = status.springBootServer;
    const serverEl = document.getElementById('status-server');
    if (serverEl) {
        if (serverStatus.running && serverStatus.ready) {
            serverEl.textContent = '✓ Running';
            serverEl.className = 'px-2 py-1 rounded text-xs font-medium bg-green-100 text-green-700';
        } else {
            serverEl.textContent = '✗ Down';
            serverEl.className = 'px-2 py-1 rounded text-xs font-medium bg-red-100 text-red-700';
        }
    }
    
    // Update Fuseki status
    const fusekiStatus = status.fuseki;
    const fusekiEl = document.getElementById('status-fuseki');
    if (fusekiEl) {
        if (fusekiStatus.running && fusekiStatus.ready) {
            fusekiEl.textContent = '✓ Running';
            fusekiEl.className = 'px-2 py-1 rounded text-xs font-medium bg-green-100 text-green-700';
        } else {
            fusekiEl.textContent = '✗ Down';
            fusekiEl.className = 'px-2 py-1 rounded text-xs font-medium bg-red-100 text-red-700';
        }
    }
    
    // Update Station Index status
    const indexStatus = status.stationIndex;
    const indexEl = document.getElementById('status-index');
    if (indexEl) {
        if (indexStatus.loaded && indexStatus.ready) {
            const count = indexStatus.stationCount || 0;
            indexEl.textContent = `✓ Loaded (${count.toLocaleString()})`;
            indexEl.className = 'px-2 py-1 rounded text-xs font-medium bg-green-100 text-green-700';
        } else {
            indexEl.textContent = '✗ Not Loaded';
            indexEl.className = 'px-2 py-1 rounded text-xs font-medium bg-red-100 text-red-700';
        }
    }
    
    // Update overall status
    const statusDot = document.getElementById('status-dot');
    const statusText = document.getElementById('status-text');
    
    if (status.allServicesReady) {
        if (statusDot) {
            statusDot.className = 'w-3 h-3 rounded-full bg-green-500 animate-pulse';
        }
        if (statusText) {
            statusText.textContent = 'All Services Ready';
            statusText.className = 'text-sm font-medium text-green-600';
        }
    } else {
        if (statusDot) {
            statusDot.className = 'w-3 h-3 rounded-full bg-yellow-500 animate-pulse';
        }
        if (statusText) {
            statusText.textContent = 'Services Starting...';
            statusText.className = 'text-sm font-medium text-yellow-600';
        }
    }
}

/**
 * Update service status display on error
 */
function updateServiceStatusError() {
    const serverEl = document.getElementById('status-server');
    const fusekiEl = document.getElementById('status-fuseki');
    const indexEl = document.getElementById('status-index');
    const statusDot = document.getElementById('status-dot');
    const statusText = document.getElementById('status-text');
    
    if (serverEl) {
        serverEl.textContent = '✗ Error';
        serverEl.className = 'px-2 py-1 rounded text-xs font-medium bg-red-100 text-red-700';
    }
    if (fusekiEl) {
        fusekiEl.textContent = '✗ Error';
        fusekiEl.className = 'px-2 py-1 rounded text-xs font-medium bg-red-100 text-red-700';
    }
    if (indexEl) {
        indexEl.textContent = '✗ Error';
        indexEl.className = 'px-2 py-1 rounded text-xs font-medium bg-red-100 text-red-700';
    }
    if (statusDot) {
        statusDot.className = 'w-3 h-3 rounded-full bg-red-500';
    }
    if (statusText) {
        statusText.textContent = 'Connection Error';
        statusText.className = 'text-sm font-medium text-red-600';
    }
}

/**
 * Enable/disable input fields based on service readiness
 */
function updateInputFieldsState(ready) {
    const stationInput = document.getElementById('station-filter');
    const transportTypeSelect = document.getElementById('transport-type-filter');
    const timeRangeSelect = document.getElementById('time-range-filter');
    const applyButton = document.getElementById('apply-filters');
    const clearButton = document.getElementById('clear-filters');
    
    const fields = [stationInput, transportTypeSelect, timeRangeSelect, applyButton, clearButton];
    
    // Only lock fields if services are not ready
    // Don't lock during status checks if services were already ready
    const shouldLock = !ready;
    
    fields.forEach(field => {
        if (field) {
            if (!shouldLock && ready) {
                field.disabled = false;
                field.classList.remove('opacity-50', 'cursor-not-allowed');
                field.classList.add('cursor-pointer');
            } else {
                field.disabled = true;
                field.classList.add('opacity-50', 'cursor-not-allowed');
                field.classList.remove('cursor-pointer');
            }
        }
    });
    
    // Update placeholder to indicate status
    if (stationInput) {
        if (ready) {
            stationInput.placeholder = 'Search station...';
        } else {
            stationInput.placeholder = 'Waiting for services...';
        }
    }
}

/**
 * Check server health and update status (legacy function name kept for compatibility)
 */
async function checkServerHealthLegacy() {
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
    // Top bar station name is already set in HTML
    
    clearMap();
    document.getElementById('departures-list').innerHTML = 
            '<div class="text-center text-gray-500 py-8">Select a station to see departures</div>';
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
