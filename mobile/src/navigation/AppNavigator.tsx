import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

const Stack = createNativeStackNavigator();

interface AppNavigatorProps {
    children: React.ReactNode;
}

export const AppNavigator: React.FC<AppNavigatorProps> = ({ children }) => {
    return (
        <NavigationContainer>
            <Stack.Navigator screenOptions={{ headerShown: false }}>
                <Stack.Screen name="Main" component={() => <>{children}</>} />
            </Stack.Navigator>
        </NavigationContainer>
    );
};

export default AppNavigator;
