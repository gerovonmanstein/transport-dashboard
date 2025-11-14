package com.transport.server;

import com.transport.pipeline.*;
import org.apache.jena.rdf.model.Model;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Transport Service
 * Orchestrates the knowledge graph pipeline components to fetch, process,
 * and store transport data from various APIs including GTFS.de
 */
@Service
public class TransportService {
    
    private ApiConnector gtfsConnector;
    private DataProcessor dataProcessor;
    private RdfMapper rdfMapper;
    private SparqlInterface sparqlInterface;
    
    private String currentRegion = Config.GTFS_DEFAULT_REGION;
    
    public TransportService() {
        initialize();
    }
    
    /**
     * Initialize pipeline components
     */
    private void initialize() {
        // Initialize GTFS API connector
        this.gtfsConnector = new ApiConnector(
            Config.GTFS_API_BASE_URL,
            Config.GTFS_API_KEY
        );
        
        // Initialize data processor
        this.dataProcessor = new DataProcessor();
        
        // Initialize RDF mapper with ontology base URI
        this.rdfMapper = new RdfMapper("http://transport.example.org/ontology");
        
        // Initialize SPARQL interface
        this.sparqlInterface = new SparqlInterface(
            Config.SPARQL_ENDPOINT_URL,
            Config.SPARQL_UPDATE_URL
        );
    }
    
    /**
     * Fetches and stores transport data from GTFS API
     * @param filters Optional filters (station, region, etc.)
     * @return Number of records processed
     */
    public int fetchAndStoreGtfsData(Map<String, Object> filters) {
        try {
            String region = filters != null && filters.containsKey("region") 
                ? filters.get("region").toString() 
                : currentRegion;
            
            // Fetch real-time trip updates (delays, cancellations)
            String tripUpdatesJson = gtfsConnector.fetchGtfsRealtime("trip_updates", region);
            List<Map<String, Object>> tripUpdates = dataProcessor.processApiResponse(tripUpdatesJson);
            
            // Fetch vehicle positions
            String vehiclePositionsJson = gtfsConnector.fetchGtfsRealtime("vehicle_positions", region);
            List<Map<String, Object>> vehiclePositions = dataProcessor.processApiResponse(vehiclePositionsJson);
            
            // Fetch alerts
            String alertsJson = gtfsConnector.fetchGtfsRealtime("alerts", region);
            List<Map<String, Object>> alerts = dataProcessor.processApiResponse(alertsJson);
            
            // Combine all data
            List<Map<String, Object>> allData = new ArrayList<>();
            allData.addAll(tripUpdates);
            allData.addAll(vehiclePositions);
            allData.addAll(alerts);
            
            // If station filter is provided, fetch departures for that station
            if (filters != null && filters.containsKey("station") && filters.get("station") != null) {
                String stationName = filters.get("station").toString();
                // Try to fetch departures (this might require stop ID lookup first)
                try {
                    String departuresJson = gtfsConnector.fetchGtfsDepartures(stationName, region);
                    List<Map<String, Object>> departures = dataProcessor.processApiResponse(departuresJson);
                    allData.addAll(departures);
                } catch (Exception e) {
                    System.err.println("Could not fetch departures for station: " + stationName + " - " + e.getMessage());
                }
            }
            
            // Apply filters if provided
            if (filters != null && !filters.isEmpty()) {
                allData = dataProcessor.filterData(allData, filters);
            }
            
            // Convert to RDF
            Model rdfModel = rdfMapper.mapToRdf(allData);
            
            // Store in SPARQL endpoint
            sparqlInterface.storeModel(rdfModel);
            
            System.out.println("Successfully stored " + allData.size() + " transport records");
            return allData.size();
            
        } catch (Exception e) {
            System.err.println("Error fetching and storing GTFS data: " + e.getMessage());
            e.printStackTrace();
            return 0;
        }
    }
    
