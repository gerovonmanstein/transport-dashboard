import React, { useState, useEffect, useCallback, forwardRef, useImperativeHandle, useRef } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TextInput,
    FlatList,
    TouchableOpacity,
    useColorScheme,
    Platform,
    Modal,
    Keyboard,
} from 'react-native';
import MapView, { Marker, UrlTile, Polyline } from 'react-native-maps';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GlassPanel } from '../components/GlassPanel';
import { LoadingState, ErrorState } from '../components/States';
import SettingsMenu from '../components/SettingsMenu';
import SystemStatusScreen from './SystemStatusScreen';
import api, { Station, ActiveTrain } from '../services/api';
import cache from '../services/cache';
import { colors, spacing, typography, borderRadius } from '../theme';
import { getPlatformTheme } from '../theme/platformTheme';

import { MARKER_RED_DOT, GOOGLE_DARK_STYLE } from '../constants/mapStyles';

// Station dot marker image
const stationDotImage = require('../../assets/station_dot.png');

// Train marker images by delay status
const trainMarkerImages = {
    green: require('../../assets/train_green.png'),
    yellow: require('../../assets/train_yellow.png'),
    orange: require('../../assets/train_orange.png'),
    red: require('../../assets/train_red.png'),
    gray: require('../../assets/train_gray.png'),
};

// Get train marker based on delay
const getTrainMarker = (delay?: number | null) => {
    if (delay === null || delay === undefined) return trainMarkerImages.gray;
    if (delay <= 0) return trainMarkerImages.green;
    if (delay <= 5) return trainMarkerImages.yellow;
    if (delay <= 15) return trainMarkerImages.orange;
    return trainMarkerImages.red;
};


interface Props {
    onStationSelect: (station: Station) => void;
    onDisconnect: () => void;
}

export interface MapScreenRef {
    selectTrainByDeparture: (line: string, direction: string, fromStation?: Station) => void;
    highlightStation: (station: Station) => void;
    clearHighlight: () => void;
}

