import React, { useState, useEffect } from 'react';
import { API_BASE_URL } from '../utils/api';

export default function RouteView({ vehicle, darkMode, onBack }) {
    const [stops, setStops] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!vehicle || !vehicle.tripId) return;

        const fetchRoute = async () => {
            setLoading(true);
            try {
                // Query for stops on this trip
                // Since we don't have a direct "trip stops" endpoint, we can use the departures endpoint
                // or a custom SPARQL query if needed. 
                // For now, let's try to infer it or use what we have.
                // Actually, the user wants "see the route". We need stop sequence.
                // We'll query SPARQL directly for this specific trip's stops.

                const query = encodeURIComponent(`
          PREFIX transport: <http://transport.example.org/ontology#>
          SELECT ?stopName ?arrivalTime ?departureTime
          WHERE {
             ?trip transport:hasTripId "${vehicle.tripId}" .
             ?departure transport:hasTrip ?trip .
             ?departure transport:hasStop ?stop .
             ?stop transport:hasStopName ?stopName .
             OPTIONAL { ?departure transport:hasPlannedArrival ?arrivalTime }
             OPTIONAL { ?departure transport:hasPlannedTime ?departureTime }
          }
          ORDER BY ?arrivalTime ?departureTime
        `);

                // Use the generic SPARQL endpoint via server proxy if available, or just direct to Fuseki if CORS allows
                // Safer to add a generic backend endpoint, but for now let's try direct proxy or assume backend has it.
                // Wait, the client doesn't talk to Fuseki directly usually.
                // Let's use the /api/data endpoint if it's generic, or add a quick route lookup helper in App.js or here.
                // Actually, we can use the "departures" logic but inverted?

                // Simpler: Just mock it for now if we can't easily query, OR (better):
                // Query the /api/sparql?query=... if the server exposes it.
                // Inspecting Controller.java, there isn't a generic SPARQL endpoint exposed to public /api (only internally).

                // However, we have full full access. I can add a dedicated endpoint to the server OR 
                // rely on the existing "Autocomplete" or "Departures".
                // The previous ServiceStatus used localhost:3030 direct access which might fail in Docker networking (browser -> container).
                // It used `fetch('http://localhost:3030/transport/sparql?query=${query}'`.
                // If that worked, I can use it. But in Docker, localhost:3030 is exposed, so it SHOULD work from the user's browser.

                const res = await fetch(`http://localhost:3030/transport/sparql?query=${query}`, {
                    headers: { Accept: 'application/sparql-results+json' }
                });

                if (res.ok) {
                    const data = await res.json();
                    const results = data.results.bindings.map(b => ({
                        name: b.stopName.value,
                        time: b.arrivalTime?.value || b.departureTime?.value || '---'
                    }));
                    setStops(results);
                }
            } catch (e) {
                console.error("Failed to load route stops", e);
            } finally {
                setLoading(false);
            }
        };

        fetchRoute();
    }, [vehicle]);

    const glassStyle = {
        background: darkMode ? 'rgba(30, 41, 59, 0.7)' : 'rgba(255, 255, 255, 0.7)',
        backdropFilter: 'blur(10px)',
        color: darkMode ? '#f8fafc' : '#1e293b'
    };

    return (
        <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
            <button
                onClick={onBack}
                style={{
                    background: 'none',
                    border: 'none',
                    color: darkMode ? '#94a3b8' : '#64748b',
                    cursor: 'pointer',
                    padding: '8px 0',
                    display: 'flex',
                    alignItems: 'center',
                    fontSize: '14px'
                }}
            >
                ← Back
            </button>

            <div style={{ marginBottom: '16px' }}>
                <h2 style={{ margin: 0, fontSize: '18px' }}>{vehicle.routeId || 'Train'}</h2>
                <div style={{ fontSize: '12px', opacity: 0.7 }}>Trip ID: {vehicle.tripId}</div>
            </div>

            <div style={{ flex: 1, overflowY: 'auto' }}>
                {loading ? (
                    <div style={{ padding: '20px', textAlign: 'center', opacity: 0.5 }}>Loading route...</div>
                ) : stops.length === 0 ? (
                    <div style={{ padding: '20px', textAlign: 'center', opacity: 0.5 }}>No stops found for this trip.</div>
                ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        {stops.map((stop, i) => (
                            <div key={i} style={{
                                ...glassStyle,
                                padding: '12px',
                                borderRadius: '8px',
                                border: `1px solid ${darkMode ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)'}`,
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center'
                            }}>
                                <span style={{ fontWeight: 500 }}>{stop.name}</span>
                                <span style={{ fontSize: '12px', fontFamily: 'monospace', opacity: 0.8 }}>{stop.time}</span>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
