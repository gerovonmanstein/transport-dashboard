import React, { useState, useRef, useCallback } from 'react';
import { View, StyleSheet } from 'react-native';
import MapScreen, { MapScreenRef } from './MapScreen';
import DeparturesScreen from './DeparturesScreen';
import AppleMapsSheet from '../components/AppleMapsSheet';
import { Station, Departure } from '../services/api';

interface Props {
    onDisconnect: () => void;
}

export const MainScreen: React.FC<Props> = ({ onDisconnect }) => {
    const [selectedStation, setSelectedStation] = useState<Station | null>(null);
    const mapRef = useRef<MapScreenRef>(null);

    const handleStationSelect = (station: Station) => {
        setSelectedStation(station);
    };

    const handleClose = () => {
        // When closing departure board, highlight the station on the map
        if (selectedStation && mapRef.current) {
            mapRef.current.highlightStation(selectedStation);
        }
        setSelectedStation(null);
    };

    // Handle departure tap - close departure board and select train on map
    const handleDeparturePress = useCallback((departure: Departure) => {
        if (mapRef.current && departure.line && departure.direction && selectedStation) {
            // Pass the station so closing train returns to station view
            mapRef.current.selectTrainByDeparture(departure.line, departure.direction, selectedStation);
            // Close the departure board
            setSelectedStation(null);
        }
    }, [selectedStation]);

    return (
        <View style={styles.container}>
            <MapScreen
                ref={mapRef}
                onStationSelect={handleStationSelect}
                onDisconnect={onDisconnect}
            />

            {/* Apple Maps-style Bottom Sheet */}
            {selectedStation && (
                <AppleMapsSheet
                    visible={!!selectedStation}
                    stationName={selectedStation.name}
                    onClose={handleClose}
                >
                    <DeparturesScreen
                        stationName={selectedStation.name}
                        compact={true}
                        onDeparturePress={handleDeparturePress}
                    />
                </AppleMapsSheet>
            )}
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
});

export default MainScreen;

