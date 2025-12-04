package com.transport.pipeline;

import org.apache.jena.rdf.model.Model;
import org.apache.jena.rdf.model.ModelFactory;
import org.apache.jena.rdf.model.Resource;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.*;

/**
 * GTFS Loader
 * Parses GTFS static data files (CSV format) and loads them into the knowledge graph.
 * Handles large files efficiently using streaming.
 */
public class GtfsLoader {
    
    private final String baseUri;
    private final Model model;
    
    // Counters for statistics
    private int stopsLoaded = 0;
    private int routesLoaded = 0;
    private int tripsLoaded = 0;
    private int stopTimesLoaded = 0;
    
    public GtfsLoader(String baseUri) {
        this.baseUri = baseUri;
        this.model = ModelFactory.createDefaultModel();
        
        // Set up namespaces
        String ns = baseUri + "#";
        model.setNsPrefix("transport", ns);
        model.setNsPrefix("rdf", "http://www.w3.org/1999/02/22-rdf-syntax-ns#");
        model.setNsPrefix("rdfs", "http://www.w3.org/2000/01/rdf-schema#");
    }
    
    /**
     * Loads all GTFS data from a directory
     * @param gtfsDirectory Path to directory containing GTFS files
     * @return Model containing all loaded RDF data
     */
    public Model loadGtfsData(String gtfsDirectory) throws IOException {
        Path dir = Paths.get(gtfsDirectory);
        
        System.out.println("Loading GTFS data from: " + gtfsDirectory);
        
        // Load in order: stops, routes, trips, stop_times
        loadStops(dir.resolve("stops.txt"));
        loadRoutes(dir.resolve("routes.txt"));
        loadTrips(dir.resolve("trips.txt"));
        loadStopTimes(dir.resolve("stop_times.txt"));
        
        System.out.println("GTFS loading complete:");
        System.out.println("  Stops: " + stopsLoaded);
        System.out.println("  Routes: " + routesLoaded);
        System.out.println("  Trips: " + tripsLoaded);
        System.out.println("  Stop Times: " + stopTimesLoaded);
        
        return model;
    }
    
    /**
     * Loads stops from stops.txt
     */
    private void loadStops(Path stopsFile) throws IOException {
        if (!Files.exists(stopsFile)) {
            System.out.println("Warning: stops.txt not found");
            return;
        }
        
        System.out.println("Loading stops from " + stopsFile + "...");
        
        try (BufferedReader reader = Files.newBufferedReader(stopsFile, StandardCharsets.UTF_8)) {
            String header = reader.readLine();
            if (header == null) return;
            
            String[] headers = parseCsvLine(header);
            int stopIdIdx = findIndex(headers, "stop_id");
            int stopNameIdx = findIndex(headers, "stop_name");
            int stopLatIdx = findIndex(headers, "stop_lat");
            int stopLonIdx = findIndex(headers, "stop_lon");
            int locationTypeIdx = findIndex(headers, "location_type");
            int parentStationIdx = findIndex(headers, "parent_station");
            
            String line;
            int batchCount = 0;
            while ((line = reader.readLine()) != null) {
                String[] values = parseCsvLine(line);
                if (values.length <= stopIdIdx) continue;
                
                String stopId = cleanValue(values[stopIdIdx]);
                if (stopId == null || stopId.isEmpty()) continue;
                
                // Only load stops (location_type = 0 or empty), skip stations (location_type = 1)
                String locationType = locationTypeIdx >= 0 ? cleanValue(values[locationTypeIdx]) : "0";
                if ("1".equals(locationType)) continue; // Skip parent stations
                
                Resource stop = model.createResource(baseUri + "/stop/" + stopId);
                stop.addProperty(model.createProperty(baseUri + "#hasStopId"), stopId);
                
                if (stopNameIdx >= 0 && values.length > stopNameIdx) {
                    String stopName = cleanValue(values[stopNameIdx]);
                    if (stopName != null && !stopName.isEmpty()) {
                        stop.addProperty(model.createProperty(baseUri + "#hasStopName"), stopName);
                    }
                }
                
                if (stopLatIdx >= 0 && values.length > stopLatIdx) {
                    String lat = cleanValue(values[stopLatIdx]);
                    if (lat != null && !lat.isEmpty()) {
                        try {
                            stop.addProperty(model.createProperty(baseUri + "#hasLatitude"), 
                                model.createTypedLiteral(Double.parseDouble(lat)));
                        } catch (NumberFormatException e) {
                            // Ignore invalid coordinates
                        }
                    }
                }
                
                if (stopLonIdx >= 0 && values.length > stopLonIdx) {
                    String lon = cleanValue(values[stopLonIdx]);
                    if (lon != null && !lon.isEmpty()) {
                        try {
                            stop.addProperty(model.createProperty(baseUri + "#hasLongitude"), 
                                model.createTypedLiteral(Double.parseDouble(lon)));
                        } catch (NumberFormatException e) {
                            // Ignore invalid coordinates
                        }
                    }
                }
                
                stop.addProperty(model.createProperty("http://www.w3.org/1999/02/22-rdf-syntax-ns#type"),
                    model.createResource(baseUri + "#TransportStop"));
                
                stopsLoaded++;
                batchCount++;
                
                // Progress indicator
                if (batchCount % 10000 == 0) {
                    System.out.println("  Loaded " + batchCount + " stops...");
                }
            }
        }
        
        System.out.println("Loaded " + stopsLoaded + " stops");
    }
    
