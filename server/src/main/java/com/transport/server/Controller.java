package com.transport.server;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.util.List;
import java.util.Map;

/**
 * Request Handling Controller
 * Defines REST endpoints that the client uses to send filter information
 * and receive filtered data.
 */
@RestController
@RequestMapping("/api")
@CrossOrigin(origins = {"http://localhost:3000", "http://localhost:8080", "http://127.0.0.1:3000"})
public class Controller implements WebMvcConfigurer {
    
    /**
     * Endpoint to receive filter information from client
     * @param filters Filter criteria (e.g., station names, time ranges, transport types)
     * @return Confirmation response
     */
    @PostMapping("/filters")
    public ResponseEntity<Map<String, String>> setFilters(@RequestBody Map<String, Object> filters) {
        // TODO: Process filters and trigger API polling with these criteria
        System.out.println("Received filters: " + filters);
        
        return ResponseEntity.ok(Map.of(
            "status", "success",
            "message", "Filters received and processing started"
        ));
    }
    
    /**
     * Endpoint to retrieve filtered transport data
     * @param filters Optional query parameters for filtering
     * @return List of filtered transport data
     */
    @GetMapping("/data")
    public ResponseEntity<List<Map<String, Object>>> getFilteredData(
            @RequestParam(required = false) String station,
            @RequestParam(required = false) String transportType,
            @RequestParam(required = false) String timeRange) {
        
        // TODO: Query SPARQL endpoint with filters and return results
        System.out.println("Requesting data with filters - Station: " + station + 
                          ", Type: " + transportType + ", Time: " + timeRange);
        
        return ResponseEntity.ok(List.of());
    }
    
    /**
     * Health check endpoint
     * @return Server status
     */
    @GetMapping("/health")
    public ResponseEntity<Map<String, String>> health() {
        return ResponseEntity.ok(Map.of(
            "status", "healthy",
            "service", "transport-server"
        ));
    }
    
    @Override
    public void addCorsMappings(CorsRegistry registry) {
        registry.addMapping("/api/**")
                .allowedOrigins(Config.ALLOWED_ORIGINS)
                .allowedMethods("GET", "POST", "PUT", "DELETE", "OPTIONS")
                .allowedHeaders("*")
                .allowCredentials(true);
    }
}