    /**
     * Queries the knowledge graph for transport data
     * Works with both GTFS static data and real-time data
     * @param filters Filter criteria
     * @return List of transport data matching the filters
     */
    public List<Map<String, Object>> queryTransportData(Map<String, Object> filters) {
        try {
            List<Map<String, String>> sparqlResults;
            
            if (filters != null && filters.containsKey("station") && filters.get("station") != null) {
                String stationName = filters.get("station").toString();
                
                // Try comprehensive GTFS query first (works with static data)
                sparqlResults = sparqlInterface.queryGtfsDataByStation(stationName);
                
                // If still empty, try departures query
                if (sparqlResults.isEmpty()) {
                    sparqlResults = sparqlInterface.queryDeparturesByStation(stationName);
                }
                
                // If still empty, try stops query
                if (sparqlResults.isEmpty()) {
                    sparqlResults = sparqlInterface.queryStopsByStation(stationName);
                }
            } else {
                sparqlResults = sparqlInterface.queryAllDepartures();
            }
            
            // Convert SPARQL results to the format expected by the client
            List<Map<String, Object>> results = new ArrayList<>();
            for (Map<String, String> result : sparqlResults) {
                Map<String, Object> item = new HashMap<>();
                
                // Extract values, handling RDF literal formats
                String line = cleanRdfValue(result.get("line"));
                String type = cleanRdfValue(result.get("type"));
                String direction = cleanRdfValue(result.get("direction"));
                String stopName = cleanRdfValue(result.get("stopName"));
                String plannedTime = cleanRdfValue(result.get("plannedTime"));
                String actualTime = cleanRdfValue(result.get("actualTime"));
                String delay = cleanRdfValue(result.get("delay"));
                String platform = cleanRdfValue(result.get("platform"));
                String name = cleanRdfValue(result.get("name"));
                String latitude = cleanRdfValue(result.get("latitude"));
                String longitude = cleanRdfValue(result.get("longitude"));
                
                // Set values (use stopName as name if name is not available)
                item.put("line", line != null ? line : "");
                item.put("type", type != null ? type : "stop");
                item.put("direction", direction != null ? direction : "");
                item.put("stopName", stopName != null ? stopName : "");
                item.put("plannedTime", plannedTime != null ? plannedTime : "");
                item.put("actualTime", actualTime != null ? actualTime : "");
                item.put("delay", delay != null ? delay : "0");
                item.put("platform", platform != null ? platform : "");
                item.put("name", name != null ? name : stopName);
                
                // Extract coordinates if available
                // Handle RDF literal format: "value"^^<type> or just "value"
                String cleanLat = latitude;
                String cleanLon = longitude;
                
                if (cleanLat != null && cleanLat.contains("\"")) {
                    int start = cleanLat.indexOf("\"") + 1;
                    int end = cleanLat.indexOf("\"", start);
                    if (end > start) {
                        cleanLat = cleanLat.substring(start, end);
                    }
                }
                
                if (cleanLon != null && cleanLon.contains("\"")) {
                    int start = cleanLon.indexOf("\"") + 1;
                    int end = cleanLon.indexOf("\"", start);
                    if (end > start) {
                        cleanLon = cleanLon.substring(start, end);
                    }
                }
                
                if (cleanLat != null && cleanLon != null && !cleanLat.isEmpty() && !cleanLon.isEmpty()) {
                    try {
                        item.put("latitude", Double.parseDouble(cleanLat));
                        item.put("longitude", Double.parseDouble(cleanLon));
                    } catch (NumberFormatException e) {
                        // Ignore if coordinates are not numeric
                    }
                }
                
                // Only add items with at least a stop name
                if (stopName != null && !stopName.isEmpty()) {
                    results.add(item);
                }
            }
            
            return results;
            
        } catch (Exception e) {
            System.err.println("Error querying transport data: " + e.getMessage());
            e.printStackTrace();
            return new ArrayList<>();
        }
    }
    
    /**
     * Cleans RDF literal values (removes language tags, type annotations)
     */
    private String cleanRdfValue(String value) {
        if (value == null || value.isEmpty()) {
            return null;
        }
        
        // Handle RDFNode.toString() format which includes full URI or literal format
        // Examples: "value"^^<type>, "value"@lang, or just the value
        
        // Remove RDF literal formatting like "value"^^<type> or "value"@lang
        if (value.startsWith("\"") && value.contains("\"")) {
            int endQuote = value.indexOf("\"", 1);
            if (endQuote > 0) {
                value = value.substring(1, endQuote);
            }
        }
        
        // If it's a URI (starts with http://), return null (we don't want URIs as values)
        if (value.startsWith("http://")) {
            // Extract the last part of the URI if it's a resource ID
            int lastSlash = value.lastIndexOf("/");
            if (lastSlash >= 0 && lastSlash < value.length() - 1) {
                String id = value.substring(lastSlash + 1);
                // Only return if it looks like an ID (not a full path)
                if (!id.contains("/") && !id.contains("#")) {
                    return id;
                }
            }
            return null;
        }
        
        return value.trim().isEmpty() ? null : value.trim();
    }
    