    /**
     * Loads routes from routes.txt
     */
    private void loadRoutes(Path routesFile) throws IOException {
        if (!Files.exists(routesFile)) {
            System.out.println("Warning: routes.txt not found");
            return;
        }
        
        System.out.println("Loading routes from " + routesFile + "...");
        
        try (BufferedReader reader = Files.newBufferedReader(routesFile, StandardCharsets.UTF_8)) {
            String header = reader.readLine();
            if (header == null) return;
            
            String[] headers = parseCsvLine(header);
            int routeIdIdx = findIndex(headers, "route_id");
            int routeShortNameIdx = findIndex(headers, "route_short_name");
            int routeLongNameIdx = findIndex(headers, "route_long_name");
            int routeTypeIdx = findIndex(headers, "route_type");
            
            String line;
            int batchCount = 0;
            while ((line = reader.readLine()) != null) {
                String[] values = parseCsvLine(line);
                if (values.length <= routeIdIdx) continue;
                
                String routeId = cleanValue(values[routeIdIdx]);
                if (routeId == null || routeId.isEmpty()) continue;
                
                Resource route = model.createResource(baseUri + "/route/" + routeId);
                route.addProperty(model.createProperty(baseUri + "#hasLine"), routeId);
                
                if (routeShortNameIdx >= 0 && values.length > routeShortNameIdx) {
                    String shortName = cleanValue(values[routeShortNameIdx]);
                    if (shortName != null && !shortName.isEmpty()) {
                        route.addProperty(model.createProperty(baseUri + "#hasName"), shortName);
                    }
                }
                
                if (routeLongNameIdx >= 0 && values.length > routeLongNameIdx) {
                    String longName = cleanValue(values[routeLongNameIdx]);
                    if (longName != null && !longName.isEmpty()) {
                        route.addProperty(model.createProperty(baseUri + "#hasName"), longName);
                    }
                }
                
                if (routeTypeIdx >= 0 && values.length > routeTypeIdx) {
                    String routeType = cleanValue(values[routeTypeIdx]);
                    if (routeType != null && !routeType.isEmpty()) {
                        // Map GTFS route_type to transport type
                        String transportType = mapRouteType(routeType);
                        route.addProperty(model.createProperty(baseUri + "#hasType"), transportType);
                    }
                }
                
                route.addProperty(model.createProperty("http://www.w3.org/1999/02/22-rdf-syntax-ns#type"),
                    model.createResource(baseUri + "#TransportLine"));
                
                routesLoaded++;
                batchCount++;
                
                if (batchCount % 1000 == 0) {
                    System.out.println("  Loaded " + batchCount + " routes...");
                }
            }
        }
        
        System.out.println("Loaded " + routesLoaded + " routes");
    }
    
