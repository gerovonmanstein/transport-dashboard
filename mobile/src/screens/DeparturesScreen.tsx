import React from 'react';
import { View, StyleSheet, FlatList, useColorScheme } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { DepartureItem } from '../components/DepartureItem';
import { LoadingState, ErrorState, EmptyState } from '../components/States';
import api, { Departure } from '../services/api';
import { getPlatformTheme } from '../theme/platformTheme';

interface Props {
    stationName: string;
    compact?: boolean;
    onDeparturePress?: (departure: Departure) => void;
}

export const DeparturesScreen: React.FC<Props> = ({ stationName, compact = false, onDeparturePress }) => {
    const colorScheme = useColorScheme();
    const isDark = colorScheme === 'dark';
    const theme = getPlatformTheme(isDark);

    const { data: departures, isLoading, error } = useQuery({
        queryKey: ['departures', stationName],
        queryFn: async () => {
            const result = await api.getDepartures(stationName, 50);
            return result;
        },
        refetchInterval: 60000,
        enabled: !!stationName,
    });

    if (isLoading) {
        return <LoadingState message="Loading departures..." />;
    }

    if (error) {
        return <ErrorState message="Failed to load departures" />;
    }

    if (!departures || departures.length === 0) {
        return <EmptyState message="No departures found" excuse="" />;
    }

    return (
        <View style={[styles.container, { backgroundColor: theme.background }]}>
            <FlatList
                data={departures}
                keyExtractor={(item, index) => `dep-${item.line}-${item.plannedTime}-${index}`}
                renderItem={({ item }) => (
                    <DepartureItem
                        departure={item}
                        onPress={onDeparturePress ? () => onDeparturePress(item) : undefined}
                    />
                )}
                showsVerticalScrollIndicator={true}
                contentContainerStyle={styles.listContent}
            />
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    listContent: {
        paddingTop: 4,
    },
});

export default DeparturesScreen;

