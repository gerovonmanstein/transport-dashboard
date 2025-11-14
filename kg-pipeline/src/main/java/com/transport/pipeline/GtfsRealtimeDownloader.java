package com.transport.pipeline;

import org.apache.hc.client5.http.classic.methods.HttpGet;
import org.apache.hc.client5.http.config.RequestConfig;
import org.apache.hc.client5.http.impl.classic.CloseableHttpClient;
import org.apache.hc.client5.http.impl.classic.CloseableHttpResponse;
import org.apache.hc.client5.http.impl.classic.HttpClients;
import org.apache.hc.core5.http.HttpEntity;
import org.apache.hc.core5.http.io.entity.EntityUtils;
import org.apache.hc.core5.util.Timeout;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * GTFS Realtime Downloader
 * Downloads GTFS-RT protobuf feeds and converts them to a simple format
 * Note: Full protobuf parsing requires generated classes from gtfs-realtime.proto
 * This is a simplified version that extracts basic information
 */
public class GtfsRealtimeDownloader {
    
    private final CloseableHttpClient httpClient;
    
    public GtfsRealtimeDownloader() {
        // Configure timeouts: 30 seconds connection, 60 seconds socket, 90 seconds total
        RequestConfig requestConfig = RequestConfig.custom()
            .setConnectTimeout(Timeout.ofSeconds(30))
            .setResponseTimeout(Timeout.ofSeconds(60))
            .setConnectionRequestTimeout(Timeout.ofSeconds(30))
            .build();
        
        this.httpClient = HttpClients.custom()
            .setDefaultRequestConfig(requestConfig)
            .build();
    }
    
    /**
     * Downloads GTFS-RT feed from URL
     * @param feedUrl URL to the GTFS-RT protobuf feed
     * @return Raw protobuf data as byte array
     */
    public byte[] downloadFeed(String feedUrl) throws IOException {
        System.out.println("Downloading GTFS-RT feed from: " + feedUrl);
        
        HttpGet request = new HttpGet(feedUrl);
        request.setHeader("Accept", "application/x-protobuf");
        
        try (CloseableHttpResponse response = httpClient.execute(request)) {
            HttpEntity entity = response.getEntity();
            if (entity != null) {
                byte[] data = EntityUtils.toByteArray(entity);
                System.out.println("Downloaded " + data.length + " bytes of GTFS-RT data");
                return data;
            } else {
                throw new IOException("Empty response from GTFS-RT feed");
            }
        }
    }
    
    /**
     * Downloads and returns feed metadata
     * @param feedUrl URL to the GTFS-RT protobuf feed
     * @return Map with feed information
     */
    public Map<String, Object> getFeedInfo(String feedUrl) {
        Map<String, Object> info = new HashMap<>();
        try {
            byte[] data = downloadFeed(feedUrl);
            info.put("url", feedUrl);
            info.put("size", data.length);
            info.put("timestamp", System.currentTimeMillis());
            info.put("status", "downloaded");
            
            // Note: Full parsing requires protobuf classes
            // For now, we'll store the raw data and process it later
            // or use a library that can parse protobuf dynamically
            
        } catch (Exception e) {
            info.put("status", "error");
            info.put("error", e.getMessage());
            System.err.println("Error downloading GTFS-RT feed: " + e.getMessage());
        }
        return info;
    }
    
    /**
     * Closes the HTTP client
     */
    public void close() throws IOException {
        httpClient.close();
    }
}