    /**
     * Loads trips from trips.txt
     */
    private void loadTrips(Path tripsFile) throws IOException {
        if (!Files.exists(tripsFile)) {
            System.out.println("Warning: trips.txt not found");
            return;
        }
        
        System.out.println("Loading trips from " + tripsFile + "...");
        
        try (BufferedReader reader = Files.newBufferedReader(tripsFile, StandardCharsets.UTF_8)) {
            String header = reader.readLine();
            if (header == null) return;
            
            String[] headers = parseCsvLine(header);
            int tripIdIdx = findIndex(headers, "trip_id");
            int routeIdIdx = findIndex(headers, "route_id");
            
            String line;
            int batchCount = 0;
            Map<String, String> tripToRoute = new HashMap<>();
            
            while ((line = reader.readLine()) != null) {
                String[] values = parseCsvLine(line);
                if (values.length <= tripIdIdx || values.length <= routeIdIdx) continue;
                
                String tripId = cleanValue(values[tripIdIdx]);
                String routeId = cleanValue(values[routeIdIdx]);
                
                if (tripId != null && routeId != null) {
                    tripToRoute.put(tripId, routeId);
                }
                
                tripsLoaded++;
                batchCount++;
                
                if (batchCount % 100000 == 0) {
                    System.out.println("  Processed " + batchCount + " trips...");
                }
            }
            
            // Store trip-route mappings in model
            for (Map.Entry<String, String> entry : tripToRoute.entrySet()) {
                Resource trip = model.createResource(baseUri + "/trip/" + entry.getKey());
                trip.addProperty(model.createProperty("http://www.w3.org/1999/02/22-rdf-syntax-ns#type"),
                    model.createResource(baseUri + "#TransportTrip"));
                trip.addProperty(model.createProperty(baseUri + "#hasTripId"), entry.getKey());
                trip.addProperty(model.createProperty(baseUri + "#hasRouteId"), entry.getValue());
            }
        }
        
        System.out.println("Loaded " + tripsLoaded + " trips");
    }
    
    /**
     * Loads stop_times from stop_times.txt (sampled for performance)
     * Note: This file is huge (1.1GB), so we sample it heavily
     */
    private void loadStopTimes(Path stopTimesFile) throws IOException {
        if (!Files.exists(stopTimesFile)) {
            System.out.println("Warning: stop_times.txt not found");
            return;
        }
        
        System.out.println("Loading stop_times from " + stopTimesFile + " (sampling for performance)...");
        
        try (BufferedReader reader = Files.newBufferedReader(stopTimesFile, StandardCharsets.UTF_8)) {
            String header = reader.readLine();
            if (header == null) return;
            
            String[] headers = parseCsvLine(header);
            int tripIdIdx = findIndex(headers, "trip_id");
            int stopIdIdx = findIndex(headers, "stop_id");
            int arrivalTimeIdx = findIndex(headers, "arrival_time");
            int departureTimeIdx = findIndex(headers, "departure_time");
            int stopSequenceIdx = findIndex(headers, "stop_sequence");
            
            String line;
            int batchCount = 0;
            int sampleRate = 1000; // Load every 1000th record to manage size and memory
            
            while ((line = reader.readLine()) != null) {
                if (batchCount % sampleRate != 0) {
                    batchCount++;
                    continue;
                }
                
                String[] values = parseCsvLine(line);
                if (values.length <= tripIdIdx || values.length <= stopIdIdx) {
                    batchCount++;
                    continue;
                }
                
                String tripId = cleanValue(values[tripIdIdx]);
                String stopId = cleanValue(values[stopIdIdx]);
                
                if (tripId == null || stopId == null) {
                    batchCount++;
                    continue;
                }
                
                // Create departure resource
                String departureId = tripId + "_" + stopId + "_" + batchCount;
                Resource departure = model.createResource(baseUri + "/departure/" + departureId);
                
                departure.addProperty(model.createProperty("http://www.w3.org/1999/02/22-rdf-syntax-ns#type"),
                    model.createResource(baseUri + "#TransportDeparture"));
                
                // Link to stop
                Resource stop = model.createResource(baseUri + "/stop/" + stopId);
                departure.addProperty(model.createProperty(baseUri + "#hasStopId"), stopId);
                
                // Link to trip
                Resource trip = model.createResource(baseUri + "/trip/" + tripId);
                departure.addProperty(model.createProperty(baseUri + "#hasTripId"), tripId);
                departure.addProperty(model.createProperty(baseUri + "#hasLine"), trip);
                
                if (arrivalTimeIdx >= 0 && values.length > arrivalTimeIdx) {
                    String arrivalTime = cleanValue(values[arrivalTimeIdx]);
                    if (arrivalTime != null && !arrivalTime.isEmpty()) {
                        departure.addProperty(model.createProperty(baseUri + "#hasActualTime"), arrivalTime);
                    }
                }
                
                if (departureTimeIdx >= 0 && values.length > departureTimeIdx) {
                    String departureTime = cleanValue(values[departureTimeIdx]);
                    if (departureTime != null && !departureTime.isEmpty()) {
                        departure.addProperty(model.createProperty(baseUri + "#hasPlannedTime"), departureTime);
                    }
                }
                
                stopTimesLoaded++;
                batchCount++;
                
                if (batchCount % 100000 == 0) {
                    System.out.println("  Processed " + batchCount + " stop times (sampled)...");
                }
            }
        }
        
        System.out.println("Loaded " + stopTimesLoaded + " stop times (sampled)");
    }
    
