package com.transport.server;

import org.springframework.context.annotation.Configuration;

/**
 * Configuration Class
 * Stores constants like API keys, external API base URLs,
 * and internal SPARQL endpoint details.
 */
@Configuration
public class Config {
    
    // External API Configuration
    public static final String DEUTSCHE_BAHN_API_BASE_URL = "https://api.deutschebahn.com/freeplan/v1";
    public static final String FLIXBUS_API_BASE_URL = "https://flixbus.p.rapidapi.com";
    public static final String GTFS_API_BASE_URL = "https://gtfs.de/api/v1";
    
    // API Keys (should be loaded from environment variables in production)
    public static final String DEUTSCHE_BAHN_API_KEY = System.getenv("DB_API_KEY");
    public static final String FLIXBUS_API_KEY = System.getenv("FLIXBUS_API_KEY");
    public static final String GTFS_API_KEY = System.getenv("GTFS_API_KEY");
    
    // GTFS Configuration
    public static final String GTFS_DEFAULT_REGION = "bavaria"; // Options: "bavaria", "baden-wuerttemberg"
    
    // GTFS Realtime Feed URLs
    public static final String GTFS_RT_FREE_FEED_URL = "https://realtime.gtfs.de/realtime-free.pb";
    public static final String GTFS_RT_LOCAL_FILE = "./data/realtime/realtime-free.pb";
    public static final long GTFS_RT_UPDATE_INTERVAL_MS = 10000; // 10 seconds (matches feed update frequency)
    
    // GTFS Static Feed URLs (free feeds from gtfs.de)
    public static final String GTFS_STATIC_FEED_BASE_URL = "https://gtfs.de/feeds/";
    
    // SPARQL Endpoint Configuration
    // SPARQL Endpoint Configuration
    private static final String DEFAULT_SPARQL_HOST = "localhost";
    private static final String SPARQL_HOST = System.getenv("SPARQL_HOST") != null ? System.getenv("SPARQL_HOST") : DEFAULT_SPARQL_HOST;
    
    public static final String SPARQL_ENDPOINT_URL = "http://" + SPARQL_HOST + ":3030/query";
    public static final String SPARQL_UPDATE_URL = "http://" + SPARQL_HOST + ":3030/update";
    
    // Server Configuration
    public static final int SERVER_PORT = 8080;
    public static final String SERVER_BASE_URL = "http://localhost:" + SERVER_PORT;
    
    // API Polling Configuration
    public static final long API_POLLING_INTERVAL_MS = 60000; // 1 minute
    public static final int MAX_RETRIES = 3;
    public static final long RETRY_DELAY_MS = 5000; // 5 seconds
    
    // CORS Configuration
    public static final String[] ALLOWED_ORIGINS = {
        "http://localhost:3000",
        "http://localhost:8080",
        "http://127.0.0.1:3000"
    };
}

