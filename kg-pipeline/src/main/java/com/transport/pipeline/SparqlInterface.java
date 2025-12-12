package com.transport.pipeline;

import org.apache.jena.query.*;
import org.apache.jena.rdf.model.Model;
import org.apache.jena.rdfconnection.RDFConnection;
import org.apache.jena.rdfconnection.RDFConnectionRemote;
import org.apache.jena.update.UpdateExecutionFactory;
import org.apache.jena.update.UpdateFactory;
import org.apache.jena.update.UpdateRequest;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * SPARQL Interface
 * Contains logic for storing, querying, and retrieving data from the KG database
 * using SPARQL. This is necessary for the visualization tool to function.
 */
public class SparqlInterface {
    
    private final String queryEndpoint;
    private final String updateEndpoint;
    private RDFConnection connection;
    
    public SparqlInterface(String queryEndpoint, String updateEndpoint) {
        this.queryEndpoint = queryEndpoint;
        this.updateEndpoint = updateEndpoint;
        
        // Derive dataset URL from query endpoint (remove /sparql or /query suffix)
        String datasetUrl = queryEndpoint;
        if (datasetUrl.endsWith("/sparql")) {
            datasetUrl = datasetUrl.substring(0, datasetUrl.length() - 7);
        } else if (datasetUrl.endsWith("/query")) {
            datasetUrl = datasetUrl.substring(0, datasetUrl.length() - 6);
        }
        
        System.out.println("DEBUG: Connection setup - Query: " + queryEndpoint + ", Update: " + updateEndpoint + ", Dataset: " + datasetUrl);
        
        this.connection = RDFConnectionRemote.create()
                .destination(datasetUrl)
                .queryEndpoint(queryEndpoint)
                .updateEndpoint(updateEndpoint)
                .build();
    }
    
    /**
     * Stores an RDF model in the knowledge graph
     * Handles large models by storing in batches
     * @param model Jena Model containing RDF triples
     */
    public boolean storeModel(Model model) {
        try {
            if (model.isEmpty()) {
                System.out.println("Model is empty, nothing to store");
                return true;
            }
            
            long modelSize = model.size();
            System.out.println("Storing model with " + modelSize + " statements...");
            
            // Skip PUT (GSP) and LOAD (GSP) because they are unreliable with current Oxigraph config
            // Use batched INSERT DATA (SPARQL Update) which uses the confirmed /update endpoint
            System.out.println("Using batch storage (SPARQL INSERT DATA) directly...");
            return storeModelInBatches(model);
            
            /*
            // For large models, use PUT to replace the entire dataset
            try {
                // Use PUT method to replace the entire dataset
                connection.put(model);
                System.out.println("Successfully stored model with " + modelSize + " statements using PUT");
                return true;
            } catch (Exception e) {
                System.err.println("PUT method failed, trying LOAD: " + e.getMessage());
                
                // Fallback: try LOAD method
                try {
                    connection.load(model);
                    System.out.println("Successfully stored model with " + modelSize + " statements using LOAD");
                    return true;
                } catch (Exception e2) {
                    System.err.println("LOAD method also failed, trying batch storage: " + e2.getMessage());
                    
                    // Final fallback: store in smaller batches using /data endpoint
                    return storeModelInBatches(model);
                }
            }
            */
        } catch (Exception e) {
            System.err.println("Error storing model: " + e.getMessage());
            e.printStackTrace();
            return false;
        }
    }
    
