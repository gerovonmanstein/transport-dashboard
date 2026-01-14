import React, { useState, useEffect } from 'react';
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
    Image,
} from 'react-native';
import MapView, { Marker, UrlTile } from 'react-native-maps';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GlassPanel } from '../components/GlassPanel';
import { LoadingState, ErrorState } from '../components/States';
import SettingsMenu from '../components/SettingsMenu';
import SystemStatusScreen from './SystemStatusScreen';
import api, { Station } from '../services/api';
import cache from '../services/cache';
import { colors, spacing, typography, borderRadius } from '../theme';
import { getPlatformTheme } from '../theme/platformTheme';

import { MARKER_RED_DOT, GOOGLE_DARK_STYLE } from '../constants/mapStyles';
import { MARKER_BASE64 } from '../constants/marker';

interface Props {
    onStationSelect: (station: Station) => void;
    onDisconnect: () => void;
}

export const MapScreen: React.FC<Props> = ({ onStationSelect, onDisconnect }) => {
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

    // Map tile URLs - matching web version
    const lightTileUrl = 'https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png';
    const darkTileUrl = 'https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}';
    const railwayTileUrl = 'https://a.tiles.openrailwaymap.org/standard/{z}/{x}/{y}.png';
    const selectedTileUrl = isDark ? darkTileUrl : lightTileUrl;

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

    const handleMarkerPress = (station: Station) => {
        Keyboard.dismiss();
        onStationSelect(station);
    };

    const handleSearchSelect = (station: Station) => {
        setSearchQuery('');
        setSearchResults([]);
        Keyboard.dismiss();
        setMapRegion({
            latitude: station.latitude,
            longitude: station.longitude,
            latitudeDelta: 0.1,
            longitudeDelta: 0.1,
        });
        onStationSelect(station);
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
                style={styles.map}
                initialRegion={mapRegion}
                region={mapRegion}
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

                {/* Station Markers - using local asset */}
                {stations?.map((station, index) => (
                    <Marker
                        key={`${station.name}-${index}`}
                        coordinate={{
                            latitude: station.latitude,
                            longitude: station.longitude,
                        }}
                        title={station.name}
                        onPress={() => handleMarkerPress(station)}
                        anchor={{ x: 0.5, y: 0.5 }}
                    >
                        <Image
                            source={{ uri: `data:image/png;base64,${MARKER_BASE64}` }}
                            style={{ width: 10, height: 10 }}
                            resizeMode="contain"
                        />
                    </Marker>
                ))}
            </MapView>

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
};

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
});

export default MapScreen;