    /**
     * Maps GTFS route_type to transport type string
     */
    private String mapRouteType(String routeType) {
        switch (routeType) {
            case "0": return "tram";
            case "1": return "subway";
            case "2": return "rail";
            case "3": return "bus";
            case "4": return "ferry";
            case "5": return "cable_car";
            case "6": return "gondola";
            case "7": return "funicular";
            default: return "unknown";
        }
    }
    
    /**
     * Parses a CSV line, handling quoted values
     */
    private String[] parseCsvLine(String line) {
        List<String> values = new ArrayList<>();
        boolean inQuotes = false;
        StringBuilder current = new StringBuilder();
        
        for (char c : line.toCharArray()) {
            if (c == '"') {
                inQuotes = !inQuotes;
            } else if (c == ',' && !inQuotes) {
                values.add(current.toString());
                current = new StringBuilder();
            } else {
                current.append(c);
            }
        }
        values.add(current.toString());
        
        return values.toArray(new String[0]);
    }
    
    /**
     * Cleans a CSV value (removes quotes and trims)
     */
    private String cleanValue(String value) {
        if (value == null) return null;
        value = value.trim();
        if (value.startsWith("'") && value.endsWith("'")) {
            value = value.substring(1, value.length() - 1);
        }
        if (value.startsWith("\"") && value.endsWith("\"")) {
            value = value.substring(1, value.length() - 1);
        }
        return value.isEmpty() ? null : value;
    }
    
    /**
     * Finds the index of a header in the headers array
     */
    private int findIndex(String[] headers, String headerName) {
        for (int i = 0; i < headers.length; i++) {
            if (headers[i].trim().equalsIgnoreCase(headerName)) {
                return i;
            }
        }
        return -1;
    }
    
    /**
     * Gets the RDF model
     */
    public Model getModel() {
        return model;
    }
    
    /**
     * Gets loading statistics
     */
    /**
     * Loads only stops from stops.txt
     * @param gtfsDirectory Path to directory containing GTFS files
     * @return Model containing stop data
     */
    public Model loadStopsOnly(String gtfsDirectory) throws IOException {
        Path dir = Paths.get(gtfsDirectory);
        Model stopsModel = ModelFactory.createDefaultModel();
        String ns = baseUri + "#";
        stopsModel.setNsPrefix("transport", ns);
        stopsModel.setNsPrefix("rdf", "http://www.w3.org/1999/02/22-rdf-syntax-ns#");
        
        loadStopsIntoModel(dir.resolve("stops.txt"), stopsModel);
        return stopsModel;
    }
    
    /**
     * Loads only routes from routes.txt
     * @param gtfsDirectory Path to directory containing GTFS files
     * @return Model containing route data
     */
    public Model loadRoutesOnly(String gtfsDirectory) throws IOException {
        Path dir = Paths.get(gtfsDirectory);
        Model routesModel = ModelFactory.createDefaultModel();
        String ns = baseUri + "#";
        routesModel.setNsPrefix("transport", ns);
        routesModel.setNsPrefix("rdf", "http://www.w3.org/1999/02/22-rdf-syntax-ns#");
        
        loadRoutesIntoModel(dir.resolve("routes.txt"), routesModel);
        return routesModel;
    }
    
    /**
     * Loads only trips from trips.txt
     * @param gtfsDirectory Path to directory containing GTFS files
     * @return Model containing trip data
     */
    public Model loadTripsOnly(String gtfsDirectory) throws IOException {
        Path dir = Paths.get(gtfsDirectory);
        Model tripsModel = ModelFactory.createDefaultModel();
        String ns = baseUri + "#";
        tripsModel.setNsPrefix("transport", ns);
        tripsModel.setNsPrefix("rdf", "http://www.w3.org/1999/02/22-rdf-syntax-ns#");
        
        loadTripsIntoModel(dir.resolve("trips.txt"), tripsModel);
        return tripsModel;
    }
    
    /**
     * Loads only stop_times into a new model (for incremental loading)
     * Samples data to manage memory (every 100th record)
     */
    public Model loadStopTimesOnly(String gtfsDirectory) throws IOException {
        Path dir = Paths.get(gtfsDirectory);
        Model stopTimesModel = ModelFactory.createDefaultModel();
        String ns = baseUri + "#";
        stopTimesModel.setNsPrefix("transport", ns);
        stopTimesModel.setNsPrefix("rdf", "http://www.w3.org/1999/02/22-rdf-syntax-ns#");
        stopTimesModel.setNsPrefix("rdfs", "http://www.w3.org/2000/01/rdf-schema#");
        
        // Reset counter before loading stop_times to get accurate count
        stopTimesLoaded = 0;
        
        loadStopTimesIntoModel(dir.resolve("stop_times.txt"), stopTimesModel);
        
        System.out.println("Stop times model contains " + stopTimesModel.size() + " RDF statements");
        System.out.println("Stop times loaded count: " + stopTimesLoaded);
        
        return stopTimesModel;
    }
    