    /**
     * Stores a model in batches to avoid memory issues
     */
    private boolean storeModelInBatches(Model model) {
        try {
            int batchSize = 10000; // Store 10k statements at a time
            int totalStatements = (int) model.size();
            int batches = (totalStatements / batchSize) + 1;
            
            System.out.println("Storing model in " + batches + " batches of " + batchSize + " statements...");
            
            java.util.Iterator<org.apache.jena.rdf.model.Statement> stmtIterator = model.listStatements();
            int currentBatch = 0;
            Model batchModel = org.apache.jena.rdf.model.ModelFactory.createDefaultModel();
            boolean allSuccess = true;
            
            while (stmtIterator.hasNext()) {
                batchModel.add(stmtIterator.next());
                
                if (batchModel.size() >= batchSize || !stmtIterator.hasNext()) {
                    currentBatch++;
                    boolean stored = false;
                    
                    // Use SPARQL INSERT directly (most reliable method for Fuseki)
                    try {
                        String insertData = modelToSparqlInsert(batchModel);
                        if (!insertData.isEmpty()) {
                            // Split into smaller chunks if too large (SPARQL has query size limits)
                            if (insertData.length() > 500000) {
                                // Split into sub-batches of ~500k chars
                                java.util.Iterator<org.apache.jena.rdf.model.Statement> subIt = batchModel.listStatements();
                                Model subBatch = org.apache.jena.rdf.model.ModelFactory.createDefaultModel();
                                int subCount = 0;
                                while (subIt.hasNext()) {
                                    subBatch.add(subIt.next());
                                    String subData = modelToSparqlInsert(subBatch);
                                    if (subData.length() > 400000 || !subIt.hasNext()) {
                                        if (!subData.isEmpty()) {
                                            UpdateRequest subUpdate = UpdateFactory.create("INSERT DATA { " + subData + " }");
                                            connection.update(subUpdate);
                                            subCount++;
                                        }
                                        subBatch = org.apache.jena.rdf.model.ModelFactory.createDefaultModel();
                                    }
                                }
                                System.out.println("Stored batch " + currentBatch + " in " + subCount + " sub-batches using SPARQL INSERT");
                                stored = true;
                            } else {
                                UpdateRequest update = UpdateFactory.create("INSERT DATA { " + insertData + " }");
                                connection.update(update);
                                System.out.println("Stored batch " + currentBatch + "/" + batches + " using SPARQL INSERT (" + batchModel.size() + " statements)");
                                stored = true;
                            }
                        }
                    } catch (Exception e) {
                        System.err.println("SPARQL INSERT failed for batch " + currentBatch + ": " + e.getMessage());
                        // Try LOAD as fallback
                        try {
                            connection.load(batchModel);
                            System.out.println("Stored batch " + currentBatch + " using LOAD fallback");
                            stored = true;
                        } catch (Exception e2) {
                            System.err.println("LOAD fallback also failed: " + e2.getMessage());
                        }
                    }
                    
                    // Last resort: HTTP POST to /data
                    if (!stored) {
                        try {
                            java.io.StringWriter writer = new java.io.StringWriter();
                            batchModel.write(writer, "TURTLE");
                            String turtle = writer.toString();
                            
                            java.net.URL url = new java.net.URL(queryEndpoint.replace("/sparql", "/data"));
                            java.net.HttpURLConnection conn = (java.net.HttpURLConnection) url.openConnection();
                            conn.setRequestMethod("POST");
                            conn.setRequestProperty("Content-Type", "text/turtle");
                            conn.setDoOutput(true);
                            
                            try (java.io.OutputStream os = conn.getOutputStream()) {
                                os.write(turtle.getBytes("UTF-8"));
                            }
                            
                            int responseCode = conn.getResponseCode();
                            if (responseCode >= 200 && responseCode < 300) {
                                System.out.println("Stored batch " + currentBatch + " using HTTP POST (" + batchModel.size() + " statements)");
                                stored = true;
                            } else {
                                System.err.println("HTTP POST failed with code " + responseCode);
                            }
                        } catch (Exception e3) {
                            System.err.println("HTTP POST also failed for batch " + currentBatch + ": " + e3.getMessage());
                        }
                    }
                    
                    if (!stored) {
                        allSuccess = false;
                        System.err.println("Failed to store batch " + currentBatch);
                    }
                    
                    batchModel = org.apache.jena.rdf.model.ModelFactory.createDefaultModel();
                }
            }
            
            if (allSuccess) {
                System.out.println("Successfully stored all batches");
            } else {
                System.err.println("Some batches failed to store");
            }
            return allSuccess;
        } catch (Exception e) {
            System.err.println("Error in batch storage: " + e.getMessage());
            e.printStackTrace();
            return false;
        }
    }
    
