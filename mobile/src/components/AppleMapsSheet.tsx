import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, useColorScheme, Dimensions, Platform } from 'react-native';
import { BlurView } from 'expo-blur';
import { Ionicons } from '@expo/vector-icons';
import { getPlatformTheme, spacing, borderRadius, elevation } from '../theme/platformTheme';

const { height } = Dimensions.get('window');

interface Props {
    visible: boolean;
    stationName: string;
    onClose: () => void;
    children: React.ReactNode;
}

export const AppleMapsSheet: React.FC<Props> = ({ visible, stationName, onClose, children }) => {
    const colorScheme = useColorScheme();
    const isDark = colorScheme === 'dark';
    const theme = getPlatformTheme(isDark);

    if (!visible) return null;

    const BottomSheet = Platform.OS === 'ios' ? BlurView : View;

    return (
        <View style={styles.overlay}>
            <TouchableOpacity
                style={[styles.backdrop, { backgroundColor: isDark ? 'rgba(0, 0, 0, 0.6)' : 'rgba(0, 0, 0, 0.3)' }]}
                activeOpacity={1}
                onPress={onClose}
            />

            <BottomSheet
                intensity={isDark ? 80 : 95}
                tint={isDark ? 'dark' : 'light'}
                style={[
                    styles.sheet,
                    {
                        backgroundColor: Platform.OS === 'ios'
                            ? (isDark ? 'rgba(28, 28, 30, 0.95)' : 'rgba(255, 255, 255, 0.95)')
                            : theme.background,
                        ...Platform.select({
                            android: {
                                elevation: elevation.high,
                                shadowColor: '#000',
                                shadowOffset: { width: 0, height: -4 },
                                shadowOpacity: 0.3,
                                shadowRadius: 8,
                            },
                        }),
                    },
                ]}
            >
                {/* Handle - iOS only */}
                {Platform.OS === 'ios' && (
                    <View style={styles.handleContainer}>
                        <View style={[styles.handle, { backgroundColor: isDark ? '#48484A' : '#D1D1D6' }]} />
                    </View>
                )}

                {/* Header */}
                <View style={[styles.header, { borderBottomColor: theme.separator }]}>
                    <View style={styles.headerContent}>
                        <Text style={[styles.stationName, { color: theme.text }]}>{stationName}</Text>
                        <Text style={[styles.subtitle, { color: theme.textSecondary }]}>Departures</Text>
                    </View>
                    <TouchableOpacity onPress={onClose} style={styles.closeButton}>
                        <Ionicons name="close-circle" size={28} color={theme.textSecondary} />
                    </TouchableOpacity>
                </View>

                {/* Content */}
                <View style={styles.content}>
                    {children}
                </View>
            </BottomSheet>
        </View>
    );
};

const styles = StyleSheet.create({
    overlay: {
        ...StyleSheet.absoluteFillObject,
        justifyContent: 'flex-end',
    },
    backdrop: {
        ...StyleSheet.absoluteFillObject,
    },
    sheet: {
        height: height * 0.5,
        borderTopLeftRadius: borderRadius.lg,
        borderTopRightRadius: borderRadius.lg,
        overflow: 'hidden',
    },
    handleContainer: {
        alignItems: 'center',
        paddingTop: 8,
        paddingBottom: 4,
    },
    handle: {
        width: 36,
        height: 5,
        borderRadius: 3,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: spacing.lg,
        paddingTop: Platform.OS === 'android' ? spacing.md : 0,
        paddingBottom: spacing.md,
        borderBottomWidth: Platform.OS === 'android' ? 0 : 0.5,
    },
    headerContent: {
        flex: 1,
    },
    stationName: {
        fontSize: 22,
        fontWeight: '700',
        marginBottom: 2,
        fontFamily: Platform.OS === 'android' ? 'Roboto' : undefined,
    },
    subtitle: {
        fontSize: 15,
        fontWeight: '400',
        fontFamily: Platform.OS === 'android' ? 'Roboto' : undefined,
    },
    closeButton: {
        padding: spacing.xs,
    },
    content: {
        flex: 1,
    },
});

export default AppleMapsSheet;
