import React, { useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    TextInput,
    useColorScheme,
    ActivityIndicator,
    Platform,
    Alert,
    Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import api from '../services/api';
import { TUM_COLORS, colors, spacing, typography, borderRadius } from '../theme';

const { width } = Dimensions.get('window');

interface Props {
    onComplete: () => void;
}

export const WelcomeScreen: React.FC<Props> = ({ onComplete }) => {
    const colorScheme = useColorScheme();
    const isDark = colorScheme === 'dark';

    const [mode, setMode] = useState<'select' | 'custom'>('select');
    const [customURL, setCustomURL] = useState('');
    const [isConnecting, setIsConnecting] = useState(false);
    const [error, setError] = useState('');

    const handleConnectToServer = async (url: string) => {
        console.log(`[Debug] connecting to ${url}`);
        // Alert.alert('Debug', `Connecting to: ${url}`);

        setIsConnecting(true);
        setError('');

        try {
            console.log('[Debug] calling api.testConnection');
            const isValid = await api.testConnection(url);
            console.log(`[Debug] isValid: ${isValid}`);

            if (!isValid) {
                throw new Error('Could not connect to server');
            }

            await api.setServerURL(url);
            await AsyncStorage.setItem('serverConfig', JSON.stringify({ url }));
            onComplete();
        } catch (err) {
            console.error('[Debug] Connection error:', err);
            // Alert.alert('Debug', `Error: ${JSON.stringify(err)}`);
            setError('Connection failed. Please check the URL and try again.');
        } finally {
            setIsConnecting(false);
        }
    };

    const handleSelectHosted = () => {
        handleConnectToServer('https://trains.onthewifi.com');
    };

    const handleConnectCustom = () => {
        if (!customURL.trim()) {
            setError('Please enter a server URL');
            return;
        }
        handleConnectToServer(customURL);
    };

    return (
        <View style={styles.container}>
            <LinearGradient
                colors={[TUM_COLORS.primary, TUM_COLORS.secondary]}
                style={StyleSheet.absoluteFillObject}
            />

            <SafeAreaView style={styles.safeArea}>
                {/* Header with Glass Effect */}
                <View style={styles.header}>
                    <BlurView intensity={20} tint="light" style={styles.headerBlur}>
                        <View style={styles.headerContent}>
                            <View style={styles.logoContainer}>
                                <View style={styles.logo}>
                                    <Text style={styles.logoText}>TUM</Text>
                                </View>
                            </View>
                            <Text style={styles.title}>Transport Tracker</Text>
                            <Text style={styles.subtitle}>Bachelor Practical Course</Text>
                        </View>
                    </BlurView>
                </View>

                {/* Main Content Area */}
                <View style={styles.content}>
                    {mode === 'select' ? (
                        <>
                            {/* Hosted Server Card */}
                            <TouchableOpacity
                                style={styles.cardWrapper}
                                onPress={handleSelectHosted}
                                disabled={isConnecting}
                                activeOpacity={0.9}
                            >
                                <BlurView intensity={80} tint={isDark ? 'dark' : 'light'} style={styles.glassCard}>
                                    <View style={styles.cardContent}>
                                        <View style={styles.cardIcon}>
                                            <Ionicons name="flash" size={30} color="white" />
                                        </View>
                                        <Text style={styles.cardTitle}>Connect to Server</Text>
                                        <Text style={styles.cardDescription}>
                                            Use configured backend server
                                        </Text>
                                        {isConnecting && (
                                            <ActivityIndicator
                                                color={TUM_COLORS.primary}
                                                style={styles.loader}
                                            />
                                        )}
                                    </View>
                                </BlurView>
                            </TouchableOpacity>

                            {/* Custom Server Card */}
                            <TouchableOpacity
                                style={styles.cardWrapper}
                                onPress={() => setMode('custom')}
                                disabled={isConnecting}
                                activeOpacity={0.9}
                            >
                                <BlurView intensity={80} tint={isDark ? 'dark' : 'light'} style={styles.glassCard}>
                                    <View style={styles.cardContent}>
                                        <View style={styles.cardIcon}>
                                            <Ionicons name="build" size={30} color="white" />
                                        </View>
                                        <Text style={styles.cardTitle}>Custom Server</Text>
                                        <Text style={styles.cardDescription}>
                                            Enter your own server URL
                                        </Text>
                                    </View>
                                </BlurView>
                            </TouchableOpacity>
                        </>
                    ) : (
                        <View style={styles.cardWrapper}>
                            <BlurView intensity={80} tint={isDark ? 'dark' : 'light'} style={styles.glassCard}>
                                <View style={styles.cardContent}>
                                    <Text style={styles.inputLabel}>Server URL</Text>
                                    <TextInput
                                        style={styles.input}
                                        value={customURL}
                                        onChangeText={setCustomURL}
                                        placeholder="http://192.168.1.100:8080"
                                        placeholderTextColor="rgba(255,255,255,0.5)"
                                        autoCapitalize="none"
                                        autoCorrect={false}
                                        keyboardType="url"
                                    />

                                    <View style={styles.buttonRow}>
                                        <TouchableOpacity
                                            style={[styles.button, styles.buttonSecondary]}
                                            onPress={() => {
                                                setMode('select');
                                                setCustomURL('');
                                                setError('');
                                            }}
                                            disabled={isConnecting}
                                        >
                                            <Text style={styles.buttonTextSecondary}>Back</Text>
                                        </TouchableOpacity>

                                        <TouchableOpacity
                                            style={styles.button}
                                            onPress={handleConnectCustom}
                                            disabled={isConnecting}
                                        >
                                            {isConnecting ? (
                                                <ActivityIndicator color={TUM_COLORS.white} />
                                            ) : (
                                                <Text style={styles.buttonText}>Connect</Text>
                                            )}
                                        </TouchableOpacity>
                                    </View>
                                </View>
                            </BlurView>
                        </View>
                    )}

                    {/* Error Message */}
                    {error ? (
                        <BlurView intensity={80} tint="dark" style={styles.errorCard}>
                            <Text style={styles.errorText}>{error}</Text>
                        </BlurView>
                    ) : null}
                </View>

                {/* Footer */}
                <View style={styles.footer}>
                    <Text style={styles.footerText}>
                        Technical University of Munich
                    </Text>
                </View>
            </SafeAreaView>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    safeArea: {
        flex: 1,
    },
    header: {
        paddingTop: spacing.lg,
        paddingHorizontal: spacing.lg,
    },
    headerBlur: {
        borderRadius: borderRadius.xl,
        overflow: 'hidden',
    },
    headerContent: {
        padding: spacing.xl,
        alignItems: 'center',
    },
    logoContainer: {
        marginBottom: spacing.md,
    },
    logo: {
        width: 80,
        height: 80,
        borderRadius: 20,
        backgroundColor: 'rgba(255,255,255,0.3)',
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.4)',
    },
    logoText: {
        ...typography.title1,
        color: TUM_COLORS.white,
        fontWeight: '800',
    },
    title: {
        ...typography.largeTitle,
        color: TUM_COLORS.white,
        marginBottom: spacing.xs,
        textAlign: 'center',
    },
    subtitle: {
        ...typography.callout,
        color: 'rgba(255, 255, 255, 0.9)',
        textAlign: 'center',
    },
    content: {
        flex: 1,
        padding: spacing.lg,
        paddingTop: spacing.xl,
        justifyContent: 'flex-start',
    },
    cardWrapper: {
        marginBottom: spacing.md,
    },
    glassCard: {
        borderRadius: borderRadius.xl,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.2)',
    },
    cardContent: {
        padding: spacing.xl,
        alignItems: 'center',
    },
    cardIcon: {
        width: 60,
        height: 60,
        borderRadius: 30,
        backgroundColor: 'rgba(255, 255, 255, 0.2)',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: spacing.md,
    },
    iconText: {
        fontSize: 30,
    },
    cardTitle: {
        ...typography.title2,
        color: TUM_COLORS.white,
        marginBottom: spacing.xs,
        textAlign: 'center',
    },
    cardDescription: {
        ...typography.subheadline,
        color: 'rgba(255, 255, 255, 0.8)',
        textAlign: 'center',
    },
    loader: {
        marginTop: spacing.md,
    },
    inputLabel: {
        ...typography.headline,
        color: TUM_COLORS.white,
        marginBottom: spacing.sm,
        alignSelf: 'flex-start',
    },
    input: {
        ...typography.body,
        width: '100%',
        backgroundColor: 'rgba(255, 255, 255, 0.2)',
        borderRadius: borderRadius.md,
        padding: spacing.md,
        marginBottom: spacing.md,
        color: TUM_COLORS.white,
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.3)',
    },
    buttonRow: {
        flexDirection: 'row',
        width: '100%',
        marginTop: spacing.sm,
    },
    button: {
        flex: 1,
        backgroundColor: 'rgba(255, 255, 255, 0.3)',
        paddingVertical: spacing.md,
        borderRadius: borderRadius.md,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.4)',
        marginLeft: spacing.xs,
    },
    buttonSecondary: {
        backgroundColor: 'transparent',
        marginLeft: 0,
        marginRight: spacing.xs,
    },
    buttonText: {
        ...typography.headline,
        color: TUM_COLORS.white,
    },
    buttonTextSecondary: {
        ...typography.headline,
        color: TUM_COLORS.white,
    },
    errorCard: {
        borderRadius: borderRadius.lg,
        padding: spacing.md,
        borderWidth: 1,
        borderColor: 'rgba(255, 59, 48, 0.3)',
    },
    errorText: {
        ...typography.subheadline,
        color: '#FF3B30',
        textAlign: 'center',
    },
    footer: {
        padding: spacing.lg,
        alignItems: 'center',
    },
    footerText: {
        ...typography.footnote,
        color: 'rgba(255, 255, 255, 0.7)',
        textAlign: 'center',
    },
});

export default WelcomeScreen;