    /**
     * Scheduled task to periodically fetch and update GTFS-RT real-time data
     * Runs every 10 seconds (matches GTFS-RT feed update frequency)
     */
    @Scheduled(fixedDelay = 10000) // 10 seconds
    public void scheduledRealtimeUpdate() {
        try {
            System.out.println("Scheduled GTFS-RT update triggered...");
            loadGtfsRealtimeData();
        } catch (Exception e) {
            System.err.println("Error in scheduled real-time update: " + e.getMessage());
            e.printStackTrace();
        }
    }
    
    /**
     * Loads GTFS-RT real-time data from the free feed
     * Downloads and processes the protobuf feed
     */
    public int loadGtfsRealtimeData() {
        try {
            System.out.println("Loading GTFS-RT real-time data from: " + Config.GTFS_RT_FREE_FEED_URL);
            
            // Use GtfsRealtimeLoader to download and process the feed
            com.transport.pipeline.GtfsRealtimeLoader loader = 
                new com.transport.pipeline.GtfsRealtimeLoader("http://transport.example.org/ontology");
            
            int processed = loader.loadRealtimeFeed(Config.GTFS_RT_FREE_FEED_URL);
            
            if (processed > 0) {
                // Get the RDF model and store it
                Model rdfModel = loader.getModel();
                if (rdfModel != null && !rdfModel.isEmpty()) {
                    sparqlInterface.storeModel(rdfModel);
                    System.out.println("Stored GTFS-RT real-time data in knowledge graph");
                }
            }
            
            return processed;
            
        } catch (Exception e) {
            System.err.println("Error loading GTFS-RT data: " + e.getMessage());
            e.printStackTrace();
            return 0;
        }
    }
    
    /**
     * Gets real-time data (vehicles, trip updates, alerts) for display
     * @return Map containing vehicles, tripUpdates, and alerts
     */
    public Map<String, Object> getRealtimeData() {
        try {
            com.transport.pipeline.GtfsRealtimeLoader loader = 
                new com.transport.pipeline.GtfsRealtimeLoader("http://transport.example.org/ontology");
            
            com.transport.pipeline.GtfsRealtimeParser.RealtimeData data = 
                loader.getParsedData(Config.GTFS_RT_FREE_FEED_URL);
            
            if (data == null) {
                return new HashMap<>();
            }
            
            Map<String, Object> result = new HashMap<>();
            result.put("vehicles", data.getVehicles());
            result.put("tripUpdates", data.getTripUpdates());
            result.put("alerts", data.getAlerts());
            result.put("timestamp", data.getTimestamp());
            result.put("version", data.getVersion());
            
            return result;
        } catch (Exception e) {
            System.err.println("Error getting real-time data: " + e.getMessage());
            e.printStackTrace();
            return new HashMap<>();
        }
    }
    
    // Cache for real-time vehicle data (updated every 10 seconds)
    private List<Map<String, Object>> cachedVehicles = new ArrayList<>();
    private long lastVehicleUpdate = 0;
    private static final long VEHICLE_CACHE_TTL_MS = 15000; // 15 seconds cache
    