    /**
     * Helper method to load stops into a specific model
     */
    private void loadStopsIntoModel(Path stopsFile, Model targetModel) throws IOException {
        if (!Files.exists(stopsFile)) {
            System.out.println("Warning: stops.txt not found");
            return;
        }
        
        System.out.println("Loading stops from " + stopsFile + "...");
        
        try (BufferedReader reader = Files.newBufferedReader(stopsFile, StandardCharsets.UTF_8)) {
            String header = reader.readLine();
            if (header == null) return;
            
            String[] headers = parseCsvLine(header);
            int stopIdIdx = findIndex(headers, "stop_id");
            int stopNameIdx = findIndex(headers, "stop_name");
            int stopLatIdx = findIndex(headers, "stop_lat");
            int stopLonIdx = findIndex(headers, "stop_lon");
            int locationTypeIdx = findIndex(headers, "location_type");
            
            String line;
            int batchCount = 0;
            while ((line = reader.readLine()) != null) {
                String[] values = parseCsvLine(line);
                if (values.length <= stopIdIdx) continue;
                
                String stopId = cleanValue(values[stopIdIdx]);
                if (stopId == null || stopId.isEmpty()) continue;
                
                // Only load stops (location_type = 0 or empty), skip stations (location_type = 1)
                String locationType = locationTypeIdx >= 0 ? cleanValue(values[locationTypeIdx]) : "0";
                if ("1".equals(locationType)) continue; // Skip parent stations
                
                Resource stop = targetModel.createResource(baseUri + "/stop/" + stopId);
                stop.addProperty(targetModel.createProperty(baseUri + "#hasStopId"), stopId);
                
                if (stopNameIdx >= 0 && values.length > stopNameIdx) {
                    String stopName = cleanValue(values[stopNameIdx]);
                    if (stopName != null && !stopName.isEmpty()) {
                        stop.addProperty(targetModel.createProperty(baseUri + "#hasStopName"), stopName);
                    }
                }
                
                if (stopLatIdx >= 0 && values.length > stopLatIdx) {
                    String lat = cleanValue(values[stopLatIdx]);
                    if (lat != null && !lat.isEmpty()) {
                        try {
                            stop.addProperty(targetModel.createProperty(baseUri + "#hasLatitude"), 
                                targetModel.createTypedLiteral(Double.parseDouble(lat)));
                        } catch (NumberFormatException e) {
                            // Ignore invalid coordinates
                        }
                    }
                }
                
                if (stopLonIdx >= 0 && values.length > stopLonIdx) {
                    String lon = cleanValue(values[stopLonIdx]);
                    if (lon != null && !lon.isEmpty()) {
                        try {
                            stop.addProperty(targetModel.createProperty(baseUri + "#hasLongitude"), 
                                targetModel.createTypedLiteral(Double.parseDouble(lon)));
                        } catch (NumberFormatException e) {
                            // Ignore invalid coordinates
                        }
                    }
                }
                
                stop.addProperty(targetModel.createProperty("http://www.w3.org/1999/02/22-rdf-syntax-ns#type"),
                    targetModel.createResource(baseUri + "#TransportStop"));
                
                stopsLoaded++;
                batchCount++;
                
                // Progress indicator
                if (batchCount % 50000 == 0) {
                    System.out.println("  Loaded " + batchCount + " stops...");
                }
            }
        }
        
        System.out.println("Loaded " + stopsLoaded + " stops");
    }