    /**
     * Queries the knowledge graph using SPARQL
     * @param sparqlQuery SPARQL query string
     * @return List of query results as maps
     */
    public List<Map<String, String>> query(String sparqlQuery) {
        List<Map<String, String>> results = new ArrayList<>();
        
        try {
            Query query = QueryFactory.create(sparqlQuery);
            try (QueryExecution qexec = connection.query(query)) {
                ResultSet resultSet = qexec.execSelect();
                
                while (resultSet.hasNext()) {
                    QuerySolution solution = resultSet.nextSolution();
                    Map<String, String> result = new HashMap<>();
                    
                    for (String varName : resultSet.getResultVars()) {
                        if (solution.get(varName) != null) {
                            org.apache.jena.rdf.model.RDFNode node = solution.get(varName);
                            // Extract the actual value from RDFNode
                            String value;
                            if (node.isLiteral()) {
                                // For literals, get the lexical form (the actual value)
                                value = node.asLiteral().getLexicalForm();
                            } else if (node.isURIResource()) {
                                // For URIs, use the full URI
                                value = node.asResource().getURI();
                            } else {
                                // For blank nodes or other types, use toString
                                value = node.toString();
                            }
                            result.put(varName, value);
                        }
                    }
                    results.add(result);
                }
            }
        } catch (Exception e) {
            System.err.println("Error executing SPARQL query: " + e.getMessage());
            e.printStackTrace();
        }
        
        return results;
    }
    
    /**
     * Queries for departures filtered by station
     * Works with both GTFS static data and real-time data
     * @param stationName Station name filter
     * @return List of departure data
     */
    public List<Map<String, String>> queryDeparturesByStation(String stationName) {
        String query = String.format("""
            PREFIX transport: <http://transport.example.org/ontology#>
            PREFIX rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#>
            SELECT DISTINCT ?departure ?name ?type ?stopName ?direction ?plannedTime ?actualTime ?delay ?platform ?line ?latitude ?longitude
            WHERE {
                {
                    # Query departures (from stop_times or real-time)
                    ?departure a transport:TransportDeparture .
                    ?departure transport:hasStopName ?stopName .
                    OPTIONAL { ?departure transport:hasName ?name }
                    OPTIONAL { ?departure transport:hasType ?type }
                    OPTIONAL { ?departure transport:hasDirection ?direction }
                    OPTIONAL { ?departure transport:hasPlannedTime ?plannedTime }
                    OPTIONAL { ?departure transport:hasActualTime ?actualTime }
                    OPTIONAL { ?departure transport:hasDelay ?delay }
                    OPTIONAL { ?departure transport:hasPlatform ?platform }
                    OPTIONAL { ?departure transport:hasLine ?line }
                    FILTER (CONTAINS(LCASE(?stopName), LCASE("%s")))
                }
                UNION
                {
                    # Query stops directly (from GTFS static data)
                    ?stop a transport:TransportStop .
                    ?stop transport:hasStopName ?stopName .
                    ?stop transport:hasStopId ?stopId .
                    OPTIONAL { ?stop transport:hasLatitude ?latitude }
                    OPTIONAL { ?stop transport:hasLongitude ?longitude }
                    FILTER (CONTAINS(LCASE(?stopName), LCASE("%s")))
                    BIND(?stopName AS ?name)
                    BIND("stop" AS ?type)
                }
            }
            ORDER BY ?plannedTime ?stopName
            LIMIT 500
            """, stationName, stationName);
        
        return query(query);
    }
    
    /**
     * Queries for all departures and stops
     * Works with GTFS static data
     * @return List of all departure/stop data
     */
    public List<Map<String, String>> queryAllDepartures() {
        String query = """
            PREFIX transport: <http://transport.example.org/ontology#>
            PREFIX rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#>
            SELECT DISTINCT ?departure ?name ?type ?stopName ?direction ?plannedTime ?actualTime ?delay ?platform ?line ?latitude ?longitude
            WHERE {
                {
                    # Query departures
                    ?departure a transport:TransportDeparture .
                    OPTIONAL { ?departure transport:hasStopName ?stopName }
                    OPTIONAL { ?departure transport:hasName ?name }
                    OPTIONAL { ?departure transport:hasType ?type }
                    OPTIONAL { ?departure transport:hasDirection ?direction }
                    OPTIONAL { ?departure transport:hasPlannedTime ?plannedTime }
                    OPTIONAL { ?departure transport:hasActualTime ?actualTime }
                    OPTIONAL { ?departure transport:hasDelay ?delay }
                    OPTIONAL { ?departure transport:hasPlatform ?platform }
                    OPTIONAL { ?departure transport:hasLine ?line }
                }
                UNION
                {
                    # Query stops (from GTFS static data)
                    ?stop a transport:TransportStop .
                    OPTIONAL { ?stop transport:hasStopName ?stopName }
                    OPTIONAL { ?stop transport:hasStopId ?stopId }
                    OPTIONAL { ?stop transport:hasLatitude ?latitude }
                    OPTIONAL { ?stop transport:hasLongitude ?longitude }
                    BIND(?stopName AS ?name)
                    BIND("stop" AS ?type)
                }
            }
            ORDER BY ?stopName
            LIMIT 500
            """;
        
        return query(query);
    }
    
