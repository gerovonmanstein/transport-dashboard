import type { Station, Departure, Status, GtfsStats } from '../types';

// Use relative URL - nginx proxies /api/* to backend
const API_BASE = '/api';

export const fetchSuggestions = async (query: string): Promise<Station[]> => {
    const res = await fetch(`${API_BASE}/autocomplete?q=${encodeURIComponent(query)}&limit=15`);
    return res.ok ? await res.json() : [];
};

export const fetchDepartures = async (
    stationName: string,
    stopId?: string,
    limit: number = 20,
    offset: number = 0,
    stopIds?: string[]
): Promise<Departure[]> => {
    let url = `${API_BASE}/departures?station=${encodeURIComponent(stationName)}&limit=${limit}&offset=${offset}`;
    if (stopIds?.length) {
        url += `&stopIds=${encodeURIComponent(stopIds.join(','))}`;
    } else if (stopId) {
        url += `&stopId=${encodeURIComponent(stopId)}`;
    }
    const res = await fetch(url);
    return res.ok ? await res.json() : [];
};

export const fetchStatus = async (): Promise<Status> => {
    const res = await fetch(`${API_BASE}/status`);
    return res.ok ? await res.json() : { allServicesReady: false };
};

export const fetchGtfsStats = async (): Promise<GtfsStats> => {
    const res = await fetch(`${API_BASE}/gtfs-stats`);
    return res.ok ? await res.json() : { stops: 0, routes: 0, departures: 0 };
};