    /**
     * Loads stops from stops.txt in batches to avoid OOM
     * @param gtfsDirectory Path to directory containing GTFS files
        
     * @param batchSize Number of stops to load per batch
     * @return Total number of stops loaded
     */
    public int loadStopsBatched(String gtfsDirectory, SparqlInterface sparqlInterface, int batchSize) throws IOException {
        System.out.println("DEBUG: Starting loadStopsBatched with batchSize=" + batchSize);
        Path stopsFile = Paths.get(gtfsDirectory, "stops.txt");
        System.out.println("DEBUG: Looking for stops.txt at " + stopsFile.toAbsolutePath());
        
        if (!Files.exists(stopsFile)) {
            System.err.println("stops.txt not found at " + stopsFile);
            return 0;
        }
        
        System.out.println("DEBUG: File exists. Opening reader...");
        
        int totalLoaded = 0;
        int currentBatchSize = 0;
        int batchCount = 0;
        
        Model batchModel = ModelFactory.createDefaultModel();
        batchModel.setNsPrefix("transport", baseUri + "#");
        batchModel.setNsPrefix("rdf", "http://www.w3.org/1999/02/22-rdf-syntax-ns#");
        batchModel.setNsPrefix("rdfs", "http://www.w3.org/2000/01/rdf-schema#");
        
        try (BufferedReader reader = Files.newBufferedReader(stopsFile, StandardCharsets.UTF_8)) {
            String header = reader.readLine();
            if (header == null) return 0;
            
            String[] headers = parseCsvLine(header);
            int stopIdIdx = findIndex(headers, "stop_id");
            int stopNameIdx = findIndex(headers, "stop_name");
            int stopLatIdx = findIndex(headers, "stop_lat");
            int stopLonIdx = findIndex(headers, "stop_lon");
            int locationTypeIdx = findIndex(headers, "location_type");
            
            String line;
            while ((line = reader.readLine()) != null) {
                String[] values = parseCsvLine(line);
                if (values.length <= stopIdIdx) continue;
                
                String stopId = cleanValue(values[stopIdIdx]);
                if (stopId == null || stopId.isEmpty()) continue;
                
                // Only load stops (location_type = 0 or empty), skip stations (location_type = 1)
                String locationType = locationTypeIdx >= 0 ? cleanValue(values[locationTypeIdx]) : "0";
                if ("1".equals(locationType)) continue; // Skip parent stations
                
                Resource stop = batchModel.createResource(baseUri + "/stop/" + stopId);
                stop.addProperty(batchModel.createProperty(baseUri + "#hasStopId"), stopId);
                
                if (stopNameIdx >= 0 && values.length > stopNameIdx) {
                    String stopName = cleanValue(values[stopNameIdx]);
                    if (stopName != null && !stopName.isEmpty()) {
                        stop.addProperty(batchModel.createProperty(baseUri + "#hasStopName"), stopName);
                    }
                }
                
                if (stopLatIdx >= 0 && values.length > stopLatIdx) {
                    String lat = cleanValue(values[stopLatIdx]);
                    if (lat != null && !lat.isEmpty()) {
                        try {
                            stop.addProperty(batchModel.createProperty(baseUri + "#hasLatitude"), 
                                batchModel.createTypedLiteral(Double.parseDouble(lat)));
                        } catch (NumberFormatException e) {
                            // Ignore invalid coordinates
                        }
                    }
                }
                
                if (stopLonIdx >= 0 && values.length > stopLonIdx) {
                    String lon = cleanValue(values[stopLonIdx]);
                    if (lon != null && !lon.isEmpty()) {
                        try {
                            stop.addProperty(batchModel.createProperty(baseUri + "#hasLongitude"), 
                                batchModel.createTypedLiteral(Double.parseDouble(lon)));
                        } catch (NumberFormatException e) {
                            // Ignore invalid coordinates
                        }
                    }
                }
                
                stop.addProperty(batchModel.createProperty("http://www.w3.org/1999/02/22-rdf-syntax-ns#type"),
                    batchModel.createResource(baseUri + "#TransportStop"));
                
                currentBatchSize++;
                totalLoaded++;
                
                if (currentBatchSize >= batchSize) {
                    batchCount++;
                    boolean success = sparqlInterface.storeModel(batchModel);
                    
                    // Retry once on failure
                    if (!success) {
                        System.out.println("  Batch " + batchCount + " failed, retrying...");
                        try { Thread.sleep(1000); } catch (InterruptedException e) {}
                        success = sparqlInterface.storeModel(batchModel);
                        if (!success) {
                            System.err.println("  ERROR: Batch " + batchCount + " failed twice. Some stops may be missing.");
                        }
                    }
                    
                    batchModel.removeAll();
                    currentBatchSize = 0;
                    System.out.println("  Stored batch " + batchCount + " (" + batchSize + " stops). Total loaded: " + totalLoaded);
                    
                    // Small delay to let Fuseki catch up
                    try { Thread.sleep(100); } catch (InterruptedException e) {}
                }
            }
            
            // Store remaining
            if (currentBatchSize > 0) {
                boolean success = sparqlInterface.storeModel(batchModel);
                if (!success) {
                    System.out.println("  Final batch failed, retrying...");
                    try { Thread.sleep(1000); } catch (InterruptedException e) {}
                    sparqlInterface.storeModel(batchModel);
                }
                System.out.println("  Stored final batch of " + currentBatchSize + " stops.");
            }
        }
        
        System.out.println("Finished loading " + totalLoaded + " stops.");
        stopsLoaded = totalLoaded;
        return totalLoaded;
    }
    