    /**
     * Comprehensive query for GTFS data by station (departures and stops)
     * @param stationName Station name filter
     * @return List of transport data
     */
    public List<Map<String, String>> queryGtfsDataByStation(String stationName) {
        String query = String.format("""
            PREFIX transport: <http://transport.example.org/ontology#>
            SELECT DISTINCT ?stop ?stopName ?stopId ?latitude ?longitude ?line ?type ?name ?plannedTime ?actualTime
            WHERE {
                {
                    ?stop a transport:TransportStop .
                    ?stop transport:hasStopName ?stopName .
                    ?stop transport:hasStopId ?stopId .
                    OPTIONAL { ?stop transport:hasLatitude ?latitude }
                    OPTIONAL { ?stop transport:hasLongitude ?longitude }
                    FILTER (CONTAINS(LCASE(?stopName), LCASE("%s")))
                }
                UNION
                {
                    ?departure a transport:TransportDeparture .
                    ?departure transport:hasStopName ?stopName .
                    ?departure transport:hasStopId ?stopId .
                    OPTIONAL { ?departure transport:hasLine ?line }
                    OPTIONAL { ?departure transport:hasType ?type }
                    OPTIONAL { ?departure transport:hasName ?name }
                    OPTIONAL { ?departure transport:hasPlannedTime ?plannedTime }
                    OPTIONAL { ?departure transport:hasActualTime ?actualTime }
                    OPTIONAL { ?departure transport:hasLatitude ?latitude }
                    OPTIONAL { ?departure transport:hasLongitude ?longitude }
                    FILTER (CONTAINS(LCASE(?stopName), LCASE("%s")))
                }
            }
            LIMIT 200
            """, stationName, stationName);
        
        return query(query);
    }
    
    /**
     * Queries for stops by name (GTFS static data)
     * @param stationName Station name filter
     * @return List of stops
     */
    public List<Map<String, String>> queryStopsByStation(String stationName) {
        String query = String.format("""
            PREFIX transport: <http://transport.example.org/ontology#>
            SELECT ?stop ?stopName ?stopId ?latitude ?longitude
            WHERE {
                ?stop a transport:TransportStop .
                ?stop transport:hasStopName ?stopName .
                ?stop transport:hasStopId ?stopId .
                OPTIONAL { ?stop transport:hasLatitude ?latitude }
                OPTIONAL { ?stop transport:hasLongitude ?longitude }
                FILTER (CONTAINS(LCASE(?stopName), LCASE("%s")))
            }
            ORDER BY ?stopName
            LIMIT 100
            """, stationName);
        
        return query(query);
    }
    
    /**
     * Queries for a stop by stop ID (GTFS static data)
     * @param stopId GTFS stop ID
     * @return List of stops (usually one)
     */
    public List<Map<String, String>> queryStopsByStopId(String stopId) {
        String query = String.format("""
            PREFIX transport: <http://transport.example.org/ontology#>
            SELECT ?stop ?stopName ?stopId ?latitude ?longitude
            WHERE {
                ?stop a transport:TransportStop .
                ?stop transport:hasStopName ?stopName .
                ?stop transport:hasStopId ?stopId .
                OPTIONAL { ?stop transport:hasLatitude ?latitude }
                OPTIONAL { ?stop transport:hasLongitude ?longitude }
                FILTER (?stopId = "%s")
            }
            LIMIT 10
            """, stopId);
        
        return query(query);
    }
    
    /**
     * Escapes special characters in a string for safe use in SPARQL string literals
     * @param str String to escape
     * @return Escaped string safe for SPARQL string literals
     */
    private String escapeSparqlString(String str) {
        if (str == null) return "";
        // Escape backslashes first, then quotes, then other special characters
        return str.replace("\\", "\\\\")
                  .replace("\"", "\\\"")
                  .replace("\n", "\\n")
                  .replace("\r", "\\r")
                  .replace("\t", "\\t");
    }
    
