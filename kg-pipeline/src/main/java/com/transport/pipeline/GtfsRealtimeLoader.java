package com.transport.pipeline;

import org.apache.jena.rdf.model.Model;
import org.apache.jena.rdf.model.ModelFactory;
import org.apache.jena.vocabulary.RDF;
import org.apache.jena.vocabulary.RDFS;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * GTFS Realtime Loader
 * Downloads and parses GTFS-RT protobuf feeds
 * Converts real-time data (TripUpdates, Alerts) to RDF
 * 
 * Note: Full protobuf parsing requires generated classes from gtfs-realtime.proto
 * Currently downloads the feed - parsing will be added after protobuf generation
 */
public class GtfsRealtimeLoader {
    
    private final String ontologyBaseUri;
    private Model model;
    
    public GtfsRealtimeLoader(String ontologyBaseUri) {
        this.ontologyBaseUri = ontologyBaseUri;
        this.model = ModelFactory.createDefaultModel();
        setupNamespaces();
    }
    
    private void setupNamespaces() {
        model.setNsPrefix("transport", ontologyBaseUri + "#");
        model.setNsPrefix("rdf", RDF.uri);
        model.setNsPrefix("rdfs", RDFS.uri);
    }
    
    /**
     * Downloads and loads GTFS-RT feed from URL
     * @param feedUrl URL to the GTFS-RT protobuf feed
     * @return Number of entities processed
     */
    public int loadRealtimeFeed(String feedUrl) {
        try {
            System.out.println("Downloading GTFS-RT feed from: " + feedUrl);
            
            // Download the feed
            GtfsRealtimeDownloader downloader = new GtfsRealtimeDownloader();
            byte[] feedData = downloader.downloadFeed(feedUrl);
            
            System.out.println("GTFS-RT feed downloaded: " + feedData.length + " bytes");
            
            // Parse the protobuf feed
            GtfsRealtimeParser parser = new GtfsRealtimeParser(ontologyBaseUri);
            
            // Load static data for route lookup (line names)
            try {
                // Use ../data/gtfs because server runs in server/ directory
                String gtfsPath = new java.io.File("../data/gtfs").getAbsolutePath();
                System.out.println("Loading static GTFS data for route lookup from: " + gtfsPath);
                parser.loadStaticData(gtfsPath);
            } catch (Exception e) {
                System.err.println("Warning: Could not load static GTFS data for route lookup: " + e.getMessage());
            }
            
            GtfsRealtimeParser.RealtimeData realtimeData = parser.parseFeed(feedData);
            
            // Convert to RDF model
            Model parsedModel = parser.toRdfModel(realtimeData);
            
            // Merge with existing model
            model.add(parsedModel);
            
            int totalEntities = realtimeData.getTripUpdates().size() + 
                              realtimeData.getAlerts().size() + 
                              realtimeData.getVehicles().size();
            
            System.out.println("Successfully parsed and converted " + totalEntities + " real-time entities to RDF");
            
            return totalEntities;
            
        } catch (Exception e) {
            System.err.println("Error loading GTFS-RT feed: " + e.getMessage());
            e.printStackTrace();
            return 0;
        }
    }
    
    /**
     * Gets parsed real-time data as a list (for direct use without RDF)
     */
    public GtfsRealtimeParser.RealtimeData getParsedData(String feedUrl) {
        try {
            GtfsRealtimeDownloader downloader = new GtfsRealtimeDownloader();
            byte[] feedData = downloader.downloadFeed(feedUrl);
            
            GtfsRealtimeParser parser = new GtfsRealtimeParser(ontologyBaseUri);
            
            // Load static data for route lookup
            try {
                String gtfsPath = new java.io.File("../data/gtfs").getAbsolutePath();
                parser.loadStaticData(gtfsPath);
            } catch (Exception e) {
                System.err.println("Warning: Could not load static GTFS data: " + e.getMessage());
            }
            
            return parser.parseFeed(feedData);
        } catch (Exception e) {
            System.err.println("Error parsing GTFS-RT feed: " + e.getMessage());
            e.printStackTrace();
            return null;
        }
    }
    
    /**
     * Gets the RDF model with all processed data
     */
    public Model getModel() {
        return model;
    }
    
    /**
     * Resets the model (for fresh loads)
     */
    public void resetModel() {
        this.model = ModelFactory.createDefaultModel();
        setupNamespaces();
    }
    
    /**
     * Converts processed data to a list format for compatibility
     */
    public List<Map<String, Object>> toListFormat() {
        List<Map<String, Object>> results = new ArrayList<>();
        // This would require iterating through the RDF model
        // For now, return empty list - the RDF model will be used directly
        return results;
    }
}
