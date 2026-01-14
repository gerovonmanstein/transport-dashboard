import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    RefreshControl,
    useColorScheme,
    TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { BlurView } from 'expo-blur';
import { GlassPanel } from '../components/GlassPanel';
import { LoadingState, ErrorState } from '../components/States';
import { Ionicons } from '@expo/vector-icons';
import api from '../services/api';
import { TUM_COLORS, colors, spacing, typography, borderRadius } from '../theme';

interface Props {
    onClose?: () => void;
}

export const SystemStatusScreen: React.FC<Props> = ({ onClose }) => {
    const colorScheme = useColorScheme();
    const isDark = colorScheme === 'dark';
    const theme = isDark ? colors.dark : colors.light;

    const { data: status, isLoading, error, refetch, isRefetching } = useQuery({
        queryKey: ['system-status'],
        queryFn: () => api.getStatus(),
        refetchInterval: 30000, // Refresh every 30 seconds
    });

    if (isLoading) {
        return <LoadingState message="Loading system status..." />;
    }

    if (error || !status) {
        return <ErrorState message="Failed to load system status" />;
    }

    const StatusIndicator = ({ ready }: { ready: boolean }) => (
        <View style={[
            styles.statusDot,
            { backgroundColor: ready ? colors.success : colors.danger }
        ]} />
    );

    return (
        <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top']}>
            <ScrollView
                style={styles.container}
                contentContainerStyle={styles.content}
                refreshControl={
                    <RefreshControl
                        refreshing={isRefetching}
                        onRefresh={refetch}
                        tintColor={TUM_COLORS.primary}
                    />
                }
            >
                {/* Header */}
                <View style={styles.header}>
                    <View style={styles.headerRow}>
                        <View>
                            <Text style={[styles.title, { color: theme.text }]}>System Status</Text>
                            <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
                                Backend Monitoring
                            </Text>
                        </View>
                        {onClose && (
                            <TouchableOpacity onPress={onClose} style={styles.closeButton}>
                                <Ionicons name="close-circle" size={32} color={theme.textSecondary} />
                            </TouchableOpacity>
                        )}
                    </View>
                </View>

                {/* Overall Status Card */}
                <GlassPanel style={styles.overallCard}>
                    <View style={styles.overallStatus}>
                        <View style={[
                            styles.statusIcon,
                            {
                                backgroundColor: status.allServicesReady
                                    ? 'rgba(52, 199, 89, 0.2)'
                                    : 'rgba(255, 149, 0, 0.2)'
                            }
                        ]}>
                            <Text style={styles.statusEmoji}>
                                {status.allServicesReady ? '✓' : '⚠'}
                            </Text>
                        </View>
                        <View style={styles.overallTextContainer}>
                            <Text style={[styles.overallTitle, { color: theme.text }]}>
                                {status.allServicesReady ? 'All Systems Operational' : 'Systems Starting'}
                            </Text>
                            <Text style={[styles.overallSubtitle, { color: theme.textSecondary }]}>
                                Last checked: {new Date().toLocaleTimeString()}
                            </Text>
                        </View>
                    </View>
                </GlassPanel>

                {/* Services Grid */}
                <View style={styles.servicesGrid}>
                    {/* API Server */}
                    <GlassPanel style={styles.serviceCard}>
                        <View style={styles.serviceHeader}>
                            <StatusIndicator ready={status.apiServer.ready} />
                            <Text style={[styles.serviceTitle, { color: theme.text }]}>
                                API Server
                            </Text>
                        </View>
                        <Text style={[styles.serviceDetail, { color: theme.textSecondary }]}>
                            {status.apiServer.name}
                        </Text>
                        <Text style={[styles.serviceDetail, { color: theme.textSecondary }]}>
                            Port: {status.apiServer.port}
                        </Text>
                    </GlassPanel>

                    {/* Oxigraph */}
                    <GlassPanel style={styles.serviceCard}>
                        <View style={styles.serviceHeader}>
                            <StatusIndicator ready={status.oxigraph.ready} />
                            <Text style={[styles.serviceTitle, { color: theme.text }]}>
                                Oxigraph
                            </Text>
                        </View>
                        <Text style={[styles.serviceDetail, { color: theme.textSecondary }]}>
                            RDF Database
                        </Text>
                        <Text style={[styles.serviceDetail, { color: theme.textSecondary }]}>
                            Port: {status.oxigraph.port}
                        </Text>
                    </GlassPanel>
                </View>

                {/* Data Statistics */}
                <GlassPanel style={styles.statsCard}>
                    <Text style={[styles.sectionTitle, { color: theme.text }]}>
                        Data Statistics
                    </Text>

                    <View style={styles.statRow}>
                        <Text style={[styles.statLabel, { color: theme.textSecondary }]}>
                            Station Index
                        </Text>
                        <View style={styles.statValueContainer}>
                            <StatusIndicator ready={status.stationIndex.ready} />
                            <Text style={[styles.statValue, { color: theme.text }]}>
                                {status.stationIndex.stationCount.toLocaleString()} stations
                            </Text>
                        </View>
                    </View>

                    <View style={[styles.statRow, { borderTopWidth: 1, borderTopColor: theme.border }]}>
                        <Text style={[styles.statLabel, { color: theme.textSecondary }]}>
                            Departure Data
                        </Text>
                        <View style={styles.statValueContainer}>
                            <StatusIndicator ready={status.departureData.loaded} />
                            <Text style={[styles.statValue, { color: theme.text }]}>
                                {status.departureData.count.toLocaleString()} departures
                            </Text>
                        </View>
                    </View>
                </GlassPanel>

                {/* Technical Information */}
                <GlassPanel style={styles.infoCard}>
                    <Text style={[styles.sectionTitle, { color: theme.text }]}>
                        Technical Information
                    </Text>

                    <View style={styles.infoRow}>
                        <Text style={[styles.infoLabel, { color: theme.textSecondary }]}>
                            API Version
                        </Text>
                        <Text style={[styles.infoValue, { color: theme.text }]}>
                            v3.0
                        </Text>
                    </View>

                    <View style={[styles.infoRow, { borderTopWidth: 1, borderTopColor: theme.border }]}>
                        <Text style={[styles.infoLabel, { color: theme.textSecondary }]}>
                            Database Type
                        </Text>
                        <Text style={[styles.infoValue, { color: theme.text }]}>
                            Oxigraph RDF Store
                        </Text>
                    </View>

                    <View style={[styles.infoRow, { borderTopWidth: 1, borderTopColor: theme.border }]}>
                        <Text style={[styles.infoLabel, { color: theme.textSecondary }]}>
                            Data Source
                        </Text>
                        <Text style={[styles.infoValue, { color: theme.text }]}>
                            GTFS Germany
                        </Text>
                    </View>

                    <View style={[styles.infoRow, { borderTopWidth: 1, borderTopColor: theme.border }]}>
                        <Text style={[styles.infoLabel, { color: theme.textSecondary }]}>
                            Backend Framework
                        </Text>
                        <Text style={[styles.infoValue, { color: theme.text }]}>
                            FastAPI + Python
                        </Text>
                    </View>
                </GlassPanel>
            </ScrollView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
    },
    container: {
        flex: 1,
    },
    content: {
        padding: spacing.md,
        paddingBottom: 100, // Space for bottom navigation
    },
    header: {
        marginBottom: spacing.lg,
        paddingTop: spacing.md,
    },
    headerRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
    },
    closeButton: {
        padding: spacing.xs,
    },
    title: {
        ...typography.title1,
        marginBottom: spacing.xs,
    },
    subtitle: {
        ...typography.subheadline,
    },
    overallCard: {
        marginBottom: spacing.md,
        padding: spacing.lg,
    },
    overallStatus: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    statusIcon: {
        width: 60,
        height: 60,
        borderRadius: 30,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: spacing.md,
    },
    statusEmoji: {
        fontSize: 30,
    },
    overallTextContainer: {
        flex: 1,
    },
    overallTitle: {
        ...typography.headline,
        marginBottom: spacing.xs,
    },
    overallSubtitle: {
        ...typography.footnote,
    },
    servicesGrid: {
        flexDirection: 'row',
        gap: spacing.md,
        marginBottom: spacing.md,
    },
    serviceCard: {
        flex: 1,
        padding: spacing.md,
    },
    serviceHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: spacing.sm,
    },
    statusDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        marginRight: spacing.xs,
    },
    serviceTitle: {
        ...typography.headline,
        fontSize: 15,
    },
    serviceDetail: {
        ...typography.caption1,
        marginTop: 2,
    },
    statsCard: {
        padding: spacing.lg,
        marginBottom: spacing.md,
    },
    sectionTitle: {
        ...typography.headline,
        marginBottom: spacing.md,
    },
    statRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: spacing.md,
    },
    statLabel: {
        ...typography.body,
    },
    statValueContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.xs,
    },
    statValue: {
        ...typography.body,
        fontWeight: '600',
    },
    infoCard: {
        padding: spacing.lg,
        marginBottom: spacing.md,
    },
    infoRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        paddingVertical: spacing.md,
    },
    infoLabel: {
        ...typography.subheadline,
    },
    infoValue: {
        ...typography.subheadline,
        fontWeight: '600',
    },
});

export default SystemStatusScreen;