    /**
     * Gets real-time vehicles for map display
     * Extracts vehicles from GTFS-RT feed (VehiclePositions and TripUpdates)
     * Uses caching to avoid downloading the large feed on every request
     * @return List of vehicle positions with coordinates
     */
    public List<Map<String, Object>> getRealtimeVehicles() {
        // Return cached data if still fresh
        long now = System.currentTimeMillis();
        if (cachedVehicles != null && !cachedVehicles.isEmpty() && 
            (now - lastVehicleUpdate) < VEHICLE_CACHE_TTL_MS) {
            System.out.println("Returning cached vehicle data (" + cachedVehicles.size() + " vehicles)");
            return new ArrayList<>(cachedVehicles);
        }
        
        try {
            System.out.println("Fetching real-time vehicle data from: " + Config.GTFS_RT_FREE_FEED_URL);
            
            com.transport.pipeline.GtfsRealtimeLoader loader = 
                new com.transport.pipeline.GtfsRealtimeLoader("http://transport.example.org/ontology");
            
            com.transport.pipeline.GtfsRealtimeParser.RealtimeData data = 
                loader.getParsedData(Config.GTFS_RT_FREE_FEED_URL);
            
            if (data == null) {
                System.out.println("WARNING: No real-time data received from feed");
                return new ArrayList<>();
            }
            
            System.out.println("Parsed real-time data: " + data.getTripUpdates().size() + " trip updates, " +
                             data.getVehicles().size() + " vehicle positions, " + data.getAlerts().size() + " alerts");
            
            List<Map<String, Object>> vehicles = new ArrayList<>();
            
            // First, get actual vehicle positions if available (best case)
            int vehiclePositionCount = 0;
            for (Map<String, Object> vehicle : data.getVehicles()) {
                Object lat = vehicle.get("latitude");
                Object lon = vehicle.get("longitude");
                
                if (lat != null && lon != null) {
                    try {
                        double latitude = lat instanceof Number ? ((Number) lat).doubleValue() : Double.parseDouble(lat.toString());
                        double longitude = lon instanceof Number ? ((Number) lon).doubleValue() : Double.parseDouble(lon.toString());
                        
                        if (latitude >= -90 && latitude <= 90 && longitude >= -180 && longitude <= 180) {
                            Map<String, Object> vehicleData = new HashMap<>(vehicle);
                            vehicleData.put("latitude", latitude);
                            vehicleData.put("longitude", longitude);
                            vehicles.add(vehicleData);
                            vehiclePositionCount++;
                        }
                    } catch (NumberFormatException e) {
                        // Skip invalid coordinates
                    }
                }
            }
            
            System.out.println("Extracted " + vehiclePositionCount + " vehicles with position data");
            
            // If we have vehicle positions, use them. Otherwise, try to extract from TripUpdates
            if (vehicles.isEmpty() && !data.getTripUpdates().isEmpty()) {
                System.out.println("No vehicle positions found, extracting from " + data.getTripUpdates().size() + " trip updates...");
                
                // Get stop coordinates for trip updates
                // Use the current stop from each trip update (where the train currently is)
                int tripUpdateCount = 0;
                for (Map<String, Object> tripUpdate : data.getTripUpdates()) {
                    @SuppressWarnings("unchecked")
                    List<Map<String, Object>> stopTimeUpdates = 
                        (List<Map<String, Object>>) tripUpdate.get("stopTimeUpdates");
                    
                    if (stopTimeUpdates != null && !stopTimeUpdates.isEmpty()) {
                        // Find the current stop (the one the train is at or approaching)
                        // Usually the first stop in the list is the current/next stop
                        Map<String, Object> currentStop = stopTimeUpdates.get(0);
                        String stopId = (String) currentStop.get("stopId");
                        
                        if (stopId != null && !stopId.isEmpty()) {
                            // Query stop coordinates from static GTFS data
                            List<Map<String, String>> stopData = sparqlInterface.queryStopsByStopId(stopId);
                            
                            if (stopData != null && !stopData.isEmpty()) {
                                for (Map<String, String> stop : stopData) {
                                    String stopIdFromQuery = cleanRdfValue(stop.get("stopId"));
                                    if (stopId.equals(stopIdFromQuery)) {
                                        String latStr = cleanRdfValue(stop.get("latitude"));
                                        String lonStr = cleanRdfValue(stop.get("longitude"));
                                        
                                        if (latStr != null && lonStr != null && !latStr.isEmpty() && !lonStr.isEmpty()) {
                                            try {
                                                double lat = Double.parseDouble(latStr);
                                                double lon = Double.parseDouble(lonStr);
                                                
                                                // Only add if coordinates are valid
                                                if (lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180) {
                                                    Map<String, Object> vehicleMarker = new HashMap<>();
                                                    vehicleMarker.put("latitude", lat);
                                                    vehicleMarker.put("longitude", lon);
                                                    vehicleMarker.put("routeId", tripUpdate.get("routeId"));
                                                    vehicleMarker.put("tripId", tripUpdate.get("tripId"));
                                                    vehicleMarker.put("type", "Train");
                                                    vehicleMarker.put("stopId", stopId);
                                                    vehicleMarker.put("currentStatus", "IN_TRANSIT_TO");
                                                    
                                                    // Add vehicle label if available
                                                    if (tripUpdate.containsKey("vehicleLabel")) {
                                                        vehicleMarker.put("vehicleLabel", tripUpdate.get("vehicleLabel"));
                                                    }
                                                    
                                                    vehicles.add(vehicleMarker);
                                                    tripUpdateCount++;
                                                    break; // Only add one per trip update
                                                }
                                            } catch (NumberFormatException e) {
                                                // Skip invalid coordinates
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
                
                System.out.println("Extracted " + tripUpdateCount + " vehicle markers from trip updates");
            }
            
            System.out.println("Total vehicles to display on map: " + vehicles.size());
            
            // Update cache
            cachedVehicles = new ArrayList<>(vehicles);
            lastVehicleUpdate = now;
            
            return vehicles;
        } catch (Exception e) {
            System.err.println("ERROR getting real-time vehicles: " + e.getMessage());
            e.printStackTrace();
            
            // Return cached data if available, even if stale
            if (!cachedVehicles.isEmpty()) {
                System.out.println("Returning stale cached data due to error");
                return new ArrayList<>(cachedVehicles);
            }
            
            return new ArrayList<>();
        }
    }
    
    /**
     * Gets real-time trip updates for a specific stop
     * @param stopId GTFS stop ID
     * @return List of trip updates affecting this stop
     */
    public List<Map<String, Object>> getRealtimeTripUpdatesForStop(String stopId) {
        try {
            com.transport.pipeline.GtfsRealtimeLoader loader = 
                new com.transport.pipeline.GtfsRealtimeLoader("http://transport.example.org/ontology");
            
            com.transport.pipeline.GtfsRealtimeParser.RealtimeData data = 
                loader.getParsedData(Config.GTFS_RT_FREE_FEED_URL);
            
            if (data == null) {
                return new ArrayList<>();
            }
            
            List<Map<String, Object>> updates = new ArrayList<>();
            for (Map<String, Object> tripUpdate : data.getTripUpdates()) {
                @SuppressWarnings("unchecked")
                List<Map<String, Object>> stopTimeUpdates = 
                    (List<Map<String, Object>>) tripUpdate.get("stopTimeUpdates");
                
                if (stopTimeUpdates != null) {
                    for (Map<String, Object> stopUpdate : stopTimeUpdates) {
                        if (stopId.equals(stopUpdate.get("stopId"))) {
                            // Add trip info to the stop update
                            Map<String, Object> update = new HashMap<>(stopUpdate);
                            update.put("tripId", tripUpdate.get("tripId"));
                            update.put("routeId", tripUpdate.get("routeId"));
                            update.put("vehicleId", tripUpdate.get("vehicleId"));
                            updates.add(update);
                        }
                    }
                }
            }
            
            return updates;
        } catch (Exception e) {
            System.err.println("Error getting trip updates for stop: " + e.getMessage());
            e.printStackTrace();
            return new ArrayList<>();
        }
    }
    
    /**
     * Scheduled task to periodically fetch and update transport data
     * DISABLED: Only works with live APIs. Use static GTFS data loading instead.
     * Runs every minute (configurable via Config.API_POLLING_INTERVAL_MS)
     */
    // @Scheduled(fixedDelayString = "${transport.polling.interval-ms:60000}")
    public void scheduledDataUpdate() {
        // Disabled - use static GTFS data loading instead
        // System.out.println("Scheduled data update triggered...");
        // Map<String, Object> filters = new HashMap<>();
        // filters.put("region", currentRegion);
        // fetchAndStoreGtfsData(filters);
    }
    
    /**
     * Loads GTFS static data from CSV files into the knowledge graph
     * @param gtfsDirectory Path to directory containing GTFS files
     * @return Statistics about loaded data
     */
    public Map<String, Object> loadGtfsStaticData(String gtfsDirectory) {
        try {
            System.out.println("Loading GTFS static data from: " + gtfsDirectory);
            
            // Convert relative path to absolute if needed
            java.io.File dir = new java.io.File(gtfsDirectory);
            if (!dir.isAbsolute()) {
                dir = new java.io.File(System.getProperty("user.dir"), gtfsDirectory);
            }
            String absolutePath = dir.getAbsolutePath();
            System.out.println("Using GTFS directory: " + absolutePath);
            
            if (!dir.exists() || !dir.isDirectory()) {
                throw new IOException("GTFS directory does not exist: " + absolutePath);
            }
            
            // Check if required files exist
            java.io.File stopsFile = new java.io.File(dir, "stops.txt");
            if (!stopsFile.exists()) {
                throw new IOException("Required file not found: stops.txt in " + absolutePath);
            }
            
            com.transport.pipeline.GtfsLoader loader = new com.transport.pipeline.GtfsLoader(
                "http://transport.example.org/ontology"
            );
            
            // Load data in smaller chunks to avoid memory issues
            // Load stops first and store
            System.out.println("Loading stops...");
            Model stopsModel = org.apache.jena.rdf.model.ModelFactory.createDefaultModel();
            stopsModel.setNsPrefix("transport", "http://transport.example.org/ontology#");
            stopsModel.setNsPrefix("rdf", "http://www.w3.org/1999/02/22-rdf-syntax-ns#");
            
            // We'll load and store incrementally
            Model model = loader.loadGtfsData(absolutePath);
            
            if (model.isEmpty()) {
                throw new IOException("No data loaded from GTFS files");
            }
            
            System.out.println("Model loaded with " + model.size() + " statements. Storing in SPARQL...");
            
            // Store in SPARQL endpoint (will handle batching internally)
            sparqlInterface.storeModel(model);
            
            Map<String, Integer> stats = loader.getStatistics();
            Map<String, Object> result = new HashMap<>();
            result.put("status", "success");
            result.put("message", "GTFS static data loaded successfully");
            result.put("statistics", stats);
            result.put("statements", model.size());
            
            System.out.println("Successfully loaded GTFS static data: " + stats);
            return result;
            
        } catch (OutOfMemoryError e) {
            System.err.println("Out of memory error. Try increasing JVM heap size: -Xmx4g");
            e.printStackTrace();
            Map<String, Object> result = new HashMap<>();
            result.put("status", "error");
            result.put("message", "Out of memory. Dataset is too large. Try increasing JVM heap size or reducing sample rate.");
            result.put("errorType", "OutOfMemoryError");
            return result;
        } catch (Exception e) {
            System.err.println("Error loading GTFS static data: " + e.getMessage());
            e.printStackTrace();
            Map<String, Object> result = new HashMap<>();
            result.put("status", "error");
            result.put("message", "Error loading GTFS data: " + e.getMessage());
            result.put("errorType", e.getClass().getSimpleName());
            return result;
        }
    }
    
    /**
     * Gets station name suggestions for autocomplete
     * @param query Partial station name query
     * @return List of station name suggestions
     */
    public List<Map<String, Object>> getStationSuggestions(String query) {
        try {
            if (query == null || query.trim().isEmpty()) {
                return new ArrayList<>();
            }
            
            // Normalize query for better matching
            String normalizedQuery = normalizeStationName(query);
            List<Map<String, String>> sparqlResults = sparqlInterface.queryStationSuggestions(normalizedQuery);
            
            // Convert to expected format
            List<Map<String, Object>> suggestions = new ArrayList<>();
            for (Map<String, String> result : sparqlResults) {
                Map<String, Object> suggestion = new HashMap<>();
                String stopName = cleanRdfValue(result.get("stopName"));
                String stopId = cleanRdfValue(result.get("stopId"));
                String latitude = cleanRdfValue(result.get("latitude"));
                String longitude = cleanRdfValue(result.get("longitude"));
                
                suggestion.put("name", stopName);
                suggestion.put("stopId", stopId);
                
                if (latitude != null && longitude != null) {
                    try {
                        suggestion.put("latitude", Double.parseDouble(latitude));
                        suggestion.put("longitude", Double.parseDouble(longitude));
                    } catch (NumberFormatException e) {
                        // Ignore
                    }
                }
                
                suggestions.add(suggestion);
            }
            
            // If no results from SPARQL, provide fallback suggestions
            // This helps users test the autocomplete even without loaded GTFS data
            // Use original query (not normalized) for fallback matching
            if (suggestions.isEmpty() && query != null && query.trim().length() >= 2) {
                suggestions = getFallbackStationSuggestions(query.trim());
            }
            
            return suggestions;
        } catch (Exception e) {
            System.err.println("Error getting station suggestions: " + e.getMessage());
            e.printStackTrace();
            // Return fallback on error
            return getFallbackStationSuggestions(query);
        }
    }
    
    /**
     * Provides fallback station suggestions when no GTFS data is loaded
     * Common German train stations for testing
     */
    private List<Map<String, Object>> getFallbackStationSuggestions(String query) {
        List<Map<String, Object>> fallback = new ArrayList<>();
        String queryLower = query.toLowerCase();
        
        // Common German train stations
        String[] stations = {
            "Berlin Hauptbahnhof", "Berlin Hbf", "Berlin Ostbahnhof", "Berlin Südkreuz",
            "München Hauptbahnhof", "München Hbf", "München Ost",
            "Hamburg Hauptbahnhof", "Hamburg Hbf", "Hamburg-Altona",
            "Frankfurt am Main Hauptbahnhof", "Frankfurt Hbf", "Frankfurt Flughafen",
            "Köln Hauptbahnhof", "Köln Hbf", "Köln Messe/Deutz",
            "Stuttgart Hauptbahnhof", "Stuttgart Hbf",
            "Düsseldorf Hauptbahnhof", "Düsseldorf Hbf",
            "Dortmund Hauptbahnhof", "Dortmund Hbf",
            "Essen Hauptbahnhof", "Essen Hbf",
            "Leipzig Hauptbahnhof", "Leipzig Hbf",
            "Nürnberg Hauptbahnhof", "Nürnberg Hbf",
            "Dresden Hauptbahnhof", "Dresden Hbf",
            "Hannover Hauptbahnhof", "Hannover Hbf",
            "Bremen Hauptbahnhof", "Bremen Hbf"
        };
        
        for (String station : stations) {
            if (station.toLowerCase().contains(queryLower)) {
                Map<String, Object> suggestion = new HashMap<>();
                suggestion.put("name", station);
                suggestion.put("stopId", "fallback_" + station.replaceAll("\\s+", "_").toLowerCase());
                
                // Add approximate coordinates for major cities
                if (station.contains("Berlin")) {
                    suggestion.put("latitude", 52.5200);
                    suggestion.put("longitude", 13.4050);
                } else if (station.contains("München")) {
                    suggestion.put("latitude", 48.1351);
                    suggestion.put("longitude", 11.5820);
                } else if (station.contains("Hamburg")) {
                    suggestion.put("latitude", 53.5511);
                    suggestion.put("longitude", 9.9937);
                } else if (station.contains("Frankfurt")) {
                    suggestion.put("latitude", 50.1109);
                    suggestion.put("longitude", 8.6821);
                } else if (station.contains("Köln")) {
                    suggestion.put("latitude", 50.9375);
                    suggestion.put("longitude", 6.9603);
                } else if (station.contains("Stuttgart")) {
                    suggestion.put("latitude", 48.7758);
                    suggestion.put("longitude", 9.1829);
                } else if (station.contains("Düsseldorf")) {
                    suggestion.put("latitude", 51.2277);
                    suggestion.put("longitude", 6.7735);
                } else if (station.contains("Dortmund")) {
                    suggestion.put("latitude", 51.5136);
                    suggestion.put("longitude", 7.4653);
                } else if (station.contains("Essen")) {
                    suggestion.put("latitude", 51.4556);
                    suggestion.put("longitude", 7.0116);
                } else if (station.contains("Leipzig")) {
                    suggestion.put("latitude", 51.3397);
                    suggestion.put("longitude", 12.3731);
                } else if (station.contains("Nürnberg")) {
                    suggestion.put("latitude", 49.4521);
                    suggestion.put("longitude", 11.0767);
                } else if (station.contains("Dresden")) {
                    suggestion.put("latitude", 51.0504);
                    suggestion.put("longitude", 13.7373);
                } else if (station.contains("Hannover")) {
                    suggestion.put("latitude", 52.3759);
                    suggestion.put("longitude", 9.7320);
                } else if (station.contains("Bremen")) {
                    suggestion.put("latitude", 53.0793);
                    suggestion.put("longitude", 8.8017);
                }
                
                fallback.add(suggestion);
                
                // Limit to 10 suggestions
                if (fallback.size() >= 10) {
                    break;
                }
            }
        }
        
        return fallback;
    }
    
    /**
     * Normalizes station name for fuzzy matching
     * Handles variations like "München HBF" -> matches "München Hbf", "München Hauptbahnhof", etc.
     */
    private String normalizeStationName(String stationName) {
        if (stationName == null) return "";
        
        String normalized = stationName.trim();
        
        // Normalize common abbreviations
        normalized = normalized.replaceAll("(?i)\\bHBF\\b", "Hauptbahnhof");
        normalized = normalized.replaceAll("(?i)\\bHbf\\b", "Hauptbahnhof");
        normalized = normalized.replaceAll("(?i)\\bH\\s*B\\s*F\\b", "Hauptbahnhof");
        normalized = normalized.replaceAll("(?i)\\bHauptbahnhof\\b", "Hauptbahnhof");
        
        // Remove special characters for matching
        normalized = normalized.replaceAll("[^a-zA-Z0-9äöüÄÖÜß\\s]", "");
        
        // Normalize whitespace
        normalized = normalized.replaceAll("\\s+", " ").trim();
        
        return normalized.toLowerCase();
    }
    
    /**
     * Gets departures for a specific station (for departures panel)
     * Now supports fuzzy matching for station name variations
     * @param stationName Station name (can be partial or variation)
     * @return List of departures with platform, direction, time
     */
    public List<Map<String, Object>> getDeparturesForStation(String stationName) {
        try {
            // Use normalized name for better matching
            String normalizedName = normalizeStationName(stationName);
            List<Map<String, String>> sparqlResults = sparqlInterface.queryDeparturesForStation(normalizedName);
            
            // Convert to expected format
            List<Map<String, Object>> departures = new ArrayList<>();
            for (Map<String, String> result : sparqlResults) {
                Map<String, Object> departure = new HashMap<>();
                
                String line = cleanRdfValue(result.get("line"));
                String routeId = cleanRdfValue(result.get("routeId"));
                String tripId = cleanRdfValue(result.get("tripId"));
                
                // Use route ID as line if line is not available
                if ((line == null || line.isEmpty()) && routeId != null) {
                    line = routeId;
                }
                
                departure.put("line", line != null ? line : "N/A");
                departure.put("type", cleanRdfValue(result.get("type")));
                departure.put("direction", cleanRdfValue(result.get("direction")));
                
                // Parse departure time (GTFS format: HH:MM:SS)
                String departureTime = cleanRdfValue(result.get("departureTime"));
                if (departureTime != null && departureTime.length() >= 5) {
                    departure.put("plannedTime", departureTime.substring(0, 5)); // HH:MM
                    departure.put("actualTime", departureTime.substring(0, 5));
                } else {
                    departure.put("plannedTime", "N/A");
                    departure.put("actualTime", "N/A");
                }
                
                departure.put("platform", "N/A"); // Platform not in stop_times
                departure.put("delay", "0");
                departure.put("stopName", cleanRdfValue(result.get("stopName")));
                departure.put("stopId", cleanRdfValue(result.get("stopId")));
                departure.put("tripId", tripId);
                departure.put("routeId", routeId);
                
                departures.add(departure);
            }
            
            return departures;
        } catch (Exception e) {
            System.err.println("Error getting departures: " + e.getMessage());
            e.printStackTrace();
            return new ArrayList<>();
        }
    }
    
    /**
     * Sets the current region for data fetching
     * @param region Region identifier (e.g., "bavaria", "baden-wuerttemberg")
     */
    public void setRegion(String region) {
        this.currentRegion = region;
    }
    
    /**
     * Cleanup resources
     */
    public void cleanup() {
        try {
            if (gtfsConnector != null) {
                gtfsConnector.close();
            }
            if (sparqlInterface != null) {
                sparqlInterface.close();
            }
        } catch (IOException e) {
            System.err.println("Error during cleanup: " + e.getMessage());
        }
    }
}

