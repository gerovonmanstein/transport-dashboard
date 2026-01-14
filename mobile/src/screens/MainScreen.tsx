import React, { useState } from 'react';
import { View, StyleSheet } from 'react-native';
import MapScreen from './MapScreen';
import DeparturesScreen from './DeparturesScreen';
import AppleMapsSheet from '../components/AppleMapsSheet';
import { Station } from '../services/api';

interface Props {
    onDisconnect: () => void;
}

export const MainScreen: React.FC<Props> = ({ onDisconnect }) => {
    const [selectedStation, setSelectedStation] = useState<Station | null>(null);

    const handleStationSelect = (station: Station) => {
        setSelectedStation(station);
    };

    const handleClose = () => {
        setSelectedStation(null);
    };

    return (
        <View style={styles.container}>
            <MapScreen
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