    /**
     * Queries station names for autocomplete suggestions
     * Returns distinct station names matching the query
     * @param query Partial station name
     * @return List of station name suggestions
     */
    public List<Map<String, String>> queryStationSuggestions(String query) {
        if (query == null || query.trim().isEmpty()) {
            return new ArrayList<>();
        }
        
        // Escape the query string to prevent SPARQL injection
        String escapedQuery = escapeSparqlString(query.trim());
        
        // Simplified query for speed - just use CONTAINS with LIMIT
        // This is much faster than STRSTARTS with complex ORDER BY
        String sparqlQuery = String.format("""
            PREFIX transport: <http://transport.example.org/ontology#>
            SELECT DISTINCT ?stopName ?stopId ?latitude ?longitude
            WHERE {
                ?stop a transport:TransportStop .
                ?stop transport:hasStopName ?stopName .
                ?stop transport:hasStopId ?stopId .
                OPTIONAL { ?stop transport:hasLatitude ?latitude }
                OPTIONAL { ?stop transport:hasLongitude ?longitude }
                FILTER (CONTAINS(LCASE(?stopName), LCASE("%s")))
            }
            LIMIT 15
            """, escapedQuery);
        
        try {
            return query(sparqlQuery);
        } catch (Exception e) {
            System.err.println("SPARQL queryStationSuggestions failed: " + e.getMessage());
            e.printStackTrace();
            return new ArrayList<>();
        }
    }
    
