import React from 'react';
import { View, StyleSheet, ViewStyle, Platform, useColorScheme } from 'react-native';
import { BlurView } from 'expo-blur';
import { borderRadius, elevation, getPlatformTheme } from '../theme/platformTheme';

interface GlassPanelProps {
    children: React.ReactNode;
    style?: ViewStyle;
    intensity?: number;
}

export const GlassPanel: React.FC<GlassPanelProps> = ({
    children,
    style,
    intensity = 95
}) => {
    const colorScheme = useColorScheme();
    const isDark = colorScheme === 'dark';
    const theme = getPlatformTheme(isDark);

    // iOS: Use BlurView for glass effect
    if (Platform.OS === 'ios') {
        return (
            <BlurView
                intensity={intensity}
                tint={isDark ? 'dark' : 'light'}
                style={[styles.container, style]}
            >
                {children}
            </BlurView>
        );
    }

    // Android: Use solid background with elevation and dark mode support
    return (
        <View style={[
            styles.container,
            styles.androidContainer,
            { backgroundColor: theme.elevated },
            style
        ]}>
            {children}
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        borderRadius: borderRadius.md,
        overflow: 'hidden',
    },
    androidContainer: {
        elevation: elevation.medium,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
    },
});

export default GlassPanel;
