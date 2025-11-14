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
    
    /**
     * Gets real-time vehicles for map display
     * @return List of vehicle positions with coordinates
     */
    public List<Map<String, Object>> getRealtimeVehicles() {
        try {
            com.transport.pipeline.GtfsRealtimeLoader loader = 
                new com.transport.pipeline.GtfsRealtimeLoader("http://transport.example.org/ontology");
            
            com.transport.pipeline.GtfsRealtimeParser.RealtimeData data = 
                loader.getParsedData(Config.GTFS_RT_FREE_FEED_URL);
            
            if (data == null) {
                return new ArrayList<>();
            }
            
            List<Map<String, Object>> vehicles = new ArrayList<>();
            
            // First, get actual vehicle positions if available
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
                        }
                    } catch (NumberFormatException e) {
                        // Skip invalid coordinates
                    }
                }
            }
            
            // If no vehicle positions, create markers from trip updates using stop locations
            if (vehicles.isEmpty() && !data.getTripUpdates().isEmpty()) {
                // Get stop coordinates for trip updates
                for (Map<String, Object> tripUpdate : data.getTripUpdates()) {
                    @SuppressWarnings("unchecked")
                    List<Map<String, Object>> stopTimeUpdates = 
                        (List<Map<String, Object>>) tripUpdate.get("stopTimeUpdates");
                    
                    if (stopTimeUpdates != null && !stopTimeUpdates.isEmpty()) {
                        // Use the first stop in the update
                        Map<String, Object> firstStop = stopTimeUpdates.get(0);
                        String stopId = (String) firstStop.get("stopId");
                        
                        if (stopId != null) {
                            // Query stop coordinates from static GTFS data
                            List<Map<String, String>> stopData = sparqlInterface.queryStopsByStation(stopId);
                            for (Map<String, String> stop : stopData) {
                                String stopIdFromQuery = cleanRdfValue(stop.get("stopId"));
                                if (stopId.equals(stopIdFromQuery)) {
                                    String latStr = cleanRdfValue(stop.get("latitude"));
                                    String lonStr = cleanRdfValue(stop.get("longitude"));
                                    
                                    if (latStr != null && lonStr != null) {
                                        try {
                                            double lat = Double.parseDouble(latStr);
                                            double lon = Double.parseDouble(lonStr);
                                            
                                            Map<String, Object> vehicleMarker = new HashMap<>();
                                            vehicleMarker.put("latitude", lat);
                                            vehicleMarker.put("longitude", lon);
                                            vehicleMarker.put("routeId", tripUpdate.get("routeId"));
                                            vehicleMarker.put("tripId", tripUpdate.get("tripId"));
                                            vehicleMarker.put("type", "TripUpdate");
                                            vehicleMarker.put("stopId", stopId);
                                            
                                            vehicles.add(vehicleMarker);
                                            break; // Only add one per trip update
                                        } catch (NumberFormatException e) {
                                            // Skip
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
            
            System.out.println("Returning " + vehicles.size() + " vehicle markers for map");
            return vehicles;
        } catch (Exception e) {
            System.err.println("Error getting real-time vehicles: " + e.getMessage());
            e.printStackTrace();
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
            
            List<Map<String, String>> sparqlResults = sparqlInterface.queryStationSuggestions(query.trim());
            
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
            
            return suggestions;
        } catch (Exception e) {
            System.err.println("Error getting station suggestions: " + e.getMessage());
            e.printStackTrace();
            return new ArrayList<>();
        }
    }
    
    /**
     * Gets departures for a specific station (for departures panel)
     * @param stationName Exact station name
     * @return List of departures with platform, direction, time
     */
    public List<Map<String, Object>> getDeparturesForStation(String stationName) {
        try {
            List<Map<String, String>> sparqlResults = sparqlInterface.queryDeparturesForStation(stationName);
            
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

