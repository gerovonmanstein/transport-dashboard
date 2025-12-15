import type { Station, Departure, Vehicle, Status, GtfsStats, DeparturesProgress } from '../types';

export const API_BASE_URL = 'http://localhost:8080/api';

export const fetchSuggestions = async (query: string): Promise<Station[]> => {
    const res = await fetch(`${API_BASE_URL}/autocomplete?q=${encodeURIComponent(query)}&limit=15`);
    return res.ok ? await res.json() : [];
};

export const fetchDepartures = async (
    stationName: string,
    stopId?: string,
    limit: number = 10,
    offset: number = 0,
    stopIds?: string[]  // All stop IDs for combined stations
): Promise<Departure[]> => {
    let url = `${API_BASE_URL}/departures?station=${encodeURIComponent(stationName)}&limit=${limit}&offset=${offset}`;
    if (stopIds && stopIds.length > 0) {
        // Pass all stop IDs as comma-separated for combined stations
        url += `&stopIds=${encodeURIComponent(stopIds.join(','))}`;
    } else if (stopId) {
        url += `&stopId=${encodeURIComponent(stopId)}`;
    }
    const res = await fetch(url);
    return res.ok ? await res.json() : [];
};

export const fetchRealtimeVehicles = async (): Promise<Vehicle[]> => {
    const res = await fetch(`${API_BASE_URL}/realtime/vehicles`);
    return res.ok ? await res.json() : [];
};

export const fetchStatus = async (): Promise<Status> => {
    const res = await fetch(`${API_BASE_URL}/status`);
    return res.ok ? await res.json() : { allServicesReady: false };
};

export const fetchGtfsStats = async (): Promise<GtfsStats> => {
    const res = await fetch(`${API_BASE_URL}/gtfs-stats`);
    return res.ok ? await res.json() : { stops: 0, routes: 0, trips: 0, departures: 0 };
};

export const fetchDeparturesProgress = async (key: string): Promise<DeparturesProgress> => {
    const res = await fetch(`${API_BASE_URL}/departures/progress?key=${encodeURIComponent(key)}`);
    return res.ok ? await res.json() : { loading: false, progress: 0 };
};
