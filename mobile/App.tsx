import React, { useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, View, StyleSheet } from 'react-native';

import WelcomeScreen from './src/screens/WelcomeScreen';
import MainScreen from './src/screens/MainScreen';
import AppNavigator from './src/navigation/AppNavigator';
import api from './src/services/api';
import { TUM_COLORS, colors } from './src/theme';

const queryClient = new QueryClient({
    defaultOptions: {
        queries: {
            retry: 2,
            staleTime: 5 * 60 * 1000, // 5 minutes
            gcTime: 10 * 60 * 1000, // 10 minutes
        },
    },
});

export default function App() {
    const [isConfigured, setIsConfigured] = useState<boolean | null>(null);
    const [isInitializing, setIsInitializing] = useState(true);

    useEffect(() => {
        checkConfiguration();
    }, []);

    const checkConfiguration = async () => {
        try {
            console.log('Initializing app...');

            // Initialize API
            await api.init();

            // Check if server is configured
            const savedConfig = await AsyncStorage.getItem('serverConfig');
            const configured = !!savedConfig;

            console.log('Configuration status:', configured ? 'Configured' : 'Not configured');
            setIsConfigured(configured);
        } catch (error) {
            console.error('Failed to check configuration:', error);
            setIsConfigured(false);
        } finally {
            setIsInitializing(false);
        }
    };

    const handleConfigurationComplete = () => {
        console.log('Configuration completed');
        setIsConfigured(true);
    };

    const handleDisconnect = () => {
        console.log('Disconnecting server');
        setIsConfigured(false);
    };

    // Show loading while checking configuration
    if (isInitializing) {
        return (
            <SafeAreaProvider>
                <View style={styles.loadingContainer}>
                    <ActivityIndicator size="large" color={TUM_COLORS.primary} />
                </View>
            </SafeAreaProvider>
        );
    }

    return (
        <SafeAreaProvider>
            <QueryClientProvider client={queryClient}>
                <StatusBar style="auto" />

                {isConfigured ? (
                    <AppNavigator>
                        <MainScreen onDisconnect={handleDisconnect} />
                    </AppNavigator>
                ) : (
                    <WelcomeScreen onComplete={handleConfigurationComplete} />
                )}
            </QueryClientProvider>
        </SafeAreaProvider>
    );
}

const styles = StyleSheet.create({
    loadingContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: colors.light.background,
    },
});