    /**
     * Queries departures for a specific station (for the departures panel)
     * Constructs departures on-demand from ALL available routes and trips
     * Since stop_times is not available, we return all routes/trips as potential departures
     * @param stationName Exact station name
     * @return List of departures with platform, direction, time
     */
    public List<Map<String, String>> queryDeparturesForStation(String stationName, int limit, int offset) {
        try {
            // First, find the stop to get stopId and stopName
            String stopQuery = String.format("""
                PREFIX transport: <http://transport.example.org/ontology#>
                SELECT DISTINCT ?stopId ?stopName
                WHERE {
                    ?stop a transport:TransportStop .
                    ?stop transport:hasStopId ?stopId .
                    ?stop transport:hasStopName ?stopName .
                    FILTER (CONTAINS(LCASE(?stopName), LCASE("%s")))
                }
                LIMIT 10
                """, stationName);
            
            List<Map<String, String>> stops = query(stopQuery);
            
            String stopId = null;
            String stopName = stationName;
            if (stops != null && !stops.isEmpty()) {
                stopId = cleanRdfValue(stops.get(0).get("stopId"));
                stopName = cleanRdfValue(stops.get(0).get("stopName"));
                if (stopName == null) stopName = stationName;
            }
            
            // Query departures with actual times from TransportDeparture entities
            // Join with routes to get line and type information
            String mainQuery;
            if (stopId != null && !stopId.isEmpty()) {
                mainQuery = String.format("""
                    PREFIX transport: <http://transport.example.org/ontology#>
                    SELECT DISTINCT ?departure ?routeId ?line ?type ?routeName ?plannedTime ?actualTime ?direction ?platform ?tripId ?tripHeadsign
                    WHERE {
                        {
                            # Query actual departures with times
                            ?departure a transport:TransportDeparture .
                            ?departure transport:hasStopId ?stopIdVar .
                            FILTER (?stopIdVar = "%s")
                            OPTIONAL { ?departure transport:hasPlannedTime ?plannedTime }
                            OPTIONAL { ?departure transport:hasActualTime ?actualTime }
                            OPTIONAL { ?departure transport:hasDirection ?direction }
                            OPTIONAL { ?departure transport:hasPlatform ?platform }
                            OPTIONAL { ?departure transport:hasTripId ?tripId }
                            
                            # Join with trip to get routeId and direction (trip_headsign)
                            OPTIONAL {
                                ?trip a transport:TransportTrip .
                                ?trip transport:hasTripId ?tripId .
                                ?trip transport:hasRouteId ?routeId .
                                OPTIONAL { ?trip transport:hasName ?tripHeadsign }
                            }

                            # Join with route to get line and type (Directly via routeId from departure or trip)
                            OPTIONAL { 
                                ?route a transport:TransportRoute .
                                ?route transport:hasRouteId ?routeId .
                                OPTIONAL { ?route transport:hasRouteShortName ?line }
                                OPTIONAL { ?route transport:hasName ?routeName }
                                OPTIONAL { 
                                    ?route transport:hasType ?typeRaw .
                                    BIND(IF(?typeRaw = "rail", "Train",
                                         IF(?typeRaw = "bus", "Bus",
                                         IF(?typeRaw = "tram", "Tram",
                                         IF(?typeRaw = "subway", "Subway",
                                         IF(?typeRaw = "ferry", "Ferry", "Other"))))) AS ?type)
                                }
                            }
                        }
                        UNION
                        {
                            # Fallback: routes without actual departures (for stations without stop_times data)
                            ?route a transport:TransportRoute .
                            ?route transport:hasRouteId ?routeId .
                            OPTIONAL { ?route transport:hasRouteShortName ?line }
                            OPTIONAL { ?route transport:hasName ?routeName }
                            BIND(IF(?typeRaw = "Train" || ?typeRaw = "rail" || ?typeRaw = "2", "Train",
                                 IF(?typeRaw = "Bus" || ?typeRaw = "bus" || ?typeRaw = "3", "Bus",
                                 IF(?typeRaw = "Tram" || ?typeRaw = "tram" || ?typeRaw = "0", "Tram",
                                 IF(?typeRaw = "Subway" || ?typeRaw = "subway" || ?typeRaw = "1", "Subway",
                                 IF(?typeRaw = "Ferry" || ?typeRaw = "ferry" || ?typeRaw = "4", "Ferry", "Train"))))) AS ?type)
                            }
                        }
                    }
                    ORDER BY ?plannedTime ?actualTime ?line
                    LIMIT %d
                    OFFSET %d
                    """, stopId, limit, offset);
            } else {
                // No stopId available, just query routes
                mainQuery = String.format("""
                    PREFIX transport: <http://transport.example.org/ontology#>
                    SELECT DISTINCT ?routeId ?line ?type ?routeName
                    WHERE {
                        ?route a transport:TransportRoute .
                        ?route transport:hasRouteId ?routeId .
                        OPTIONAL { ?route transport:hasRouteShortName ?line }
                        OPTIONAL { ?route transport:hasName ?routeName }
                        OPTIONAL { 
                            ?route transport:hasType ?typeRaw .
                            BIND(IF(?typeRaw = "rail", "Train",
                                 IF(?typeRaw = "bus", "Bus",
                                 IF(?typeRaw = "tram", "Tram",
                                 IF(?typeRaw = "subway", "Subway",
                                 IF(?typeRaw = "ferry", "Ferry", "Other"))))) AS ?type)
                        }
                        BIND(?routeName AS ?direction)
                    }
                    ORDER BY ?line
                    LIMIT %d
                    OFFSET %d
                    """, limit, offset);
            }
            
            List<Map<String, String>> results = query(mainQuery);
            
            if (results == null || results.isEmpty()) {
                return new ArrayList<>();
            }
            
            // Add stop information to each result
            for (Map<String, String> result : results) {
                if (stopId != null) {
                    result.put("stopId", stopId);
                }
                result.put("stopName", stopName);
                // Ensure direction is set - prefer trip_headsign, then direction, then route name
                String direction = cleanRdfValue(result.get("tripHeadsign"));
                if (direction == null || direction.isEmpty()) {
                    direction = cleanRdfValue(result.get("direction"));
                }
                if (direction == null || direction.isEmpty()) {
                    String routeName = cleanRdfValue(result.get("routeName"));
                    if (routeName != null && !routeName.isEmpty()) {
                        direction = routeName;
                    } else {
                        // Generate a default direction based on line/route
                        String line = cleanRdfValue(result.get("line"));
                        String routeId = cleanRdfValue(result.get("routeId"));
                        if (line != null && !line.isEmpty() && !"N/A".equals(line)) {
                            direction = "Line " + line + " Destination";
                        } else if (routeId != null && !routeId.isEmpty()) {
                            direction = "Route " + routeId;
                        } else {
                            direction = "Unknown Destination";
                        }
                    }
                }
                result.put("direction", direction);
                result.put("tripHeadsign", direction); // Also set tripHeadsign for consistency
            }
            
            return results;
        } catch (Exception e) {
            System.err.println("queryDeparturesForStation: Exception occurred: " + e.getMessage());
            e.printStackTrace();
            return new ArrayList<>();
        }
    }
    
    // Overload without pagination for backward compatibility
    public List<Map<String, String>> queryDeparturesForStation(String stationName) {
        return queryDeparturesForStation(stationName, 100, 0);
    }
    
