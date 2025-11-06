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
    
    // API Keys (should be loaded from environment variables in production)
    public static final String DEUTSCHE_BAHN_API_KEY = System.getenv("DB_API_KEY");
    public static final String FLIXBUS_API_KEY = System.getenv("FLIXBUS_API_KEY");
    
    // SPARQL Endpoint Configuration
    public static final String SPARQL_ENDPOINT_URL = "http://localhost:3030/transport/sparql";
    public static final String SPARQL_UPDATE_URL = "http://localhost:3030/transport/update";
    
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

