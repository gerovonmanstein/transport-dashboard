package com.transport.pipeline;

import org.apache.hc.client5.http.classic.methods.HttpGet;
import org.apache.hc.client5.http.impl.classic.CloseableHttpClient;
import org.apache.hc.client5.http.impl.classic.CloseableHttpResponse;
import org.apache.hc.client5.http.impl.classic.HttpClients;
import org.apache.hc.core5.http.HttpEntity;
import org.apache.hc.core5.http.ParseException;
import org.apache.hc.core5.http.io.entity.EntityUtils;

import java.io.IOException;
import java.nio.charset.StandardCharsets;

/**
 * API Connector
 * Handles raw GET requests to public transport APIs (e.g., Deutsche Bahn, Flixbus)
 * for information such as live updates, routes, or stops.
 */
public class ApiConnector {
    
    private final CloseableHttpClient httpClient;
    private final String apiBaseUrl;
    private final String apiKey;
    
    public ApiConnector(String apiBaseUrl, String apiKey) {
        this.apiBaseUrl = apiBaseUrl;
        this.apiKey = apiKey;
        this.httpClient = HttpClients.createDefault();
    }
    
    /**
     * Fetches data from the API endpoint
     * @param endpoint API endpoint path (e.g., "/departureBoard", "/location")
     * @return Raw JSON/XML response as string
     * @throws IOException if the request fails
     */
    public String fetchData(String endpoint) throws IOException, ParseException {
        String fullUrl = apiBaseUrl + endpoint;
        HttpGet request = new HttpGet(fullUrl);
        
        // Add API key header if available
        if (apiKey != null && !apiKey.isEmpty()) {
            request.setHeader("Authorization", "Bearer " + apiKey);
            request.setHeader("X-RapidAPI-Key", apiKey); // For RapidAPI services
        }
        
        request.setHeader("Accept", "application/json");
        
        try (CloseableHttpResponse response = httpClient.execute(request)) {
            HttpEntity entity = response.getEntity();
            if (entity != null) {
                return EntityUtils.toString(entity, StandardCharsets.UTF_8);
            } else {
                throw new IOException("Empty response from API");
            }
        }
    }
    
    /**
     * Fetches departure board data for a specific station
     * @param stationId Station identifier
     * @return JSON response with departure information
     * @throws IOException if the request fails
     */
    public String fetchDepartureBoard(String stationId) throws IOException, ParseException {
        String endpoint = "/departureBoard/" + stationId;
        return fetchData(endpoint);
    }
    
    /**
     * Fetches location data based on query
     * @param query Location search query
     * @return JSON response with location information
     * @throws IOException if the request fails
     */
    public String fetchLocations(String query) throws IOException, ParseException {
        String endpoint = "/location/" + query;
        return fetchData(endpoint);
    }
    
    /**
     * Fetches GTFS real-time data (vehicle positions, trip updates, alerts)
     * @param feedType Type of GTFS-RT feed: "vehicle_positions", "trip_updates", or "alerts"
     * @param region Region identifier (e.g., "bavaria", "baden-wuerttemberg")
     * @return Raw response (JSON or Protocol Buffer)
     * @throws IOException if the request fails
     */
    public String fetchGtfsRealtime(String feedType, String region) throws IOException, ParseException {
        // GTFS.de typically provides endpoints like:
        // /api/v1/{region}/gtfs-rt/{feedType}
        String endpoint = String.format("/api/v1/%s/gtfs-rt/%s", region, feedType);
        HttpGet request = new HttpGet(apiBaseUrl + endpoint);
        
        // GTFS-RT can be Protocol Buffers or JSON
        request.setHeader("Accept", "application/x-protobuf, application/json");
        if (apiKey != null && !apiKey.isEmpty()) {
            request.setHeader("Authorization", "Bearer " + apiKey);
        }
        
        try (CloseableHttpResponse response = httpClient.execute(request)) {
            HttpEntity entity = response.getEntity();
            if (entity != null) {
                return EntityUtils.toString(entity, StandardCharsets.UTF_8);
            } else {
                throw new IOException("Empty response from GTFS API");
            }
        }
    }
    
    /**
     * Fetches GTFS static data (stops, routes, trips)
     * @param dataType Type of static data: "stops", "routes", "trips", "stop_times"
     * @param region Region identifier
     * @return CSV or JSON response
     * @throws IOException if the request fails
     */
    public String fetchGtfsStatic(String dataType, String region) throws IOException, ParseException {
        String endpoint = String.format("/api/v1/%s/gtfs/%s", region, dataType);
        HttpGet request = new HttpGet(apiBaseUrl + endpoint);
        
        request.setHeader("Accept", "text/csv, application/json");
        if (apiKey != null && !apiKey.isEmpty()) {
            request.setHeader("Authorization", "Bearer " + apiKey);
        }
        
        try (CloseableHttpResponse response = httpClient.execute(request)) {
            HttpEntity entity = response.getEntity();
            if (entity != null) {
                return EntityUtils.toString(entity, StandardCharsets.UTF_8);
            } else {
                throw new IOException("Empty response from GTFS API");
            }
        }
    }
    
    /**
     * Fetches departure information for a stop using GTFS data
     * @param stopId GTFS stop ID
     * @param region Region identifier
     * @return JSON response with departure information
     * @throws IOException if the request fails
     */
    public String fetchGtfsDepartures(String stopId, String region) throws IOException, ParseException {
        String endpoint = String.format("/api/v1/%s/departures/%s", region, stopId);
        return fetchData(endpoint);
    }
    
    /**
     * Closes the HTTP client
     */
    public void close() throws IOException {
        httpClient.close();
    }
}

