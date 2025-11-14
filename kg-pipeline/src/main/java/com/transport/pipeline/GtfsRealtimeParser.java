package com.transport.pipeline;

import com.google.transit.realtime.GtfsRealtime.*;
import org.apache.jena.rdf.model.Model;
import org.apache.jena.rdf.model.ModelFactory;
import org.apache.jena.rdf.model.Resource;
import org.apache.jena.vocabulary.RDF;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * GTFS Realtime Parser
 * Parses GTFS-RT protobuf feeds and converts to structured data
 * Supports TripUpdates, Alerts, and VehiclePositions
 */
public class GtfsRealtimeParser {
    
    private final String ontologyBaseUri;
    
    public GtfsRealtimeParser(String ontologyBaseUri) {
        this.ontologyBaseUri = ontologyBaseUri;
    }
    
    /**
     * Parses GTFS-RT protobuf feed
     * @param feedData Raw protobuf bytes
     * @return Parsed data with TripUpdates, Alerts, and VehiclePositions
     */
    public RealtimeData parseFeed(byte[] feedData) throws Exception {
        RealtimeData data = new RealtimeData();
        
        try (InputStream inputStream = new ByteArrayInputStream(feedData)) {
            FeedMessage feed = FeedMessage.parseFrom(inputStream);
            
            FeedHeader header = feed.getHeader();
            data.setTimestamp(header.getTimestamp());
            data.setVersion(header.getGtfsRealtimeVersion());
            
            System.out.println("Parsing GTFS-RT feed:");
            System.out.println("  Version: " + header.getGtfsRealtimeVersion());
            System.out.println("  Timestamp: " + header.getTimestamp());
            System.out.println("  Entities: " + feed.getEntityCount());
            
            // Process all entities
            for (FeedEntity entity : feed.getEntityList()) {
                String entityId = entity.getId();
                
                if (entity.hasTripUpdate()) {
                    TripUpdate tripUpdate = entity.getTripUpdate();
                    Map<String, Object> update = processTripUpdate(entityId, tripUpdate);
                    data.addTripUpdate(update);
                }
                
                if (entity.hasAlert()) {
                    Alert alert = entity.getAlert();
                    Map<String, Object> alertData = processAlert(entityId, alert);
                    data.addAlert(alertData);
                }
                
                if (entity.hasVehicle()) {
                    VehiclePosition vehicle = entity.getVehicle();
                    Map<String, Object> vehicleData = processVehicle(entityId, vehicle);
                    data.addVehicle(vehicleData);
                }
            }
            
            System.out.println("Parsed: " + data.getTripUpdates().size() + " trip updates, " +
                             data.getAlerts().size() + " alerts, " +
                             data.getVehicles().size() + " vehicles");
            
            return data;
        }
    }
    
    /**
     * Processes a TripUpdate entity
     */
    private Map<String, Object> processTripUpdate(String entityId, TripUpdate tripUpdate) {
        Map<String, Object> update = new HashMap<>();
        update.put("id", entityId);
        update.put("type", "TripUpdate");
        
        if (tripUpdate.hasTrip()) {
            TripDescriptor trip = tripUpdate.getTrip();
            if (trip.hasTripId()) update.put("tripId", trip.getTripId());
            if (trip.hasRouteId()) update.put("routeId", trip.getRouteId());
            if (trip.hasDirectionId()) update.put("directionId", trip.getDirectionId());
            if (trip.hasStartTime()) update.put("startTime", trip.getStartTime());
            if (trip.hasStartDate()) update.put("startDate", trip.getStartDate());
        }
        
        if (tripUpdate.hasVehicle()) {
            VehicleDescriptor vehicle = tripUpdate.getVehicle();
            if (vehicle.hasId()) update.put("vehicleId", vehicle.getId());
            if (vehicle.hasLabel()) update.put("vehicleLabel", vehicle.getLabel());
        }
        
        // Process stop time updates (delays, cancellations)
        List<Map<String, Object>> stopUpdates = new ArrayList<>();
        for (TripUpdate.StopTimeUpdate stopTimeUpdate : tripUpdate.getStopTimeUpdateList()) {
            Map<String, Object> stopUpdate = new HashMap<>();
            
            if (stopTimeUpdate.hasStopId()) {
                stopUpdate.put("stopId", stopTimeUpdate.getStopId());
            }
            if (stopTimeUpdate.hasStopSequence()) {
                stopUpdate.put("stopSequence", stopTimeUpdate.getStopSequence());
            }
            
            if (stopTimeUpdate.hasArrival()) {
                TripUpdate.StopTimeEvent arrival = stopTimeUpdate.getArrival();
                if (arrival.hasTime()) stopUpdate.put("arrivalTime", arrival.getTime());
                if (arrival.hasDelay()) stopUpdate.put("arrivalDelay", arrival.getDelay());
            }
            
            if (stopTimeUpdate.hasDeparture()) {
                TripUpdate.StopTimeEvent departure = stopTimeUpdate.getDeparture();
                if (departure.hasTime()) stopUpdate.put("departureTime", departure.getTime());
                if (departure.hasDelay()) stopUpdate.put("departureDelay", departure.getDelay());
            }
            
            if (stopTimeUpdate.hasScheduleRelationship()) {
                stopUpdate.put("scheduleRelationship", stopTimeUpdate.getScheduleRelationship().toString());
            }
            
            stopUpdates.add(stopUpdate);
        }
        update.put("stopTimeUpdates", stopUpdates);
        
        if (tripUpdate.hasTimestamp()) {
            update.put("timestamp", tripUpdate.getTimestamp());
        }
        if (tripUpdate.hasDelay()) {
            update.put("delay", tripUpdate.getDelay());
        }
        
        return update;
    }
    