    /**
     * Helper method to load routes into a specific model
     */
    private void loadRoutesIntoModel(Path routesFile, Model targetModel) throws IOException {
        if (!Files.exists(routesFile)) {
            System.out.println("Warning: routes.txt not found");
            return;
        }
        
        System.out.println("Loading routes from " + routesFile + "...");
        
        try (BufferedReader reader = Files.newBufferedReader(routesFile, StandardCharsets.UTF_8)) {
            String header = reader.readLine();
            if (header == null) return;
            
            String[] headers = parseCsvLine(header);
            int routeIdIdx = findIndex(headers, "route_id");
            int routeShortNameIdx = findIndex(headers, "route_short_name");
            int routeLongNameIdx = findIndex(headers, "route_long_name");
            int routeTypeIdx = findIndex(headers, "route_type");
            
            String line;
            int batchCount = 0;
            while ((line = reader.readLine()) != null) {
                String[] values = parseCsvLine(line);
                if (values.length <= routeIdIdx) continue;
                
                String routeId = cleanValue(values[routeIdIdx]);
                if (routeId == null || routeId.isEmpty()) continue;
                
                Resource route = targetModel.createResource(baseUri + "/route/" + routeId);
                route.addProperty(targetModel.createProperty(baseUri + "#hasRouteId"), routeId);
                
                if (routeShortNameIdx >= 0 && values.length > routeShortNameIdx) {
                    String shortName = cleanValue(values[routeShortNameIdx]);
                    if (shortName != null && !shortName.isEmpty()) {
                        route.addProperty(targetModel.createProperty(baseUri + "#hasRouteShortName"), shortName);
                    }
                }
                
                if (routeLongNameIdx >= 0 && values.length > routeLongNameIdx) {
                    String longName = cleanValue(values[routeLongNameIdx]);
                    if (longName != null && !longName.isEmpty()) {
                        route.addProperty(targetModel.createProperty(baseUri + "#hasName"), longName);
                    }
                }
                
                if (routeTypeIdx >= 0 && values.length > routeTypeIdx) {
                    String routeType = cleanValue(values[routeTypeIdx]);
                    if (routeType != null && !routeType.isEmpty()) {
                        String transportType = mapRouteType(routeType);
                        route.addProperty(targetModel.createProperty(baseUri + "#hasType"), transportType);
                    }
                }
                
                route.addProperty(targetModel.createProperty("http://www.w3.org/1999/02/22-rdf-syntax-ns#type"),
                    targetModel.createResource(baseUri + "#TransportRoute"));
                
                routesLoaded++;
                batchCount++;
                
                if (batchCount % 1000 == 0) {
                    System.out.println("  Loaded " + batchCount + " routes...");
                }
            }
        }
        
        System.out.println("Loaded " + routesLoaded + " routes");
    }
    
    /**
     * Helper method to load trips into a specific model
     */
    private void loadTripsIntoModel(Path tripsFile, Model targetModel) throws IOException {
        if (!Files.exists(tripsFile)) {
            System.out.println("Warning: trips.txt not found");
            return;
        }
        
        System.out.println("Loading trips from " + tripsFile + "...");
        
        try (BufferedReader reader = Files.newBufferedReader(tripsFile, StandardCharsets.UTF_8)) {
            String header = reader.readLine();
            if (header == null) return;
            
            String[] headers = parseCsvLine(header);
            int tripIdIdx = findIndex(headers, "trip_id");
            int routeIdIdx = findIndex(headers, "route_id");
            int tripHeadsignIdx = findIndex(headers, "trip_headsign");
            
            String line;
            int batchCount = 0;
            
            while ((line = reader.readLine()) != null) {
                String[] values = parseCsvLine(line);
                if (values.length <= tripIdIdx || values.length <= routeIdIdx) continue;
                
                String tripId = cleanValue(values[tripIdIdx]);
                String routeId = cleanValue(values[routeIdIdx]);
                
                if (tripId != null && routeId != null) {
                    Resource trip = targetModel.createResource(baseUri + "/trip/" + tripId);
                    trip.addProperty(targetModel.createProperty("http://www.w3.org/1999/02/22-rdf-syntax-ns#type"),
                        targetModel.createResource(baseUri + "#TransportTrip"));
                    trip.addProperty(targetModel.createProperty(baseUri + "#hasTripId"), tripId);
                    trip.addProperty(targetModel.createProperty(baseUri + "#hasRouteId"), routeId);
                    
                    // Load trip_headsign (destination/direction)
                    if (tripHeadsignIdx >= 0 && values.length > tripHeadsignIdx) {
                        String tripHeadsign = cleanValue(values[tripHeadsignIdx]);
                        if (tripHeadsign != null && !tripHeadsign.isEmpty()) {
                            trip.addProperty(targetModel.createProperty(baseUri + "#hasName"), tripHeadsign);
                        }
                    }
                }
                
                tripsLoaded++;
                batchCount++;
                
                if (batchCount % 100000 == 0) {
                    System.out.println("  Processed " + batchCount + " trips...");
                }
            }
        }
        
        System.out.println("Loaded " + tripsLoaded + " trips");
    }
    
