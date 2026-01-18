import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, useColorScheme, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { spacing, getPlatformTheme } from '../theme/platformTheme';

interface Props {
    onDisconnect: () => void;
    onSystemStatus: () => void;
    onToggleMapType: () => void;
    mapType: 'standard' | 'railway';
}

export const SettingsMenu: React.FC<Props> = ({ onDisconnect, onSystemStatus, onToggleMapType, mapType }) => {
    const colorScheme = useColorScheme();
    const isDark = colorScheme === 'dark';
    const theme = getPlatformTheme(isDark);

    const mapLabel = Platform.OS === 'android'
        ? (mapType === 'standard' ? 'Show Railway Map' : 'Show Standard Map')
        : (mapType === 'standard' ? 'Show Railway Overlay' : 'Show Apple Maps');

    const MenuContainer = Platform.OS === 'ios' ? BlurView : View;
    const menuProps: any = Platform.OS === 'ios'
        ? { intensity: 95, tint: (isDark ? 'dark' : 'light') }
        : {};

    return (
        <MenuContainer {...menuProps} style={[
            styles.menu,
            Platform.OS === 'android' && { backgroundColor: theme.elevated }
        ]}>
            {Platform.OS !== 'android' && (
                <>
                    <TouchableOpacity style={styles.menuItem} onPress={onToggleMapType}>
                        <Ionicons name="map-outline" size={22} color={theme.primary} />
                        <Text style={[styles.menuText, { color: theme.text }]}>{mapLabel}</Text>
                    </TouchableOpacity>
                    <View style={[styles.divider, { backgroundColor: theme.separator }]} />
                </>
            )}
            <TouchableOpacity style={styles.menuItem} onPress={onSystemStatus}>
                <Ionicons name="information-circle-outline" size={22} color={theme.primary} />
                <Text style={[styles.menuText, { color: theme.text }]}>System Status</Text>
            </TouchableOpacity>
            <View style={[styles.divider, { backgroundColor: theme.separator }]} />
            <TouchableOpacity style={styles.menuItem} onPress={onDisconnect}>
                <Ionicons name="swap-horizontal-outline" size={22} color="#FF3B30" />
                <Text style={[styles.menuText, { color: '#FF3B30' }]}>Change Server</Text>
            </TouchableOpacity>
        </MenuContainer>
    );
};

const styles = StyleSheet.create({
    menu: {
        position: 'absolute',
        top: spacing.xl + 100,
        right: spacing.md,
        borderRadius: 12,
        overflow: 'hidden',
        minWidth: 220,
        zIndex: 1000,
        ...Platform.select({
            android: {
                elevation: 16,
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: 0.3,
                shadowRadius: 8,
            },
            ios: {
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: 0.25,
                shadowRadius: 8,
            },
        }),
    },
    menuItem: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: spacing.md,
        backgroundColor: 'transparent',
        gap: spacing.sm,
    },
    divider: {
        height: 0.5,
    },
    menuText: {
        fontSize: 17,
        fontWeight: '400',
        fontFamily: Platform.OS === 'android' ? 'Roboto' : undefined,
    },
});

export default SettingsMenu;
