package com.transport.pipeline;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Data Processor
 * Handles filtering and cleaning of raw JSON/XML responses from the API.
 */
public class DataProcessor {
    
    private final ObjectMapper objectMapper;
    
    public DataProcessor() {
        this.objectMapper = new ObjectMapper();
    }
    
    /**
     * Processes raw JSON response and extracts relevant transport data
     * @param rawJson Raw JSON string from API
     * @return List of processed transport data objects
     */
    public List<Map<String, Object>> processApiResponse(String rawJson) {
        List<Map<String, Object>> processedData = new ArrayList<>();
        
        try {
            JsonNode rootNode = objectMapper.readTree(rawJson);
            
            // Handle different API response structures
            if (rootNode.has("Departure")) {
                // Deutsche Bahn API format
                JsonNode departures = rootNode.get("Departure");
                if (departures.isArray()) {
                    for (JsonNode departure : departures) {
                        processedData.add(processDeparture(departure));
                    }
                }
            } else if (rootNode.has("departures")) {
                // Alternative API format
                JsonNode departures = rootNode.get("departures");
                if (departures.isArray()) {
                    for (JsonNode departure : departures) {
                        processedData.add(processDeparture(departure));
                    }
                }
            } else if (rootNode.isArray()) {
                // Root is an array
                for (JsonNode item : rootNode) {
                    processedData.add(processTransportItem(item));
                }
            }
            
        } catch (Exception e) {
            System.err.println("Error processing API response: " + e.getMessage());
            e.printStackTrace();
        }
        
        return processedData;
    }
    
    /**
     * Processes a single departure entry
     * @param departureNode JSON node representing a departure
     * @return Map with cleaned departure data
     */
    private Map<String, Object> processDeparture(JsonNode departureNode) {
        Map<String, Object> departure = new HashMap<>();
        
        // Extract common fields with null checks
        departure.put("name", getTextValue(departureNode, "name"));
        departure.put("type", getTextValue(departureNode, "type"));
        departure.put("stopId", getTextValue(departureNode, "stopId"));
        departure.put("stopName", getTextValue(departureNode, "stopName"));
        departure.put("direction", getTextValue(departureNode, "direction"));
        departure.put("plannedTime", getTextValue(departureNode, "plannedTime"));
        departure.put("actualTime", getTextValue(departureNode, "actualTime"));
        departure.put("delay", getIntValue(departureNode, "delay"));
        departure.put("platform", getTextValue(departureNode, "platform"));
        departure.put("line", getTextValue(departureNode, "line"));
        
        return departure;
    }
    
    /**
     * Processes a generic transport item
     * @param itemNode JSON node representing a transport item
     * @return Map with cleaned transport data
     */
    private Map<String, Object> processTransportItem(JsonNode itemNode) {
        Map<String, Object> item = new HashMap<>();
        
        // Extract all relevant fields
        item.put("id", getTextValue(itemNode, "id"));
        item.put("name", getTextValue(itemNode, "name"));
        item.put("type", getTextValue(itemNode, "type"));
        item.put("latitude", getDoubleValue(itemNode, "latitude"));
        item.put("longitude", getDoubleValue(itemNode, "longitude"));
        
        return item;
    }
    
    /**
     * Filters processed data based on criteria
     * @param data List of processed transport data
     * @param filters Filter criteria (station, type, time range)
     * @return Filtered list of transport data
     */
    public List<Map<String, Object>> filterData(List<Map<String, Object>> data, Map<String, Object> filters) {
        List<Map<String, Object>> filtered = new ArrayList<>();
        
        for (Map<String, Object> item : data) {
            boolean matches = true;
            
            if (filters.containsKey("station") && filters.get("station") != null) {
                String stationFilter = filters.get("station").toString().toLowerCase();
                String stopName = item.getOrDefault("stopName", "").toString().toLowerCase();
                if (!stopName.contains(stationFilter)) {
                    matches = false;
                }
            }
            
            if (filters.containsKey("transportType") && filters.get("transportType") != null) {
                String typeFilter = filters.get("transportType").toString();
                String type = item.getOrDefault("type", "").toString();
                if (!type.equalsIgnoreCase(typeFilter)) {
                    matches = false;
                }
            }
            
            if (matches) {
                filtered.add(item);
            }
        }
        
        return filtered;
    }
    
    // Helper methods for safe JSON value extraction
    private String getTextValue(JsonNode node, String field) {
        if (node.has(field) && !node.get(field).isNull()) {
            return node.get(field).asText();
        }
        return null;
    }
    
    private Integer getIntValue(JsonNode node, String field) {
        if (node.has(field) && !node.get(field).isNull()) {
            return node.get(field).asInt();
        }
        return null;
    }
    
    private Double getDoubleValue(JsonNode node, String field) {
        if (node.has(field) && !node.get(field).isNull()) {
            return node.get(field).asDouble();
        }
        return null;
    }
}

