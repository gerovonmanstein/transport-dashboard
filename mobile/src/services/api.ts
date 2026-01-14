import axios, { AxiosInstance } from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { formatServerURL } from '../config/servers';

export interface Station {
    name: string;
    stopIds: string[];
    latitude: number;
    longitude: number;
}

export interface Departure {
    line: string;
    direction: string;
    plannedTime: string;
    platform?: string;
    delay?: number;
    routeType?: string;
}

export interface ActiveTrain {
    tripId: string;
    line: string;
    direction: string;
    routeType: string;
    position: [number, number];
    progress: number;
    prevStop: string;
    nextStop: string;
    departureTime?: string;
    arrivalTime?: string;
    pastRoute: [number, number][];
    futureRoute: [number, number][];
    delay?: number | null;
}

export interface TrainRoute {
    line: string;
    direction: string;
    geometry: [number, number][];
    stops: Array<{ name: string; lat: number; lon: number }>;
}

export interface ServerStatus {
    apiServer: {
        ready: boolean;
        port: number;
        name: string;
    };
    oxigraph: {
        ready: boolean;
        port: number;
    };
    stationIndex: {
        ready: boolean;
        stationCount: number;
    };
    departureData: {
        loaded: boolean;
        count: number;
    };
    allServicesReady: boolean;
}

class TransportAPI {
    private client: AxiosInstance;
    private baseURL: string = '';
    private initialized: boolean = false;

    constructor() {
        this.client = axios.create({
            timeout: 15000,
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json',
            },
        });
    }

    /**
     * Initialize API with saved server configuration
     */
    async init(): Promise<void> {
        if (this.initialized) {
            return;
        }

        try {
            const savedConfig = await AsyncStorage.getItem('serverConfig');

            if (savedConfig) {
                const config = JSON.parse(savedConfig);
                this.baseURL = formatServerURL(config.url);
            } else {
                // Will be set when user selects server
                this.baseURL = '';
            }

            if (this.baseURL) {
                this.client.defaults.baseURL = this.baseURL;
                this.initialized = true;
                console.log('API initialized with baseURL:', this.baseURL);
            }
        } catch (error) {
            console.error('Failed to initialize API:', error);
            throw error;
        }
    }

    /**
     * Set custom server URL and save configuration
     */
    async setServerURL(url: string): Promise<void> {
        this.baseURL = formatServerURL(url);
        this.client.defaults.baseURL = this.baseURL;

        await AsyncStorage.setItem('serverConfig', JSON.stringify({
            url: this.baseURL,
            timestamp: new Date().toISOString(),
        }));

        this.initialized = true;
        console.log('Server URL set to:', this.baseURL);
    }

    /**
     * Get current server URL
     */
    getServerURL(): string {
        return this.baseURL;
    }

    /**
     * Test connection to server
     */
    async testConnection(url?: string): Promise<boolean> {
        try {
            const testURL = url ? formatServerURL(url) : this.baseURL;

            if (!testURL) {
                return false;
            }

            console.log('Testing connection to:', testURL);
            const response = await axios.get(`${testURL}/`, {
                timeout: 5000,
                validateStatus: (status) => status >= 200 && status < 500,
            });

            const success = response.status === 200;
            console.log('Connection test result:', success);
            return success;
        } catch (error) {
            console.error('Connection test failed:', error);
            return false;
        }
    }

    /**
     * Search for stations by name
     */
    async searchStations(query: string, limit: number = 10): Promise<Station[]> {
        try {
            if (!query || query.trim() === '') {
                return [];
            }

            const response = await this.client.get('/api/autocomplete', {
                params: { q: query.trim(), limit },
            });

            return response.data || [];
        } catch (error) {
            console.error('Failed to search stations:', error);
            throw error;
        }
    }

    /**
     * Get all stations for map display
     */
    async getStations(): Promise<Station[]> {
        try {
            const response = await this.client.get('/api/stations');
            return response.data || [];
        } catch (error) {
            console.error('Failed to get stations:', error);
            throw error;
        }
    }

    /**
     * Get departures for a specific station
     */
    async getDepartures(
        stationName: string,
        limit: number = 20
    ): Promise<Departure[]> {
        try {
            console.log('API: Requesting departures for:', stationName);
            const response = await this.client.get('/api/departures', {
                params: { station: stationName, limit },
            });

            console.log('API: Raw response:', response.data);
            console.log('API: Departures array:', response.data.departures);

            const departures = Array.isArray(response.data) ? response.data : [];
            console.log('API: Parsed departures count:', departures.length);

            return departures;
        } catch (error) {
            console.error('Failed to get departures:', error);
            throw error;
        }
    }

    /**
     * Get server status
     */
    async getStatus(): Promise<ServerStatus> {
        try {
            const response = await this.client.get('/api/status');
            return response.data;
        } catch (error) {
            console.error('Failed to get status:', error);
            throw error;
        }
    }

    /**
     * Get GTFS statistics
     */
    async getGTFSStats() {
        try {
            const response = await this.client.get('/api/gtfs-stats');
            return response.data;
        } catch (error) {
            console.error('Failed to get GTFS stats:', error);
            throw error;
        }
    }

    /**
     * Get active trains with positions
     */
    async getActiveTrains(stationId?: string): Promise<ActiveTrain[]> {
        try {
            const params = stationId ? { stationId } : {};
            const response = await this.client.get('/api/active-trains', { params });
            return response.data || [];
        } catch (error) {
            console.error('Failed to get active trains:', error);
            return [];
        }
    }

    /**
     * Get routed geometry for a train
     */
    async getTrainRoute(line: string, direction: string): Promise<TrainRoute | null> {
        try {
            const response = await this.client.get(
                `/api/train-route/${encodeURIComponent(line)}/${encodeURIComponent(direction)}`
            );
            if (response.data?.geometry) {
                return response.data;
            }
            return null;
        } catch (error) {
            console.error('Failed to get train route:', error);
            return null;
        }
    }
}

// Export singleton instance
export default new TransportAPI();
