// Station types
export interface Station {
    name: string;
    stopId?: string;
    stopIds?: string[];  // All stop IDs for combined stations
    latitude?: number;
    longitude?: number;
}

// Departure types
export interface Departure {
    line?: string;
    direction?: string;
    routeType?: string;
    plannedTime?: string;
    date?: string;  // YYYYMMDD
    datetime?: string; // YYYYMMDDTHH:MM:SS
    platform?: string;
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

export interface DepartureDataInfo {
    loaded: boolean;
    count: number;
}

export interface Status {
    apiServer?: ServiceInfo;
    oxigraph?: ServiceInfo;
    stationIndex?: StationIndexInfo;
    departureData?: DepartureDataInfo;
    allServicesReady: boolean;
    gtfsStats?: GtfsStats;
}

// GTFS Stats types
export interface GtfsStats {
    stops: number;
    routes: number;
    departures: number;
}

// Map ref type
export interface MapRef {
    setView: (center: [number, number], zoom: number) => void;
    addStationMarker: (station: Station) => void;
}