    /**
     * Helper method to load stop_times into a specific model (sampled for performance)
     */
    private void loadStopTimesIntoModel(Path stopTimesFile, Model targetModel) throws IOException {
        if (!Files.exists(stopTimesFile)) {
            System.out.println("Warning: stop_times.txt not found");
            return;
        }
        
        System.out.println("Loading stop_times from " + stopTimesFile + " (sampling every 100th record for performance)...");
        
        try (BufferedReader reader = Files.newBufferedReader(stopTimesFile, StandardCharsets.UTF_8)) {
            String header = reader.readLine();
            if (header == null) return;
            
            String[] headers = parseCsvLine(header);
            int tripIdIdx = findIndex(headers, "trip_id");
            int stopIdIdx = findIndex(headers, "stop_id");
            int arrivalTimeIdx = findIndex(headers, "arrival_time");
            int departureTimeIdx = findIndex(headers, "departure_time");
            int stopSequenceIdx = findIndex(headers, "stop_sequence");
            
            String line;
            int batchCount = 0;
            int sampleRate = 100; // Load every 100th record to manage size and memory
            
            while ((line = reader.readLine()) != null) {
                if (batchCount % sampleRate != 0) {
                    batchCount++;
                    continue;
                }
                
                String[] values = parseCsvLine(line);
                if (values.length <= tripIdIdx || values.length <= stopIdIdx) {
                    batchCount++;
                    continue;
                }
                
                String tripId = cleanValue(values[tripIdIdx]);
                String stopId = cleanValue(values[stopIdIdx]);
                
                if (tripId == null || stopId == null) {
                    batchCount++;
                    continue;
                }
                
                // Create departure resource
                String departureId = tripId + "_" + stopId + "_" + batchCount;
                Resource departure = targetModel.createResource(baseUri + "/departure/" + departureId);
                
                departure.addProperty(targetModel.createProperty("http://www.w3.org/1999/02/22-rdf-syntax-ns#type"),
                    targetModel.createResource(baseUri + "#TransportDeparture"));
                
                // Link to stop
                departure.addProperty(targetModel.createProperty(baseUri + "#hasStopId"), stopId);
                
                // Link to trip
                departure.addProperty(targetModel.createProperty(baseUri + "#hasTripId"), tripId);
                Resource trip = targetModel.createResource(baseUri + "/trip/" + tripId);
                departure.addProperty(targetModel.createProperty(baseUri + "#hasLine"), trip);
                
                if (arrivalTimeIdx >= 0 && values.length > arrivalTimeIdx) {
                    String arrivalTime = cleanValue(values[arrivalTimeIdx]);
                    if (arrivalTime != null && !arrivalTime.isEmpty()) {
                        departure.addProperty(targetModel.createProperty(baseUri + "#hasActualTime"), arrivalTime);
                    }
                }
                
                if (departureTimeIdx >= 0 && values.length > departureTimeIdx) {
                    String departureTime = cleanValue(values[departureTimeIdx]);
                    if (departureTime != null && !departureTime.isEmpty()) {
                        departure.addProperty(targetModel.createProperty(baseUri + "#hasPlannedTime"), departureTime);
                    }
                }
                
                stopTimesLoaded++;
                batchCount++;
                
                if (batchCount % 100000 == 0) {
                    System.out.println("  Processed " + batchCount + " stop times (sampled), loaded " + stopTimesLoaded + " departures...");
                }
            }
        }
        
        System.out.println("Loaded " + stopTimesLoaded + " stop times (sampled) as " + stopTimesLoaded + " departure resources");
        System.out.println("Model now contains " + targetModel.size() + " statements");
    }
    
    public Map<String, Integer> getStatistics() {
        Map<String, Integer> stats = new HashMap<>();
        stats.put("stops", stopsLoaded);
        stats.put("routes", routesLoaded);
        stats.put("trips", tripsLoaded);
        stats.put("stopTimes", stopTimesLoaded);
        return stats;
    }
}