    /**
     * Processes an Alert entity
     */
    private Map<String, Object> processAlert(String entityId, Alert alert) {
        Map<String, Object> alertData = new HashMap<>();
        alertData.put("id", entityId);
        alertData.put("type", "Alert");
        
        // Active periods
        List<Map<String, Object>> activePeriods = new ArrayList<>();
        for (TimeRange activePeriod : alert.getActivePeriodList()) {
            Map<String, Object> period = new HashMap<>();
            if (activePeriod.hasStart()) period.put("start", activePeriod.getStart());
            if (activePeriod.hasEnd()) period.put("end", activePeriod.getEnd());
            activePeriods.add(period);
        }
        alertData.put("activePeriods", activePeriods);
        
        // Informed entities (affected routes, trips, stops)
        List<Map<String, Object>> informedEntities = new ArrayList<>();
        for (EntitySelector informedEntity : alert.getInformedEntityList()) {
            Map<String, Object> entity = new HashMap<>();
            if (informedEntity.hasRouteId()) entity.put("routeId", informedEntity.getRouteId());
            if (informedEntity.hasStopId()) entity.put("stopId", informedEntity.getStopId());
            if (informedEntity.hasTrip()) {
                TripDescriptor trip = informedEntity.getTrip();
                if (trip.hasTripId()) entity.put("tripId", trip.getTripId());
                if (trip.hasRouteId()) entity.put("routeId", trip.getRouteId());
            }
            informedEntities.add(entity);
        }
        alertData.put("informedEntities", informedEntities);
        
        // Alert text
        if (alert.hasHeaderText()) {
            TranslatedString headerText = alert.getHeaderText();
            if (headerText.getTranslationCount() > 0) {
                alertData.put("headerText", headerText.getTranslation(0).getText());
                alertData.put("headerTextLanguage", headerText.getTranslation(0).getLanguage());
            }
        }
        
        if (alert.hasDescriptionText()) {
            TranslatedString descriptionText = alert.getDescriptionText();
            if (descriptionText.getTranslationCount() > 0) {
                alertData.put("descriptionText", descriptionText.getTranslation(0).getText());
                alertData.put("descriptionTextLanguage", descriptionText.getTranslation(0).getLanguage());
            }
        }
        
        if (alert.hasCause()) {
            alertData.put("cause", alert.getCause().toString());
        }
        if (alert.hasEffect()) {
            alertData.put("effect", alert.getEffect().toString());
        }
        
        return alertData;
    }
    
