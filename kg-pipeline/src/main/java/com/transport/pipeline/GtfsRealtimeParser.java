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
    private Map<String, String> tripToRoute = new HashMap<>();  // tripId -> routeId
    private Map<String, String> routeToShortName = new HashMap<>();  // routeId -> route_short_name
    private final java.util.Set<String> iceRouteIds = new java.util.HashSet<>(); // Kept for API compat but unused


    
    public GtfsRealtimeParser(String ontologyBaseUri) {
        this.ontologyBaseUri = ontologyBaseUri;
    }
    
    /**
     * Load GTFS static data for route lookup
     * @param gtfsDirectory Path to GTFS directory containing trips.txt and routes.txt
     */
    public void loadStaticData(String gtfsDirectory) {
        System.out.println("=== Loading GTFS static data from: " + gtfsDirectory + " ===");
        try {
            java.io.File dir = new java.io.File(gtfsDirectory);
            System.out.println("Directory absolute path: " + dir.getAbsolutePath());
            System.out.println("Directory exists: " + dir.exists());
            if (!dir.exists()) {
                System.err.println("GTFS directory not found: " + gtfsDirectory);
                return;
            }
            
            /* Trips loading moved after routes to support filtering */
            
            // Load routes.txt: routeId -> route_short_name
            java.io.File routesFile = new java.io.File(dir, "routes.txt");
            if (routesFile.exists()) {
                try (java.io.BufferedReader reader = new java.io.BufferedReader(
                        new java.io.FileReader(routesFile, java.nio.charset.StandardCharsets.UTF_8))) {
                    String header = reader.readLine();
                    if (header != null) {
                        String[] headers = header.split(",");
                        int routeIdIdx = -1, shortNameIdx = -1;
                        for (int i = 0; i < headers.length; i++) {
                            if (headers[i].trim().equals("route_id")) routeIdIdx = i;
                            if (headers[i].trim().equals("route_short_name")) shortNameIdx = i;
                        }
                        
                        if (routeIdIdx >= 0 && shortNameIdx >= 0) {
                            String line;
                            while ((line = reader.readLine()) != null) {
                                String[] values = line.split(",");
                                if (values.length > Math.max(routeIdIdx, shortNameIdx)) {
                                    String routeId = values[routeIdIdx].trim();
                                    String shortName = values[shortNameIdx].trim();
                                    
                                    // Filtering removed
                                    routeToShortName.put(routeId, shortName);
                                    // iceRouteIds.add(routeId);
                                }
                            }
                            System.out.println("Loaded " + routeToShortName.size() + " route short names");
                        }
                    }
                }
            }
            
            // Load trips.txt: tripId -> routeId (Now filtering by ICE routes)
            java.io.File tripsFile = new java.io.File(dir, "trips.txt");
            if (tripsFile.exists()) {
                try (java.io.BufferedReader reader = new java.io.BufferedReader(
                        new java.io.FileReader(tripsFile, java.nio.charset.StandardCharsets.UTF_8))) {
                    String header = reader.readLine();
                    if (header != null) {
                        String[] headers = header.split(",");
                        int routeIdIdx = -1, tripIdIdx = -1;
                        for (int i = 0; i < headers.length; i++) {
                            if (headers[i].trim().equals("route_id")) routeIdIdx = i;
                            if (headers[i].trim().equals("trip_id")) tripIdIdx = i;
                        }
                        
                        if (routeIdIdx >= 0 && tripIdIdx >= 0) {
                            String line;
                            while ((line = reader.readLine()) != null) {
                                String[] values = line.split(",");
                                if (values.length > Math.max(routeIdIdx, tripIdIdx)) {
                                    String tripId = values[tripIdIdx].trim();
                                    String routeId = values[routeIdIdx].trim();
                                    
                                    // Filtering removed
                                    tripToRoute.put(tripId, routeId);
                                }
                            }
                            System.out.println("Loaded " + tripToRoute.size() + " trip-to-route mappings");
                        }
                    }
                }
            }
        } catch (Exception e) {
            System.err.println("Error loading GTFS static data: " + e.getMessage());
            e.printStackTrace();
        }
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
                    // Filtering removed
                    boolean isRelevant = true;
                    
                    if (isRelevant) {
                        Map<String, Object> update = processTripUpdate(entityId, tripUpdate);
                        data.addTripUpdate(update);
                    }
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
            
            // Create TransportDeparture entities for each stop update
            if (update.containsKey("stopTimeUpdates")) {
                @SuppressWarnings("unchecked")
                List<Map<String, Object>> stopUpdates = (List<Map<String, Object>>) update.get("stopTimeUpdates");
                String tripId = (String) update.get("tripId");
                String routeId = (String) update.get("routeId");
                String directionId = update.containsKey("directionId") ? update.get("directionId").toString() : null;
                
                for (Map<String, Object> stopUpdate : stopUpdates) {
                    String stopId = (String) stopUpdate.get("stopId");
                    if (stopId != null) {
                        // Create unique URI for this departure: TripID_StopID
                        String departureUri = ontologyBaseUri + "#Departure_" + tripId + "_" + stopId;
                        Resource departureResource = model.createResource(departureUri);
                        departureResource.addProperty(RDF.type, model.createResource(ontologyBaseUri + "#TransportDeparture"));
                        
                        // Add basic properties
                        departureResource.addProperty(model.createProperty(ontologyBaseUri + "#hasStopId"), stopId);
                        if (tripId != null) departureResource.addProperty(model.createProperty(ontologyBaseUri + "#hasTripId"), tripId);
                        if (routeId != null) departureResource.addProperty(model.createProperty(ontologyBaseUri + "#hasRouteId"), routeId);
                        if (directionId != null) departureResource.addProperty(model.createProperty(ontologyBaseUri + "#hasDirectionId"), directionId);
                        
                        // Look up and add line name (route short name)
                        if (tripId != null && tripToRoute.containsKey(tripId)) {
                            String lookupRouteId = tripToRoute.get(tripId);
                            if (routeToShortName.containsKey(lookupRouteId)) {
                                String lineName = routeToShortName.get(lookupRouteId);
                                departureResource.addProperty(model.createProperty(ontologyBaseUri + "#hasLine"), lineName);
                            }
                        }
                        
                        // Add stop sequence
                        if (stopUpdate.containsKey("stopSequence")) {
                            departureResource.addProperty(model.createProperty(ontologyBaseUri + "#hasStopSequence"), stopUpdate.get("stopSequence").toString());
                        }
                        
                        // Add times and delays
                        // Prefer departure time, fall back to arrival time
                        Long time = null;
                        if (stopUpdate.containsKey("departureTime")) {
                            time = (Long) stopUpdate.get("departureTime");
                        } else if (stopUpdate.containsKey("arrivalTime")) {
                            time = (Long) stopUpdate.get("arrivalTime");
                        }
                        
                        Integer delay = null;
                        if (stopUpdate.containsKey("departureDelay")) {
                            delay = (Integer) stopUpdate.get("departureDelay");
                        } else if (stopUpdate.containsKey("arrivalDelay")) {
                            delay = (Integer) stopUpdate.get("arrivalDelay");
                        }
                        
                        if (time != null) {
                            // Format time as HH:mm:ss
                            java.time.Instant instant = java.time.Instant.ofEpochSecond(time);
                            java.time.ZonedDateTime zdt = instant.atZone(java.time.ZoneId.of("Europe/Berlin"));
                            String timeStr = String.format("%02d:%02d:%02d", zdt.getHour(), zdt.getMinute(), zdt.getSecond());
                            
                            // This is the PLANNED time (GTFS-RT time is usually the updated time, but for simplicity we store it)
                            // Ideally we'd subtract delay to get planned time, but let's just use it as is for now
                            // Actually, GTFS-RT spec says time is the estimated time.
                            // Let's store it as actualTime
                            departureResource.addProperty(model.createProperty(ontologyBaseUri + "#hasActualTime"), timeStr);
                            
                            // Calculate planned time if delay is known
                            if (delay != null) {
                                java.time.Instant plannedInstant = instant.minusSeconds(delay);
                                java.time.ZonedDateTime plannedZdt = plannedInstant.atZone(java.time.ZoneId.of("Europe/Berlin"));
                                String plannedTimeStr = String.format("%02d:%02d:%02d", plannedZdt.getHour(), plannedZdt.getMinute(), plannedZdt.getSecond());
                                departureResource.addProperty(model.createProperty(ontologyBaseUri + "#hasPlannedTime"), plannedTimeStr);
                                departureResource.addProperty(model.createProperty(ontologyBaseUri + "#hasDelay"), delay.toString());
                            } else {
                                // Assume on time if no delay info
                                departureResource.addProperty(model.createProperty(ontologyBaseUri + "#hasPlannedTime"), timeStr);
                                departureResource.addProperty(model.createProperty(ontologyBaseUri + "#hasDelay"), "0");
                            }
                        }
                        
                        // Add stop name if we can look it up (optional, but helpful for debugging)
                        // We don't have access to the static data here, so we skip it. 
                        // The SPARQL query joins with TransportStop to get the name.
                    }
                }
            }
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
            
            if (value != null && !key.equals("id") && !key.equals("type") && !key.equals("stopTimeUpdates")) {
                String propertyUri = ontologyBaseUri + "#" + key;
                if (value instanceof List) {
                    // Handle lists (e.g., activePeriods, informedEntities)
                    // For now, we skip complex nested lists in this generic handler
                    // They should be handled specifically if needed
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