    /**
     * Queries departures for a specific stop ID (more reliable than name matching)
     * Constructs departures on-demand from ALL available routes and trips
     * @param stopId GTFS stop ID
     * @return List of departures with platform, direction, time
     */
    public List<Map<String, String>> queryDeparturesForStopId(String stopId, int limit, int offset) {
        // First, get the stop information
        String stopQuery = String.format("""
            PREFIX transport: <http://transport.example.org/ontology#>
            SELECT DISTINCT ?stopId ?stopName
            WHERE {
                ?stop a transport:TransportStop .
                ?stop transport:hasStopId ?stopId .
                FILTER (?stopId = "%s")
                OPTIONAL { ?stop transport:hasStopName ?stopName }
            }
            """, stopId);
        
        List<Map<String, String>> stops = query(stopQuery);
        String stopName = "Unknown Station";
        if (stops != null && !stops.isEmpty()) {
            String name = cleanRdfValue(stops.get(0).get("stopName"));
            if (name != null && !name.isEmpty()) {
                stopName = name;
            }
        }
        
        // Query departures with actual times from TransportDeparture entities
        String query = String.format("""
            PREFIX transport: <http://transport.example.org/ontology#>
            SELECT DISTINCT ?departure ?routeId ?line ?type ?routeName ?plannedTime ?actualTime ?direction ?platform ?tripId ?tripHeadsign
            WHERE {
                {
                    # Query actual departures with times
                    ?departure a transport:TransportDeparture .
                    ?departure transport:hasStopId ?stopIdVar .
                    FILTER (?stopIdVar = "%s")
                    OPTIONAL { ?departure transport:hasPlannedTime ?plannedTime }
                    OPTIONAL { ?departure transport:hasActualTime ?actualTime }
                    OPTIONAL { ?departure transport:hasDirection ?direction }
                    OPTIONAL { ?departure transport:hasPlatform ?platform }
                    OPTIONAL { ?departure transport:hasTripId ?tripId }
                    
                    # Join with trip to get route and direction (trip_headsign)
                    OPTIONAL {
                        ?trip a transport:TransportTrip .
                        ?trip transport:hasTripId ?tripId .
                        ?trip transport:hasRouteId ?routeId .
                        OPTIONAL { ?trip transport:hasName ?tripHeadsign }
                        
                        # Join with route to get line and type
                        ?route a transport:TransportRoute .
                        ?route transport:hasRouteId ?routeId .
                        OPTIONAL { ?route transport:hasRouteShortName ?line }
                        OPTIONAL { ?route transport:hasName ?routeName }
                        OPTIONAL { 
                            ?route transport:hasType ?typeRaw .
                            BIND(IF(?typeRaw = "Train" || ?typeRaw = "rail" || ?typeRaw = "2", "Train",
                                 IF(?typeRaw = "Bus" || ?typeRaw = "bus" || ?typeRaw = "3", "Bus",
                                 IF(?typeRaw = "Tram" || ?typeRaw = "tram" || ?typeRaw = "0", "Tram",
                                 IF(?typeRaw = "Subway" || ?typeRaw = "subway" || ?typeRaw = "1", "Subway",
                                 IF(?typeRaw = "Ferry" || ?typeRaw = "ferry" || ?typeRaw = "4", "Ferry", "Train"))))) AS ?type)
                        }
                    }
                }
                UNION
                {
                    # Fallback: routes without actual departures
                    ?route a transport:TransportRoute .
                    ?route transport:hasRouteId ?routeId .
                    OPTIONAL { ?route transport:hasRouteShortName ?line }
                    OPTIONAL { ?route transport:hasName ?routeName }
                    OPTIONAL { 
                        ?route transport:hasType ?typeRaw .
                        BIND(IF(?typeRaw = "Train" || ?typeRaw = "rail" || ?typeRaw = "2", "Train",
                             IF(?typeRaw = "Bus" || ?typeRaw = "bus" || ?typeRaw = "3", "Bus",
                             IF(?typeRaw = "Tram" || ?typeRaw = "tram" || ?typeRaw = "0", "Tram",
                             IF(?typeRaw = "Subway" || ?typeRaw = "subway" || ?typeRaw = "1", "Subway",
                             IF(?typeRaw = "Ferry" || ?typeRaw = "ferry" || ?typeRaw = "4", "Ferry", "Train"))))) AS ?type)
                    }
                }
            }
            ORDER BY ?plannedTime ?actualTime ?line
            LIMIT %d
            OFFSET %d
            """, stopId, limit, offset);
        
        List<Map<String, String>> results = query(query);
        
        // Add stop information to each result
        for (Map<String, String> result : results) {
            result.put("stopId", stopId);
            result.put("stopName", stopName);
            // Ensure direction is set - prefer trip_headsign, then direction, then route name
            String direction = cleanRdfValue(result.get("tripHeadsign"));
            if (direction == null || direction.isEmpty()) {
                direction = cleanRdfValue(result.get("direction"));
            }
            if (direction == null || direction.isEmpty()) {
                String routeName = cleanRdfValue(result.get("routeName"));
                if (routeName != null && !routeName.isEmpty()) {
                    direction = routeName;
                } else {
                    // Generate a default direction based on line/route
                    String line = cleanRdfValue(result.get("line"));
                    String routeId = cleanRdfValue(result.get("routeId"));
                    if (line != null && !line.isEmpty() && !"N/A".equals(line)) {
                        direction = "Line " + line + " Destination";
                    } else if (routeId != null && !routeId.isEmpty()) {
                        direction = "Route " + routeId;
                    } else {
                        direction = "Unknown Destination";
                    }
                }
            }
            result.put("direction", direction);
            result.put("tripHeadsign", direction); // Also set tripHeadsign for consistency
        }
        
        return results;
    }
    
