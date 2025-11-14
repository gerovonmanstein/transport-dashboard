package com.transport.server;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Request Handling Controller
 * Defines REST endpoints that the client uses to send filter information
 * and receive filtered data.
 */
@RestController
@RequestMapping("/api")
@CrossOrigin(origins = {"http://localhost:3000", "http://localhost:8080", "http://127.0.0.1:3000"})
public class Controller implements WebMvcConfigurer {
    
    @Autowired
    private TransportService transportService;
    
    /**
     * Endpoint to receive filter information from client
     * @param filters Filter criteria (e.g., station names, time ranges, transport types)
     * @return Confirmation response
     */
    @PostMapping("/filters")
    public ResponseEntity<Map<String, Object>> setFilters(@RequestBody Map<String, Object> filters) {
        System.out.println("Received filters: " + filters);
        
        try {
            // Trigger data fetching with filters
            int recordsProcessed = transportService.fetchAndStoreGtfsData(filters);
            
            return ResponseEntity.ok(Map.of(
                "status", "success",
                "message", "Filters received and data fetching started",
                "recordsProcessed", recordsProcessed
            ));
        } catch (Exception e) {
            System.err.println("Error processing filters: " + e.getMessage());
            e.printStackTrace();
            return ResponseEntity.ok(Map.of(
                "status", "error",
                "message", "Error processing filters: " + e.getMessage()
            ));
        }
    }
    
    /**
     * Endpoint to retrieve filtered transport data
     * @param station Station name filter
     * @param transportType Transport type filter
     * @param timeRange Time range filter
     * @param region Region filter (e.g., "bavaria", "baden-wuerttemberg")
     * @return List of filtered transport data
     */
    @GetMapping("/data")
    public ResponseEntity<List<Map<String, Object>>> getFilteredData(
            @RequestParam(required = false) String station,
            @RequestParam(required = false) String transportType,
            @RequestParam(required = false) String timeRange,
            @RequestParam(required = false) String region) {
        
        System.out.println("Requesting data with filters - Station: " + station + 
                          ", Type: " + transportType + ", Time: " + timeRange + ", Region: " + region);
        
        try {
            // Build filter map
            Map<String, Object> filters = new HashMap<>();
            if (station != null && !station.isEmpty()) {
                filters.put("station", station);
            }
            if (transportType != null && !transportType.isEmpty()) {
                filters.put("transportType", transportType);
            }
            if (timeRange != null && !timeRange.isEmpty()) {
                filters.put("timeRange", timeRange);
            }
            if (region != null && !region.isEmpty()) {
                filters.put("region", region);
                transportService.setRegion(region);
            }
            
            // Query data from knowledge graph
            List<Map<String, Object>> data = transportService.queryTransportData(filters);
            
            return ResponseEntity.ok(data);
        } catch (Exception e) {
            System.err.println("Error querying data: " + e.getMessage());
            e.printStackTrace();
            return ResponseEntity.ok(List.of());
        }
    }
    
    /**
     * Endpoint to load GTFS static data from files
     * Returns immediately and loads data in background
     * @param directory Optional directory path (defaults to ./gtfs)
     * @return Loading status
     */
    @PostMapping("/load-gtfs")
    public ResponseEntity<Map<String, Object>> loadGtfsData(
            @RequestParam(value = "directory", required = false, defaultValue = "./data/gtfs") String directory) {
        
        System.out.println("GTFS loading requested for directory: " + directory);
        
        // Start loading in background thread
        new Thread(() -> {
            try {
                System.out.println("Starting GTFS loading in background thread...");
                transportService.loadGtfsStaticData(directory);
                System.out.println("GTFS loading completed in background");
            } catch (Exception e) {
                System.err.println("Error in background GTFS loading: " + e.getMessage());
                e.printStackTrace();
            }
        }).start();
        
        // Return immediately
        return ResponseEntity.ok(Map.of(
            "status", "started",
            "message", "GTFS data loading started in background. This will take 6-12 minutes. Check server logs for progress."
        ));
    }
    