export const MapScreen = forwardRef<MapScreenRef, Props>(({ onStationSelect, onDisconnect }, ref) => {
    const colorScheme = useColorScheme();
    const isDark = colorScheme === 'dark';
    const theme = getPlatformTheme(isDark);
    const legacyTheme = isDark ? colors.dark : colors.light;

    const [searchQuery, setSearchQuery] = useState('');
    const [searchResults, setSearchResults] = useState<Station[]>([]);
    const [showSettings, setShowSettings] = useState(false);
    const [showSystemStatus, setShowSystemStatus] = useState(false);
    const [mapType, setMapType] = useState<'standard' | 'railway'>('standard');
    const [mapRegion, setMapRegion] = useState({
        latitude: 50.1109, // Center of Germany
        longitude: 8.6821,
        latitudeDelta: 8.0,
        longitudeDelta: 8.0,
    });

    // MapView ref for smooth animations
    const mapViewRef = useRef<MapView>(null);

    // Zoom level constants (larger = more zoomed out)
    const TRAIN_ZOOM = 1.0;   // Train view zoom
    const STATION_ZOOM = 1.5; // Station view zoom (more zoomed out)

    // Helper for smooth map animation
    const animateTo = (latitude: number, longitude: number, delta: number) => {
        if (mapViewRef.current) {
            mapViewRef.current.animateToRegion(
                {
                    latitude,
                    longitude,
                    latitudeDelta: delta,
                    longitudeDelta: delta,
                },
                500 // Animation duration in ms
            );
        }
    };

    // Train tracking state
    const [selectedStation, setSelectedStation] = useState<Station | null>(null);
    const [highlightedStation, setHighlightedStation] = useState<Station | null>(null);
    const [activeTrains, setActiveTrains] = useState<ActiveTrain[]>([]);
    const [lockedTrain, setLockedTrain] = useState<{ tripId: string; line: string; direction: string } | null>(null);
    const [routeGeometry, setRouteGeometry] = useState<[number, number][]>([]);

    // Map tile URLs - matching web version
    const lightTileUrl = 'https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png';
    const darkTileUrl = 'https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}';
    const railwayTileUrl = 'https://a.tiles.openrailwaymap.org/standard/{z}/{x}/{y}.png';
    const selectedTileUrl = isDark ? darkTileUrl : lightTileUrl;

    // Expose methods to parent
    useImperativeHandle(ref, () => ({
        selectTrainByDeparture: async (line: string, direction: string, fromStation?: Station) => {
            // Preserve the station if provided (so closing train returns to station view)
            if (fromStation) {
                setHighlightedStation(fromStation);
            }

            // Find matching train in active trains
            const matchingTrain = activeTrains.find(t => t.line === line && t.direction === direction);

            if (matchingTrain) {
                // Select this train - same logic as handleTrainPress
                setLockedTrain({ tripId: matchingTrain.tripId, line: matchingTrain.line, direction: matchingTrain.direction });

                // Smooth pan to the train
                animateTo(matchingTrain.position[0], matchingTrain.position[1], TRAIN_ZOOM);

                try {
                    const route = await api.getTrainRoute(line, direction);
                    if (route?.geometry) {
                        setRouteGeometry(route.geometry);
                    } else {
                        const fallback = [...matchingTrain.pastRoute, ...matchingTrain.futureRoute];
                        setRouteGeometry(fallback);
                    }
                } catch (e) {
                    const fallback = [...matchingTrain.pastRoute, ...matchingTrain.futureRoute];
                    setRouteGeometry(fallback);
                }
            } else {
                // No active train found, but still try to show route
                setLockedTrain({ tripId: `${line}|${direction}`, line, direction });
                try {
                    const route = await api.getTrainRoute(line, direction);
                    if (route?.geometry && route.geometry.length > 0) {
                        setRouteGeometry(route.geometry);
                        // Smooth pan to the midpoint of the route
                        const midIdx = Math.floor(route.geometry.length / 2);
                        animateTo(route.geometry[midIdx][0], route.geometry[midIdx][1], TRAIN_ZOOM);
                    }
                } catch (e) {
                    console.log('No route found for:', line, direction);
                }
            }
        },
        highlightStation: (station: Station) => {
            setHighlightedStation(station);
            setLockedTrain(null);
            setRouteGeometry([]);
            // Smooth pan to the station
            animateTo(station.latitude, station.longitude, STATION_ZOOM);
        },
        clearHighlight: () => {
            setHighlightedStation(null);
            setActiveTrains([]);
        }
    }), [activeTrains]);

    // Load and cache stations
    const { data: stations, isLoading, error } = useQuery({
        queryKey: ['stations'],
        queryFn: async () => {
            console.log('Fetching stations...');
            // Try cache first
            const cached = await cache.getCachedStations();
            if (cached && cached.length > 0) {
                console.log('Using cached stations:', cached.length);
                return cached;
            }

            // If cache is empty or doesn't exist, fetch fresh from API
            console.log('Fetching fresh stations from API...');
            const fresh = await api.getStations();
            console.log('Got stations from API:', fresh?.length || 0);

            // Only cache if we got data
            if (fresh && fresh.length > 0) {
                await cache.cacheStations(fresh);
            }
            return fresh;
        },
        staleTime: 24 * 60 * 60 * 1000, // 24 hours
    });

    // Debug logging
    console.log('Stations query state:', {
        isLoading,
        hasError: !!error,
        stationCount: stations?.length || 0
    });

    // Search stations
    useEffect(() => {
        if (!searchQuery.trim()) {
            setSearchResults([]);
            return;
        }

        if (stations) {
            const filtered = stations.filter(station =>
                station.name.toLowerCase().includes(searchQuery.toLowerCase())
            ).slice(0, 5);
            setSearchResults(filtered);
        }
    }, [searchQuery, stations]);

    // Load active trains for a station
    const loadActiveTrains = useCallback(async (stationId?: string) => {
        try {
            console.log('[MapScreen] Loading active trains for:', stationId);
            const trains = await api.getActiveTrains(stationId);
            console.log('[MapScreen] Got', trains.length, 'active trains');
            setActiveTrains(trains);
        } catch (e) {
            console.error('Error loading active trains:', e);
        }
    }, []);

    // Auto-refresh trains every 15 seconds
    useEffect(() => {
        if (!selectedStation?.stopIds?.[0]) return;

        loadActiveTrains(selectedStation.stopIds[0]);
        const interval = setInterval(() => {
            loadActiveTrains(selectedStation.stopIds[0]);
        }, 15000);

        return () => clearInterval(interval);
    }, [selectedStation, loadActiveTrains]);

    // Handle train marker tap - toggle route display
    const handleTrainPress = useCallback(async (train: ActiveTrain) => {
        // If same train tapped, toggle off
        if (lockedTrain?.tripId === train.tripId) {
            setLockedTrain(null);
            setRouteGeometry([]);
            return;
        }

        // Lock this train and fetch route
        setLockedTrain({ tripId: train.tripId, line: train.line, direction: train.direction });

        try {
            const route = await api.getTrainRoute(train.line, train.direction);
            if (route?.geometry) {
                setRouteGeometry(route.geometry);
            } else {
                // Fallback to straight lines from pastRoute + futureRoute
                const fallback = [...train.pastRoute, ...train.futureRoute];
                setRouteGeometry(fallback);
            }
        } catch (e) {
            console.error('Failed to load train route:', e);
            // Fallback
            const fallback = [...train.pastRoute, ...train.futureRoute];
            setRouteGeometry(fallback);
        }
    }, [lockedTrain]);

    const handleMarkerPress = (station: Station) => {
        Keyboard.dismiss();
        setSelectedStation(station);
        setLockedTrain(null);
        setRouteGeometry([]);
        onStationSelect(station);

        // Load trains for this station
        if (station.stopIds?.[0]) {
            loadActiveTrains(station.stopIds[0]);
        }
    };

    const handleSearchSelect = (station: Station) => {
        setSearchQuery('');
        setSearchResults([]);
        Keyboard.dismiss();
        setSelectedStation(station);
        setLockedTrain(null);
        setRouteGeometry([]);
        // Smooth pan to the station
        animateTo(station.latitude, station.longitude, STATION_ZOOM);
        onStationSelect(station);

        // Load trains for this station
        if (station.stopIds?.[0]) {
            loadActiveTrains(station.stopIds[0]);
        }
    };

    if (isLoading) {
        return <LoadingState message="Loading stations..." />;
    }

    if (error) {
        return <ErrorState message="Failed to load stations" />;
    }

    return (
        <View style={styles.container}>
            {/* Map */}
            <MapView
                ref={mapViewRef}
                style={styles.map}
                initialRegion={mapRegion}
                customMapStyle={isDark ? GOOGLE_DARK_STYLE : []}
                showsUserLocation
                showsMyLocationButton={false}
            >
                {/* Railway overlay - works on both platforms */}
                {mapType === 'railway' && (
                    <UrlTile
                        urlTemplate={railwayTileUrl}
                        maximumZ={19}
                        flipY={false}
                        zIndex={100}
                    />
                )}

                {/* Station Markers - using image for performance */}
                {stations?.map((station, index) => {
                    const isHighlighted = highlightedStation?.name === station.name;
                    const shouldDim = (lockedTrain || (highlightedStation && !isHighlighted));
                    return (
                        <Marker
                            key={`${station.name}-${index}`}
                            coordinate={{
                                latitude: station.latitude,
                                longitude: station.longitude,
                            }}
                            onPress={() => handleMarkerPress(station)}
                            anchor={{ x: 0.5, y: 0.5 }}
                            image={stationDotImage}
                            opacity={shouldDim ? 0.3 : 1}
                            zIndex={isHighlighted ? 1000 : 100}
                        />
                    );
                })}

                {/* Route Polyline - shows when train is selected */}
                {routeGeometry.length >= 2 && (
                    <Polyline
                        coordinates={routeGeometry.map(([lat, lon]) => ({
                            latitude: lat,
                            longitude: lon,
                        }))}
                        strokeColor="#ec0016"
                        strokeWidth={2}
                    />
                )}

                {/* Train Markers - colored by delay status */}
                {activeTrains.map((train) => (
                    <Marker
                        key={train.tripId}
                        coordinate={{
                            latitude: train.position[0],
                            longitude: train.position[1],
                        }}
                        onPress={() => handleTrainPress(train)}
                        anchor={{ x: 0.5, y: 0.5 }}
                        image={getTrainMarker(train.delay)}
                        zIndex={lockedTrain?.tripId === train.tripId ? 1000 : 500}
                        opacity={lockedTrain && lockedTrain.tripId !== train.tripId ? 0.3 : 1}
                    />
                ))}
            </MapView>

            {/* Train Info Panel - shows when train is selected */}
            {lockedTrain && (
                <View style={[styles.trainInfoPanel, { backgroundColor: isDark ? 'rgba(30,30,30,0.95)' : 'rgba(255,255,255,0.95)' }]}>
                    <View style={styles.trainInfoContent}>
                        <View style={styles.trainInfoLeft}>
                            <Text style={[styles.trainLine, { color: legacyTheme.text }]}>
                                {lockedTrain.line}
                            </Text>
                            <View style={styles.trainDirection}>
                                <Text style={[styles.trainArrow, { color: '#ec0016' }]}>→</Text>
                                <Text style={[styles.trainDestination, { color: legacyTheme.textSecondary }]} numberOfLines={1}>
                                    {lockedTrain.direction}
                                </Text>
                            </View>
                        </View>
                        <TouchableOpacity
                            onPress={() => {
                                setLockedTrain(null);
                                setRouteGeometry([]);
                                // Pan back to the station if one is highlighted
                                if (highlightedStation) {
                                    animateTo(highlightedStation.latitude, highlightedStation.longitude, STATION_ZOOM);
                                }
                            }}
                            style={styles.closeButton}
                        >
                            <Ionicons name="close-circle" size={28} color={legacyTheme.textSecondary} />
                        </TouchableOpacity>
                    </View>
                </View>
            )}

            {/* Station Info Panel - shows when station is highlighted */}
            {highlightedStation && !lockedTrain && (
                <View style={[styles.trainInfoPanel, { backgroundColor: isDark ? 'rgba(30,30,30,0.95)' : 'rgba(255,255,255,0.95)' }]}>
                    <View style={styles.trainInfoContent}>
                        <View style={styles.trainInfoLeft}>
                            <Text style={[styles.stationName, { color: legacyTheme.text }]} numberOfLines={1}>
                                {highlightedStation.name}
                            </Text>
                        </View>
                        <TouchableOpacity
                            onPress={() => {
                                setHighlightedStation(null);
                                setActiveTrains([]);
                            }}
                            style={styles.closeButton}
                        >
                            <Ionicons name="close-circle" size={28} color={legacyTheme.textSecondary} />
                        </TouchableOpacity>
                    </View>
                </View>
            )}

            {/* Settings Menu */}
            {showSettings && (
                <>
                    <TouchableOpacity
                        style={styles.overlay}
                        activeOpacity={1}
                        onPress={() => setShowSettings(false)}
                    />
                    <SettingsMenu
                        onDisconnect={onDisconnect}
                        onSystemStatus={() => {
                            setShowSettings(false);
                            setShowSystemStatus(true);
                        }}
                        onToggleMapType={() => {
                            setMapType(mapType === 'standard' ? 'railway' : 'standard');
                            setShowSettings(false);
                        }}
                        mapType={mapType}
                    />
                </>
            )}

            {/* Search Bar with Settings Button */}
            <View style={styles.searchWrapper}>
                <GlassPanel style={styles.searchContainer}>
                    <View style={styles.searchRow}>
                        <TextInput
                            style={[styles.searchInput, { color: legacyTheme.text }]}
                            placeholder="Search stations..."
                            placeholderTextColor={legacyTheme.textSecondary}
                            value={searchQuery}
                            onChangeText={setSearchQuery}
                            autoCapitalize="none"
                            autoCorrect={false}
                            clearButtonMode="while-editing"
                            returnKeyType="search"
                            onSubmitEditing={() => Keyboard.dismiss()}
                        />
                        <TouchableOpacity
                            onPress={() => setShowSettings(!showSettings)}
                            style={styles.settingsButton}
                        >
                            <Ionicons name="settings-outline" size={24} color={legacyTheme.text} />
                        </TouchableOpacity>
                    </View>
                </GlassPanel>
            </View>

            {/* Search Results */}
            {searchResults.length > 0 && (
                <GlassPanel style={styles.resultsContainer}>
                    <FlatList
                        data={searchResults}
                        keyExtractor={(item, index) => `${item.name}-${index}`}
                        style={{ backgroundColor: 'transparent' }}
                        renderItem={({ item }) => (
                            <TouchableOpacity
                                style={[styles.resultItem, { borderBottomColor: legacyTheme.border }]}
                                onPress={() => handleSearchSelect(item)}
                            >
                                <Text style={[styles.resultText, { color: legacyTheme.text }]}>
                                    {item.name}
                                </Text>
                            </TouchableOpacity>
                        )}
                    />
                </GlassPanel>
            )}

            {/* System Status Modal */}
            <Modal
                visible={showSystemStatus}
                animationType="slide"
                presentationStyle="pageSheet"
                onRequestClose={() => setShowSystemStatus(false)}
            >
                <SystemStatusScreen onClose={() => setShowSystemStatus(false)} />
            </Modal>
        </View>
    );
});