    /**
     * Processes a VehiclePosition entity
     */
    private Map<String, Object> processVehicle(String entityId, VehiclePosition vehicle) {
        Map<String, Object> vehicleData = new HashMap<>();
        vehicleData.put("id", entityId);
        vehicleData.put("type", "VehiclePosition");
        
        if (vehicle.hasTrip()) {
            TripDescriptor trip = vehicle.getTrip();
            if (trip.hasTripId()) vehicleData.put("tripId", trip.getTripId());
            if (trip.hasRouteId()) vehicleData.put("routeId", trip.getRouteId());
            if (trip.hasDirectionId()) vehicleData.put("directionId", trip.getDirectionId());
        }
        
        if (vehicle.hasVehicle()) {
            VehicleDescriptor vehicleDesc = vehicle.getVehicle();
            if (vehicleDesc.hasId()) vehicleData.put("vehicleId", vehicleDesc.getId());
            if (vehicleDesc.hasLabel()) vehicleData.put("vehicleLabel", vehicleDesc.getLabel());
            if (vehicleDesc.hasLicensePlate()) vehicleData.put("licensePlate", vehicleDesc.getLicensePlate());
        }
        
        if (vehicle.hasPosition()) {
            Position position = vehicle.getPosition();
            if (position.hasLatitude()) vehicleData.put("latitude", position.getLatitude());
            if (position.hasLongitude()) vehicleData.put("longitude", position.getLongitude());
            if (position.hasBearing()) vehicleData.put("bearing", position.getBearing());
            if (position.hasSpeed()) vehicleData.put("speed", position.getSpeed());
        }
        
        if (vehicle.hasCurrentStopSequence()) {
            vehicleData.put("currentStopSequence", vehicle.getCurrentStopSequence());
        }
        if (vehicle.hasStopId()) {
            vehicleData.put("stopId", vehicle.getStopId());
        }
        if (vehicle.hasCurrentStatus()) {
            vehicleData.put("currentStatus", vehicle.getCurrentStatus().toString());
        }
        if (vehicle.hasTimestamp()) {
            vehicleData.put("timestamp", vehicle.getTimestamp());
        }
        if (vehicle.hasCongestionLevel()) {
            vehicleData.put("congestionLevel", vehicle.getCongestionLevel().toString());
        }
        if (vehicle.hasOccupancyStatus()) {
            vehicleData.put("occupancyStatus", vehicle.getOccupancyStatus().toString());
        }
        
        return vehicleData;
    }
    
    /**
     * Converts parsed data to RDF model
     */
    public Model toRdfModel(RealtimeData data) {
        Model model = ModelFactory.createDefaultModel();
        model.setNsPrefix("transport", ontologyBaseUri + "#");
        model.setNsPrefix("rdf", RDF.uri);
        
        // Convert TripUpdates
        for (Map<String, Object> update : data.getTripUpdates()) {
            String resourceUri = ontologyBaseUri + "#TripUpdate_" + update.get("id");
            Resource resource = model.createResource(resourceUri);
            resource.addProperty(RDF.type, model.createResource(ontologyBaseUri + "#TransportTripUpdate"));
            
            addProperties(model, resource, update);
        }
        
        // Convert Alerts
        for (Map<String, Object> alert : data.getAlerts()) {
            String resourceUri = ontologyBaseUri + "#Alert_" + alert.get("id");
            Resource resource = model.createResource(resourceUri);
            resource.addProperty(RDF.type, model.createResource(ontologyBaseUri + "#TransportAlert"));
            
            addProperties(model, resource, alert);
        }
        
        // Convert VehiclePositions
        for (Map<String, Object> vehicle : data.getVehicles()) {
            String resourceUri = ontologyBaseUri + "#Vehicle_" + vehicle.get("id");
            Resource resource = model.createResource(resourceUri);
            resource.addProperty(RDF.type, model.createResource(ontologyBaseUri + "#TransportVehicle"));
            
            addProperties(model, resource, vehicle);
        }
        
        return model;
    }
    
    private void addProperties(Model model, Resource resource, Map<String, Object> data) {
        for (Map.Entry<String, Object> entry : data.entrySet()) {
            String key = entry.getKey();
            Object value = entry.getValue();
            
            if (value != null && !key.equals("id") && !key.equals("type")) {
                String propertyUri = ontologyBaseUri + "#" + key;
                if (value instanceof List) {
                    // Handle lists (e.g., stopTimeUpdates)
                    for (Object item : (List<?>) value) {
                        if (item instanceof Map) {
                            // Nested maps - could be handled recursively
                        }
                    }
                } else {
                    resource.addProperty(
                        model.createProperty(propertyUri),
                        value.toString()
                    );
                }
            }
        }
    }
    
    /**
     * Container class for parsed real-time data
     */
    public static class RealtimeData {
        private long timestamp;
        private String version;
        private List<Map<String, Object>> tripUpdates = new ArrayList<>();
        private List<Map<String, Object>> alerts = new ArrayList<>();
        private List<Map<String, Object>> vehicles = new ArrayList<>();
        
        public void setTimestamp(long timestamp) { this.timestamp = timestamp; }
        public long getTimestamp() { return timestamp; }
        
        public void setVersion(String version) { this.version = version; }
        public String getVersion() { return version; }
        
        public void addTripUpdate(Map<String, Object> update) { tripUpdates.add(update); }
        public List<Map<String, Object>> getTripUpdates() { return tripUpdates; }
        
        public void addAlert(Map<String, Object> alert) { alerts.add(alert); }
        public List<Map<String, Object>> getAlerts() { return alerts; }
        
        public void addVehicle(Map<String, Object> vehicle) { vehicles.add(vehicle); }
        public List<Map<String, Object>> getVehicles() { return vehicles; }
    }
}

