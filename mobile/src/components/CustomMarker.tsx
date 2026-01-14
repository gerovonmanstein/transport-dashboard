import React from 'react';
import { View, StyleSheet } from 'react-native';

interface CustomMarkerProps {
    size?: number;
}

export const CustomMarker: React.FC<CustomMarkerProps> = ({ size = 8 }) => {
    return (
        <View style={styles.container}>
            <View style={[styles.dot, { width: size, height: size, borderRadius: size / 2 }]} />
            <View style={[styles.pulse, { width: size * 2, height: size * 2, borderRadius: size }]} />
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        alignItems: 'center',
        justifyContent: 'center',
    },
    dot: {
        backgroundColor: '#0065BD',
        position: 'absolute',
        zIndex: 2,
    },
    pulse: {
        backgroundColor: 'rgba(0, 101, 189, 0.3)',
        position: 'absolute',
        zIndex: 1,
    },
});

export default CustomMarker;
