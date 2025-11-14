package com.transport.pipeline;

import org.apache.jena.rdf.model.*;
import org.apache.jena.vocabulary.RDF;
import org.apache.jena.vocabulary.RDFS;
import org.apache.jena.vocabulary.XSD;

import java.util.List;
import java.util.Map;

/**
 * RDF Mapper
 * Core implementation using Apache Jena to convert processed raw data objects
 * into RDF triples according to the defined ontology.
 */
public class RdfMapper {
    
    private final Model model;
    private final String baseUri;
    private final Property hasName;
    private final Property hasType;
    private final Property hasStopId;
    private final Property hasStopName;
    private final Property hasDirection;
    private final Property hasPlannedTime;
    private final Property hasActualTime;
    private final Property hasDelay;
    private final Property hasPlatform;
    private final Property hasLine;
    private final Property hasLatitude;
    private final Property hasLongitude;
    
    // RDF Classes
    private final Resource TransportDeparture;
    private final Resource TransportStop;
    private final Resource TransportLine;
    
    public RdfMapper(String baseUri) {
        this.baseUri = baseUri;
        this.model = ModelFactory.createDefaultModel();
        
        // Define namespace
        String ns = baseUri + "#";
        model.setNsPrefix("transport", ns);
        model.setNsPrefix("rdf", RDF.getURI());
        model.setNsPrefix("rdfs", RDFS.getURI());
        
        // Define properties
        hasName = model.createProperty(ns + "hasName");
        hasType = model.createProperty(ns + "hasType");
        hasStopId = model.createProperty(ns + "hasStopId");
        hasStopName = model.createProperty(ns + "hasStopName");
        hasDirection = model.createProperty(ns + "hasDirection");
        hasPlannedTime = model.createProperty(ns + "hasPlannedTime");
        hasActualTime = model.createProperty(ns + "hasActualTime");
        hasDelay = model.createProperty(ns + "hasDelay");
        hasPlatform = model.createProperty(ns + "hasPlatform");
        hasLine = model.createProperty(ns + "hasLine");
        hasLatitude = model.createProperty(ns + "hasLatitude");
        hasLongitude = model.createProperty(ns + "hasLongitude");
        
        // Define classes
        TransportDeparture = model.createResource(ns + "TransportDeparture");
        TransportStop = model.createResource(ns + "TransportStop");
        TransportLine = model.createResource(ns + "TransportLine");
    }
    
    /**
     * Maps a list of processed transport data to RDF triples
     * @param data List of processed transport data objects
     * @return Jena Model containing RDF triples
     */
    public Model mapToRdf(List<Map<String, Object>> data) {
        for (Map<String, Object> item : data) {
            mapTransportItem(item);
        }
        return model;
    }
    
    /**
     * Maps a single transport item to RDF
     * @param item Transport data item
     */
    private void mapTransportItem(Map<String, Object> item) {
        // Create a unique resource for this departure
        String departureId = generateId(item);
        Resource departure = model.createResource(baseUri + "/departure/" + departureId);
        
        // Set type
        departure.addProperty(RDF.type, TransportDeparture);
        
        // Map properties
        addPropertyIfNotNull(departure, hasName, item.get("name"));
        addPropertyIfNotNull(departure, hasType, item.get("type"));
        addPropertyIfNotNull(departure, hasStopId, item.get("stopId"));
        addPropertyIfNotNull(departure, hasStopName, item.get("stopName"));
        addPropertyIfNotNull(departure, hasDirection, item.get("direction"));
        addPropertyIfNotNull(departure, hasPlannedTime, item.get("plannedTime"));
        addPropertyIfNotNull(departure, hasActualTime, item.get("actualTime"));
        addPropertyIfNotNull(departure, hasDelay, item.get("delay"));
        addPropertyIfNotNull(departure, hasPlatform, item.get("platform"));
        addPropertyIfNotNull(departure, hasLine, item.get("line"));
        addPropertyIfNotNull(departure, hasLatitude, item.get("latitude"));
        addPropertyIfNotNull(departure, hasLongitude, item.get("longitude"));
        
        // Create related resources if needed
        if (item.containsKey("stopId")) {
            Resource stop = model.createResource(baseUri + "/stop/" + item.get("stopId"));
            stop.addProperty(RDF.type, TransportStop);
            addPropertyIfNotNull(stop, hasName, item.get("stopName"));
            addPropertyIfNotNull(stop, hasLatitude, item.get("latitude"));
            addPropertyIfNotNull(stop, hasLongitude, item.get("longitude"));
        }
        
        if (item.containsKey("line")) {
            Resource line = model.createResource(baseUri + "/line/" + sanitizeId(item.get("line").toString()));
            line.addProperty(RDF.type, TransportLine);
            addPropertyIfNotNull(line, hasName, item.get("line"));
        }
    }
    
    /**
     * Adds a property to a resource if the value is not null
     */
    private void addPropertyIfNotNull(Resource resource, Property property, Object value) {
        if (value != null) {
            if (value instanceof Number) {
                Literal literal = model.createTypedLiteral(value, XSD.getURI() + 
                    (value instanceof Integer ? "integer" : "double"));
                resource.addProperty(property, literal);
            } else {
                resource.addProperty(property, value.toString());
            }
        }
    }
    
    /**
     * Generates a unique ID for a transport item
     */
    private String generateId(Map<String, Object> item) {
        StringBuilder id = new StringBuilder();
        if (item.containsKey("stopId")) {
            id.append(sanitizeId(item.get("stopId").toString()));
        }
        if (item.containsKey("plannedTime")) {
            id.append("_").append(sanitizeId(item.get("plannedTime").toString()));
        }
        if (item.containsKey("line")) {
            id.append("_").append(sanitizeId(item.get("line").toString()));
        }
        return id.length() > 0 ? id.toString() : String.valueOf(System.currentTimeMillis());
    }
    
    /**
     * Sanitizes a string to be used as an ID
     */
    private String sanitizeId(String id) {
        return id.replaceAll("[^a-zA-Z0-9]", "_");
    }
    
    /**
     * Gets the RDF model
     */
    public Model getModel() {
        return model;
    }
    
    /**
     * Exports the model to Turtle format
     */
    public String toTurtle() {
        return model.toString();
    }
}

