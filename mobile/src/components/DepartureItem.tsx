import React from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    useColorScheme,
    Platform,
} from 'react-native';
import { Departure } from '../services/api';
import { getPlatformTheme, spacing, borderRadius, elevation } from '../theme/platformTheme';

interface DepartureItemProps {
    departure: Departure;
    onPress?: () => void;
}

// DB Colors matching browser
const TRAIN_COLORS: Record<string, { bg: string; text: string; border?: string }> = {
    'ICE': { bg: '#FFFFFF', text: '#EC0016', border: '#EC0016' },
    'IC': { bg: '#EC0016', text: '#FFFFFF' },
    'EC': { bg: '#EC0016', text: '#FFFFFF' },
};

export const DepartureItem: React.FC<DepartureItemProps> = ({ departure, onPress }) => {
    const colorScheme = useColorScheme();
    const isDark = colorScheme === 'dark';
    const theme = getPlatformTheme(isDark);

    const formatTime = (timeStr: string) => {
        return timeStr.substring(0, 5); // "HH:MM"
    };

    const routeType = departure.routeType || 'ICE';
    const trainColors = TRAIN_COLORS[routeType] || TRAIN_COLORS['ICE'];

    return (
        <TouchableOpacity
            style={[
                styles.container,
                {
                    borderBottomColor: theme.separator,
                    backgroundColor: theme.background,
                    ...Platform.select({
                        android: {
                            elevation: elevation.low,
                            marginHorizontal: spacing.sm,
                            marginVertical: 4,
                            borderRadius: borderRadius.md,
                            borderBottomWidth: 0,
                        },
                        ios: {
                            borderBottomWidth: 0.5,
                        },
                    }),
                },
            ]}
            onPress={onPress}
            activeOpacity={0.7}
            disabled={!onPress}
        >
            {/* Time - Large and Bold */}
            <View style={styles.timeSection}>
                <Text style={[styles.time, { color: theme.text }]}>
                    {formatTime(departure.plannedTime)}
                </Text>
                {departure.delay !== undefined && departure.delay !== null ? (
                    departure.delay === 0 ? (
                        <Text style={styles.onTime}>✓ On time</Text>
                    ) : (
                        <View style={styles.delayBadge}>
                            <Text style={styles.delayText}>+{departure.delay} min</Text>
                        </View>
                    )
                ) : null}
            </View>

            {/* Main Info */}
            <View style={styles.mainSection}>
                {/* Destination - Primary */}
                <Text style={[styles.destination, { color: theme.text }]} numberOfLines={1}>
                    {departure.direction || 'Unknown'}
                </Text>

                {/* Train Type & Number */}
                <View style={styles.trainInfo}>
                    <View
                        style={[
                            styles.trainBadge,
                            {
                                backgroundColor: trainColors.bg,
                                borderWidth: routeType === 'ICE' ? 2 : 0,
                                borderColor: trainColors.border || 'transparent',
                                ...Platform.select({
                                    android: {
                                        elevation: elevation.low,
                                    },
                                }),
                            },
                        ]}
                    >
                        <Text style={[styles.trainType, { color: trainColors.text }]}>
                            {routeType}
                        </Text>
                    </View>
                    <Text style={[styles.trainNumber, { color: theme.textSecondary }]}>
                        {departure.line}
                    </Text>
                </View>
            </View>

            {/* Platform */}
            {departure.platform && (
                <View style={styles.platformSection}>
                    <Text style={[styles.platformLabel, { color: theme.textSecondary }]}>Platform</Text>
                    <Text style={[styles.platform, { color: theme.text }]}>
                        {departure.platform.replace('Gl. ', '').replace('Gleis ', '')}
                    </Text>
                </View>
            )}
        </TouchableOpacity>
    );
};

const styles = StyleSheet.create({
    container: {
        flexDirection: 'row',
        alignItems: 'stretch',
        paddingVertical: 16,
        paddingHorizontal: 16,
    },
    timeSection: {
        minWidth: 80,
        paddingRight: 12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    time: {
        fontSize: 28,
        fontWeight: '700',
        letterSpacing: -1,
        lineHeight: 32,
        fontFamily: Platform.OS === 'android' ? 'Roboto' : undefined,
    },
    onTime: {
        fontSize: 11,
        fontWeight: '600',
        color: '#34C759',
        marginTop: 3,
    },
    delayBadge: {
        backgroundColor: '#FF3B30',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: borderRadius.sm,
        marginTop: 3,
    },
    delayText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#FFFFFF',
    },
    mainSection: {
        flex: 1,
        paddingVertical: 6,
        justifyContent: 'center',
    },
    destination: {
        fontSize: 18,
        fontWeight: '700',
        marginBottom: 6,
        fontFamily: Platform.OS === 'android' ? 'Roboto' : undefined,
    },
    trainInfo: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    trainBadge: {
        minWidth: 44,
        height: 22,
        paddingHorizontal: 6,
        borderRadius: borderRadius.sm,
        alignItems: 'center',
        justifyContent: 'center',
    },
    trainType: {
        fontSize: 12,
        fontWeight: '700',
        letterSpacing: 0.5,
        fontFamily: Platform.OS === 'android' ? 'Roboto' : undefined,
    },
    trainNumber: {
        fontSize: 14,
        fontWeight: '500',
        fontFamily: Platform.OS === 'android' ? 'Roboto' : undefined,
    },
    platformSection: {
        minWidth: 60,
        paddingLeft: 12,
        alignItems: 'flex-end',
        justifyContent: 'center',
    },
    platformLabel: {
        fontSize: 11,
        marginBottom: 2,
        fontFamily: Platform.OS === 'android' ? 'Roboto' : undefined,
    },
    platform: {
        fontSize: 20,
        fontWeight: '700',
        fontFamily: Platform.OS === 'android' ? 'Roboto' : undefined,
    },
});

export default DepartureItem;