    /**
     * Autocomplete endpoint for station names
     * Optimized for speed with caching
     * @param q Query string (partial station name)
     * @param limit Optional limit (default 15)
     * @return List of station name suggestions
     */
    @GetMapping("/autocomplete")
    public ResponseEntity<List<Map<String, Object>>> autocomplete(
            @RequestParam("q") String q,
            @RequestParam(value = "limit", required = false, defaultValue = "15") int limit) {
        
        try {
            List<Map<String, Object>> suggestions = transportService.getStationSuggestions(q);
            // Apply limit if provided
            if (limit > 0 && suggestions.size() > limit) {
                suggestions = suggestions.subList(0, limit);
            }
            return ResponseEntity.ok(suggestions);
        } catch (Exception e) {
            System.err.println("Error in autocomplete: " + e.getMessage());
            e.printStackTrace();
            return ResponseEntity.ok(new ArrayList<>());
        }
    }
    
    /**
     * Get departures for a specific station
     * @param station Station name
     * @return List of departures
     */
    @GetMapping("/departures")
    public ResponseEntity<List<Map<String, Object>>> getDepartures(
            @RequestParam("station") String station) {
        
        try {
            List<Map<String, Object>> departures = transportService.getDeparturesForStation(station);
            return ResponseEntity.ok(departures);
        } catch (Exception e) {
            System.err.println("Error getting departures: " + e.getMessage());
            e.printStackTrace();
            return ResponseEntity.ok(new ArrayList<>());
        }
    }
    
    /**
     * Trigger GTFS-RT real-time data download
     * @return Status of the download
     */
    @PostMapping("/realtime/update")
    public ResponseEntity<Map<String, Object>> updateRealtimeData() {
        try {
            int count = transportService.loadGtfsRealtimeData();
            return ResponseEntity.ok(Map.of(
                "status", "success",
                "message", "Real-time data update triggered",
                "recordsProcessed", count
            ));
        } catch (Exception e) {
            System.err.println("Error updating real-time data: " + e.getMessage());
            e.printStackTrace();
            return ResponseEntity.status(500).body(Map.of(
                "status", "error",
                "message", "Failed to update real-time data: " + e.getMessage()
            ));
        }
    }
    
    /**
     * Get real-time vehicles for map display
     * @return List of vehicle positions
     */
    @GetMapping("/realtime/vehicles")
    public ResponseEntity<List<Map<String, Object>>> getRealtimeVehicles() {
        try {
            List<Map<String, Object>> vehicles = transportService.getRealtimeVehicles();
            return ResponseEntity.ok(vehicles);
        } catch (Exception e) {
            System.err.println("Error getting real-time vehicles: " + e.getMessage());
            e.printStackTrace();
            return ResponseEntity.ok(new ArrayList<>());
        }
    }
    
    /**
     * Get all real-time data (vehicles, trip updates, alerts)
     * @return Map with vehicles, tripUpdates, and alerts
     */
    @GetMapping("/realtime/data")
    public ResponseEntity<Map<String, Object>> getRealtimeData() {
        try {
            Map<String, Object> data = transportService.getRealtimeData();
            return ResponseEntity.ok(data);
        } catch (Exception e) {
            System.err.println("Error getting real-time data: " + e.getMessage());
            e.printStackTrace();
            return ResponseEntity.ok(new HashMap<>());
        }
    }
    
    /**
     * Get real-time trip updates for a specific stop
     * @param stopId GTFS stop ID
     * @return List of trip updates
     */
    @GetMapping("/realtime/trip-updates")
    public ResponseEntity<List<Map<String, Object>>> getTripUpdates(
            @RequestParam(value = "stopId", required = false) String stopId) {
        try {
            List<Map<String, Object>> updates;
            if (stopId != null && !stopId.isEmpty()) {
                updates = transportService.getRealtimeTripUpdatesForStop(stopId);
            } else {
                // Return all trip updates
                Map<String, Object> data = transportService.getRealtimeData();
                @SuppressWarnings("unchecked")
                List<Map<String, Object>> tripUpdates = 
                    (List<Map<String, Object>>) data.get("tripUpdates");
                updates = tripUpdates != null ? tripUpdates : new ArrayList<>();
            }
            return ResponseEntity.ok(updates);
        } catch (Exception e) {
            System.err.println("Error getting trip updates: " + e.getMessage());
            e.printStackTrace();
            return ResponseEntity.ok(new ArrayList<>());
        }
    }
    
