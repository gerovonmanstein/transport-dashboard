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
        this.connection = RDFConnectionRemote.create()
                .destination(queryEndpoint)
                .queryEndpoint(queryEndpoint)
                .updateEndpoint(updateEndpoint)
                .build();
    }
    
    /**
     * Stores an RDF model in the knowledge graph
     * @param model Jena Model containing RDF triples
     */
    public void storeModel(Model model) {
        try {
            UpdateRequest update = UpdateFactory.create();
            update.add("INSERT DATA { " + modelToString(model) + " }");
            connection.update(update);
        } catch (Exception e) {
            System.err.println("Error storing model: " + e.getMessage());
            e.printStackTrace();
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
                            result.put(varName, solution.get(varName).toString());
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
     * @param stationName Station name filter
     * @return List of departure data
     */
    public List<Map<String, String>> queryDeparturesByStation(String stationName) {
        String query = String.format("""
            PREFIX transport: <http://transport.example.org/ontology#>
            SELECT ?departure ?name ?type ?stopName ?direction ?plannedTime ?actualTime ?delay ?platform ?line
            WHERE {
                ?departure a transport:TransportDeparture .
                ?departure transport:hasStopName ?stopName .
                ?departure transport:hasName ?name .
                ?departure transport:hasType ?type .
                OPTIONAL { ?departure transport:hasDirection ?direction }
                OPTIONAL { ?departure transport:hasPlannedTime ?plannedTime }
                OPTIONAL { ?departure transport:hasActualTime ?actualTime }
                OPTIONAL { ?departure transport:hasDelay ?delay }
                OPTIONAL { ?departure transport:hasPlatform ?platform }
                OPTIONAL { ?departure transport:hasLine ?line }
                FILTER (CONTAINS(LCASE(?stopName), LCASE("%s")))
            }
            ORDER BY ?plannedTime
            """, stationName);
        
        return query(query);
    }
    
    /**
     * Queries for all departures
     * @return List of all departure data
     */
    public List<Map<String, String>> queryAllDepartures() {
        String query = """
            PREFIX transport: <http://transport.example.org/ontology#>
            SELECT ?departure ?name ?type ?stopName ?direction ?plannedTime ?actualTime ?delay ?platform ?line
            WHERE {
                ?departure a transport:TransportDeparture .
                ?departure transport:hasStopName ?stopName .
                ?departure transport:hasName ?name .
                ?departure transport:hasType ?type .
                OPTIONAL { ?departure transport:hasDirection ?direction }
                OPTIONAL { ?departure transport:hasPlannedTime ?plannedTime }
                OPTIONAL { ?departure transport:hasActualTime ?actualTime }
                OPTIONAL { ?departure transport:hasDelay ?delay }
                OPTIONAL { ?departure transport:hasPlatform ?platform }
                OPTIONAL { ?departure transport:hasLine ?line }
            }
            ORDER BY ?plannedTime
            LIMIT 100
            """;
        
        return query(query);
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
     * Converts a model to a string representation for SPARQL INSERT
     */
    private String modelToString(Model model) {
        // This is a simplified version - in production, use proper serialization
        return model.toString();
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