MapScreen.displayName = 'MapScreen';

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    overlay: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'transparent',
        zIndex: 999,
    },
    map: {
        ...StyleSheet.absoluteFillObject,
    },
    markerContainer: {
        alignItems: 'center',
        justifyContent: 'center',
        width: 16,
        height: 16,
    },
    markerDot: {
        width: 10,
        height: 10,
        borderRadius: 5,
        backgroundColor: '#0065BD',
        borderWidth: 2,
        borderColor: 'white',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.3,
        shadowRadius: 3,
        elevation: 3,
    },
    androidMarker: {
        width: 14,
        height: 14,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'transparent',
    },
    androidMarkerDot: {
        width: 14,
        height: 14,
        borderRadius: 7,
        backgroundColor: '#0065BD',
        borderWidth: 3,
        borderColor: '#FFFFFF',
    },
    searchWrapper: {
        position: 'absolute',
        top: spacing.xl + 40,
        left: spacing.md,
        right: spacing.md,
        zIndex: 100,
    },
    searchContainer: {
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
    },
    searchRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    searchInput: {
        ...typography.body,
        flex: 1,
        padding: spacing.sm,
    },
    settingsButton: {
        padding: spacing.sm,
    },
    resultsContainer: {
        position: 'absolute',
        top: spacing.xl + 96,
        left: spacing.md,
        right: spacing.md,
        maxHeight: 250,
    },
    resultItem: {
        padding: spacing.md,
        borderBottomWidth: 1,
    },
    resultText: {
        ...typography.body,
    },
    trainInfoPanel: {
        position: 'absolute',
        bottom: 100,
        left: spacing.md,
        right: spacing.md,
        borderRadius: borderRadius.lg,
        padding: spacing.md,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.2,
        shadowRadius: 8,
        elevation: 8,
    },
    trainInfoContent: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    trainInfoLeft: {
        flex: 1,
    },
    trainLine: {
        fontSize: 20,
        fontWeight: '700',
    },
    trainDirection: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 4,
    },
    trainArrow: {
        fontSize: 18,
        fontWeight: '600',
        marginRight: 6,
    },
    trainDestination: {
        fontSize: 14,
        flex: 1,
    },
    stationName: {
        fontSize: 18,
        fontWeight: '600',
        flex: 1,
    },
    closeButton: {
        padding: spacing.xs,
    },
});

export default MapScreen;