    // Overload without pagination for backward compatibility
    public List<Map<String, String>> queryDeparturesForStopId(String stopId) {
        return queryDeparturesForStopId(stopId, 100, 0);
    }
    
    /**
     * Helper method to clean RDF literal values
     */
    private String cleanRdfValue(String value) {
        if (value == null || value.isEmpty()) {
            return null;
        }
        
        // Remove RDF literal formatting
        if (value.startsWith("\"") && value.contains("\"")) {
            int endQuote = value.indexOf("\"", 1);
            if (endQuote > 0) {
                value = value.substring(1, endQuote);
            }
        }
        
        return value.trim().isEmpty() ? null : value.trim();
    }
    
    /**
     * Clears all data from the knowledge graph
     */
    public void clearAll() {
        try {
            UpdateRequest update = UpdateFactory.create();
            update.add("DELETE WHERE { ?s ?p ?o }");
            connection.update(update);
        } catch (Exception e) {
            System.err.println("Error clearing data: " + e.getMessage());
            e.printStackTrace();
        }
    }
    
    /**
     * Converts a model to SPARQL INSERT DATA format
     */
    private String modelToSparqlInsert(Model model) {
        try {
            java.io.StringWriter writer = new java.io.StringWriter();
            model.write(writer, "N-TRIPLES");
            String ntriples = writer.toString();
            
            // N-TRIPLES format is already suitable for SPARQL INSERT DATA
            // Just need to ensure proper formatting
            return ntriples.trim().replace("\n", " ").replaceAll("\\s+", " ");
        } catch (Exception e) {
            System.err.println("Error converting model to SPARQL INSERT: " + e.getMessage());
            return "";
        }
    }
    
    /**
     * Converts a model to a string representation for SPARQL INSERT
     * Uses proper RDF serialization to Turtle format
     */
    private String modelToString(Model model) {
        try {
            java.io.StringWriter writer = new java.io.StringWriter();
            model.write(writer, "TURTLE");
            String turtle = writer.toString();
            
            // Remove prefixes and convert to SPARQL INSERT DATA format
            // Extract only the triples (everything after the prefixes)
            String[] lines = turtle.split("\n");
            StringBuilder triples = new StringBuilder();
            boolean inTriples = false;
            
            for (String line : lines) {
                line = line.trim();
                if (line.isEmpty() || line.startsWith("@prefix") || line.startsWith("#")) {
                    continue;
                }
                if (!inTriples && !line.isEmpty()) {
                    inTriples = true;
                }
                if (inTriples && !line.isEmpty()) {
                    triples.append(line).append(" ");
                }
            }
            
            return triples.toString().trim();
        } catch (Exception e) {
            System.err.println("Error converting model to string: " + e.getMessage());
            // Fallback: use RDF/XML serialization
            try {
                java.io.StringWriter writer = new java.io.StringWriter();
                model.write(writer, "RDF/XML");
                return writer.toString();
            } catch (Exception e2) {
                System.err.println("Fallback serialization also failed: " + e2.getMessage());
                return "";
            }
        }
    }
    
    /**
     * Closes the connection
     */
    public void close() {
        if (connection != null) {
            connection.close();
        }
    }
}

