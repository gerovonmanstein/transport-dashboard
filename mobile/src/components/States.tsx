import React from 'react';
import {
    View,
    Text,
    StyleSheet,
    ActivityIndicator,
    useColorScheme,
} from 'react-native';
import { colors, spacing, typography } from '../theme';

interface LoadingStateProps {
    message?: string;
}

export const LoadingState: React.FC<LoadingStateProps> = ({
    message = 'Loading...'
}) => {
    const colorScheme = useColorScheme();
    const isDark = colorScheme === 'dark';
    const theme = isDark ? colors.dark : colors.light;

    return (
        <View style={styles.container}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={[styles.message, { color: theme.textSecondary }]}>
                {message}
            </Text>
        </View>
    );
};

interface ErrorStateProps {
    message?: string;
    onRetry?: () => void;
}

export const ErrorState: React.FC<ErrorStateProps> = ({
    message = 'Something went wrong',
}) => {
    const colorScheme = useColorScheme();
    const isDark = colorScheme === 'dark';
    const theme = isDark ? colors.dark : colors.light;

    return (
        <View style={styles.container}>
            <Text style={styles.emoji}>⚠️</Text>
            <Text style={[styles.errorMessage, { color: theme.text }]}>
                {message}
            </Text>
        </View>
    );
};

interface EmptyStateProps {
    message?: string;
    excuse?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
    message = 'No data available',
    excuse,
}) => {
    const colorScheme = useColorScheme();
    const isDark = colorScheme === 'dark';
    const theme = isDark ? colors.dark : colors.light;

    // Funny Deutsche Bahn excuse messages (from browser)
    const excuses = [
        "🍂 Leaves on the tracks... in December.",
        "🌡️ The rails are too hot. Or too cold. We're not sure.",
        "🐿️ A squirrel looked at the overhead wire suspiciously.",
        "👻 Conductor saw something spooky. Taking a break.",
        "📱 The WiFi on the train wasn't loading TikTok.",
        "🤔 Engineering thinks about it. Very hard.",
        "🎭 The train is having an existential crisis.",
        "☕ The driver's coffee was too hot. Safety first!",
    ];

    const randomExcuse = excuse || excuses[Math.floor(Math.random() * excuses.length)];

    return (
        <View style={styles.container}>
            <Text style={styles.bigEmoji}>🚂💨</Text>
            <Text style={[styles.emptyMessage, { color: theme.text }]}>
                {message}
            </Text>
            {excuse !== undefined && (
                <Text style={[styles.excuseText, { color: theme.textSecondary }]}>
                    Official reason: {randomExcuse}
                </Text>
            )}
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: spacing.xl,
    },
    message: {
        ...typography.body,
        marginTop: spacing.md,
        textAlign: 'center',
    },
    errorMessage: {
        ...typography.body,
        textAlign: 'center',
    },
    emptyMessage: {
        ...typography.headline,
        textAlign: 'center',
        marginBottom: spacing.sm,
    },
    excuseText: {
        ...typography.subheadline,
        textAlign: 'center',
        fontStyle: 'italic',
    },
    emoji: {
        fontSize: 64,
        marginBottom: spacing.md,
    },
    bigEmoji: {
        fontSize: 48,
        marginBottom: spacing.md,
    },
});
