// Station types
export interface Station {
    name: string;
    stopId?: string;
    stopIds?: string[];  // All stop IDs for combined stations (e.g., Berlin Hbf has multiple platforms)
    latitude?: number;
    longitude?: number;
}

// Vehicle types
export interface Vehicle {
    tripId: string;
    routeId?: string;
    routeName?: string;
    type?: string;
    latitude?: number;
    longitude?: number;
    speed?: number;
    heading?: number;
    delay?: number;
    currentStatus?: string;
}

// Departure types
export interface Departure {
    name?: string;
    line?: string;
    direction?: string;
    type?: string;
    routeType?: string;
    plannedTime?: string;
    actualTime?: string;
    delay?: string | number;
    platform?: string;
    routeId?: string;
    tripId?: string;
}

// Service status types
export interface ServiceInfo {
    ready: boolean;
    port?: number;
    name?: string;
    language?: string;
    error?: string | null;
}

export interface StationIndexInfo {
    ready: boolean;
    stationCount: number;
}

export interface Status {
    apiServer?: ServiceInfo;
    oxigraph?: ServiceInfo;
    stationIndex?: StationIndexInfo;
    allServicesReady: boolean;
}

// GTFS Stats types
export interface GtfsStats {
    stops: number;
    routes: number;
    trips: number;
    departures: number;
}

// Progress types
export interface DeparturesProgress {
    loading: boolean;
    progress: number;
}

// Route stop types
export interface RouteStop {
    name: string;
    time: string;
}

// Map ref type for imperative handle
export interface MapRef {
    setView: (center: [number, number], zoom: number) => void;
    addStationMarker: (station: Station) => void;
}
