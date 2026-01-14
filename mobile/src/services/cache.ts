import AsyncStorage from '@react-native-async-storage/async-storage';
import { Station } from './api';

const CACHE_KEYS = {
    STATIONS: 'cached_stations',
    LAST_UPDATE: 'last_stations_update',
    FAVORITE_STATIONS: 'favorite_stations',
};

const CACHE_DURATION = 24 * 60 * 60 * 1000; // 24 hours

export class CacheManager {
    /**
     * Check if cached data is still valid
     */
    async isCacheValid(): Promise<boolean> {
        try {
            const lastUpdate = await AsyncStorage.getItem(CACHE_KEYS.LAST_UPDATE);

            if (!lastUpdate) {
                return false;
            }

            const age = Date.now() - parseInt(lastUpdate, 10);
            const isValid = age < CACHE_DURATION;

            console.log(`Cache age: ${Math.round(age / 1000 / 60)} minutes, valid: ${isValid}`);
            return isValid;
        } catch (error) {
            console.error('Failed to check cache validity:', error);
            return false;
        }
    }

    /**
     * Cache stations data
     */
    async cacheStations(stations: Station[]): Promise<void> {
        try {
            await AsyncStorage.setItem(
                CACHE_KEYS.STATIONS,
                JSON.stringify(stations)
            );
            await AsyncStorage.setItem(
                CACHE_KEYS.LAST_UPDATE,
                Date.now().toString()
            );

            console.log(`✓ Cached ${stations.length} stations`);
        } catch (error) {
            console.error('Failed to cache stations:', error);
            throw error;
        }
    }

    /**
     * Get cached stations
     */
    async getCachedStations(): Promise<Station[] | null> {
        try {
            const cached = await AsyncStorage.getItem(CACHE_KEYS.STATIONS);

            if (!cached) {
                console.log('No cached stations found');
                return null;
            }

            const isValid = await this.isCacheValid();

            if (!isValid) {
                console.log('Cache expired, will refresh');
                return null;
            }

            const stations = JSON.parse(cached);
            console.log(`✓ Retrieved ${stations.length} stations from cache`);
            return stations;
        } catch (error) {
            console.error('Failed to get cached stations:', error);
            return null;
        }
    }

    /**
     * Get favorite stations
     */
    async getFavoriteStations(): Promise<string[]> {
        try {
            const favorites = await AsyncStorage.getItem(CACHE_KEYS.FAVORITE_STATIONS);
            return favorites ? JSON.parse(favorites) : [];
        } catch (error) {
            console.error('Failed to get favorite stations:', error);
            return [];
        }
    }

    /**
     * Add station to favorites
     */
    async addFavoriteStation(stationName: string): Promise<void> {
        try {
            const favorites = await this.getFavoriteStations();

            if (!favorites.includes(stationName)) {
                favorites.push(stationName);
                await AsyncStorage.setItem(
                    CACHE_KEYS.FAVORITE_STATIONS,
                    JSON.stringify(favorites)
                );
                console.log(`✓ Added ${stationName} to favorites`);
            }
        } catch (error) {
            console.error('Failed to add favorite station:', error);
            throw error;
        }
    }

    /**
     * Remove station from favorites
     */
    async removeFavoriteStation(stationName: string): Promise<void> {
        try {
            const favorites = await this.getFavoriteStations();
            const filtered = favorites.filter(name => name !== stationName);

            await AsyncStorage.setItem(
                CACHE_KEYS.FAVORITE_STATIONS,
                JSON.stringify(filtered)
            );

            console.log(`✓ Removed ${stationName} from favorites`);
        } catch (error) {
            console.error('Failed to remove favorite station:', error);
            throw error;
        }
    }

    /**
     * Clear all cached data
     */
    async clearCache(): Promise<void> {
        try {
            await AsyncStorage.multiRemove([
                CACHE_KEYS.STATIONS,
                CACHE_KEYS.LAST_UPDATE,
            ]);
            console.log('✓ Cache cleared');
        } catch (error) {
            console.error('Failed to clear cache:', error);
            throw error;
        }
    }

    /**
     * Clear all data including favorites
     */
    async clearAll(): Promise<void> {
        try {
            await AsyncStorage.clear();
            console.log('✓ All data cleared');
        } catch (error) {
            console.error('Failed to clear all data:', error);
            throw error;
        }
    }
}

export default new CacheManager();