    /**
     * Health check endpoint
     * @return Server status
     */
    @GetMapping("/health")
    public ResponseEntity<Map<String, String>> health() {
        return ResponseEntity.ok(Map.of(
            "status", "healthy",
            "service", "transport-server"
        ));
    }
    
    /**
     * Comprehensive service status endpoint
     * Checks all background services and their readiness
     * @return Map with status of all services
     */
    @GetMapping("/status")
    public ResponseEntity<Map<String, Object>> getServiceStatus() {
        Map<String, Object> status = new HashMap<>();
        
        // Check Spring Boot server (we're here, so it's running)
        Map<String, Object> serverStatus = new HashMap<>();
        serverStatus.put("running", true);
        serverStatus.put("port", 8080);
        serverStatus.put("ready", true);
        status.put("springBootServer", serverStatus);
        
        // Check Fuseki - try SPARQL query instead of ping (more reliable)
        Map<String, Object> fusekiStatus = new HashMap<>();
        try {
            // Try a simple SPARQL ASK query to verify Fuseki is responding
            String testQuery = "ASK { ?s ?p ?o }";
            List<Map<String, String>> results = transportService.getSparqlInterface().query(testQuery);
            // If query succeeds, Fuseki is running
            fusekiStatus.put("running", true);
            fusekiStatus.put("port", 3030);
            fusekiStatus.put("ready", true);
        } catch (Exception e) {
            // If query fails, try HTTP connection check as fallback
            try {
                java.net.HttpURLConnection connection = (java.net.HttpURLConnection) 
                    new java.net.URL("http://localhost:3030/transport").openConnection();
                connection.setRequestMethod("GET");
                connection.setConnectTimeout(1000);
                connection.setReadTimeout(1000);
                int responseCode = connection.getResponseCode();
                
                if (responseCode >= 200 && responseCode < 500) {
                    fusekiStatus.put("running", true);
                    fusekiStatus.put("port", 3030);
                    fusekiStatus.put("ready", true);
                } else {
                    fusekiStatus.put("running", false);
                    fusekiStatus.put("port", 3030);
                    fusekiStatus.put("ready", false);
                    fusekiStatus.put("error", "HTTP " + responseCode);
                }
            } catch (Exception e2) {
                fusekiStatus.put("running", false);
                fusekiStatus.put("port", 3030);
                fusekiStatus.put("ready", false);
                fusekiStatus.put("error", e2.getMessage() != null ? e2.getMessage() : "Connection failed");
            }
        }
        status.put("fuseki", fusekiStatus);
        
        // Check station index
        Map<String, Object> indexStatus = new HashMap<>();
        boolean indexLoaded = transportService.isStationIndexLoaded();
        indexStatus.put("loaded", indexLoaded);
        indexStatus.put("ready", indexLoaded);
        if (indexLoaded) {
            indexStatus.put("stationCount", transportService.getStationIndexSize());
        }
        status.put("stationIndex", indexStatus);
        
        // Overall readiness (all critical services must be ready)
        boolean allReady = (Boolean) serverStatus.get("ready") && 
                          (Boolean) fusekiStatus.get("ready") && 
                          (Boolean) indexStatus.get("ready");
        status.put("allServicesReady", allReady);
        
        // Timestamp
        status.put("timestamp", System.currentTimeMillis());
        
        return ResponseEntity.ok(status);
    }
    
    @Override
    public void addCorsMappings(CorsRegistry registry) {
        registry.addMapping("/api/**")
                .allowedOrigins(Config.ALLOWED_ORIGINS)
                .allowedMethods("GET", "POST", "PUT", "DELETE", "OPTIONS")
                .allowedHeaders("*")
                .allowCredentials(true);
    }
}

