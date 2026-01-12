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
    tripId?: string;  // Added for route visualization
    delay?: number | null;  // Real-time delay in minutes
}

// Trip route types for visualization
export interface TripRoute {
    tripId: string;
    line: string;
    direction: string;
    routeType: string;
    coordinates: [number, number][];
    stops: { name: string; arrival: string; departure: string }[];
}

// Active train with interpolated position
export interface ActiveTrain {
    tripId: string;
    line: string;
    direction: string;
    routeType: string;
    position: [number, number];
    progress: number;
    prevStop: string;
    nextStop: string;
    departureTime: string;
    arrivalTime: string;
    pastRoute?: [number, number][];
    futureRoute?: [number, number][];
    delay?: number | null;  // Real-time delay in minutes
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
    realtimeData?: { active: boolean; entries: number };
    allServicesReady: boolean;
    gtfsStats?: GtfsStats;
    dbStats?: DbStats;
    dbLoadingProgress?: { current: number; total: number; done: boolean };
    preloadProgress?: { current: number; total: number; done: boolean };
    lastGtfsSync?: { timestamp: string | null; success: boolean | null; error: string | null };
    lastDbSync?: { timestamp: string | null; success: boolean | null };
}

// GTFS Stats types
export interface GtfsStats {
    stops: number;
    routes: number;
    departures: number;
}

export interface DbStats {
    departures: number;
}

// Map ref type
export interface MapRef {
    setView: (center: [number, number], zoom: number) => void;
    addStationMarker: (station: Station) => void;
    drawRoute: (coordinates: [number, number][], color?: string) => void;
    addTrainMarkers: (trains: ActiveTrain[], onTrainClick?: (tripId: string, line: string, direction: string) => void) => void;
    showRouteForTrain: (pastRoute?: [number, number][], futureRoute?: [number, number][]) => void;
    showRoutedGeometry: (geometry: [number, number][], trainInfo?: { position: [number, number], line: string, direction: string }) => void;
    hideRoute: () => void;
    clearTrainLayers: () => void;
    dimBackground: (dim: boolean, highlightTrainId?: string) => void;
}
