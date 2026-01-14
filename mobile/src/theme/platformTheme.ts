import { Platform } from 'react-native';

// iOS Colors
export const IOS_COLORS = {
    blue: '#007AFF',
    gray: '#8E8E93',
    gray2: '#AEAEB2',
    gray3: '#C7C7CC',
    gray4: '#D1D1D6',
    gray5: '#E5E5EA',
    gray6: '#F2F2F7',
    lightBackground: '#FFFFFF',
    darkBackground: '#000000',
    darkElevated: '#1C1C1E',
    darkElevated2: '#2C2C2E',
};

// Material Design 3 Colors
export const MATERIAL_COLORS = {
    primary: '#0065BD', // TUM Blue
    primaryContainer: '#D1E4FF',
    onPrimary: '#FFFFFF',
    onPrimaryContainer: '#001D36',
    secondary: '#535E70',
    secondaryContainer: '#D7E3F8',
    surface: '#FDFCFF',
    surfaceVariant: '#DFE2EB',
    onSurface: '#1A1C1E',
    onSurfaceVariant: '#43474E',
    outline: '#73777F',
    // Dark theme
    darkSurface: '#1A1C1E',
    darkSurfaceVariant: '#43474E',
    darkOnSurface: '#E2E2E5',
    darkOnSurfaceVariant: '#C3C6CF',
};

// Platform-specific theme
export const getPlatformTheme = (isDark: boolean) => {
    if (Platform.OS === 'ios') {
        return {
            primary: IOS_COLORS.blue,
            background: isDark ? IOS_COLORS.darkBackground : IOS_COLORS.lightBackground,
            elevated: isDark ? IOS_COLORS.darkElevated : IOS_COLORS.lightBackground,
            text: isDark ? '#FFFFFF' : '#000000',
            textSecondary: isDark ? IOS_COLORS.gray2 : IOS_COLORS.gray,
            border: isDark ? '#48484A' : IOS_COLORS.gray5,
            separator: isDark ? 'rgba(84, 84, 88, 0.65)' : 'rgba(60, 60, 67, 0.18)',
        };
    } else {
        // Android Material Design
        return {
            primary: MATERIAL_COLORS.primary,
            background: isDark ? MATERIAL_COLORS.darkSurface : MATERIAL_COLORS.surface,
            elevated: isDark ? MATERIAL_COLORS.darkSurfaceVariant : MATERIAL_COLORS.surfaceVariant,
            text: isDark ? MATERIAL_COLORS.darkOnSurface : MATERIAL_COLORS.onSurface,
            textSecondary: isDark ? MATERIAL_COLORS.darkOnSurfaceVariant : MATERIAL_COLORS.onSurfaceVariant,
            border: MATERIAL_COLORS.outline,
            separator: isDark ? 'rgba(227, 227, 229, 0.12)' : 'rgba(0, 0, 0, 0.12)',
        };
    }
};

// Platform-specific spacing
export const spacing = {
    xs: 4,
    sm: 8,
    md: 16,
    lg: 24,
    xl: 32,
};

// Platform-specific border radius
export const borderRadius = {
    sm: Platform.OS === 'ios' ? 8 : 4,
    md: Platform.OS === 'ios' ? 12 : 8,
    lg: Platform.OS === 'ios' ? 16 : 12,
    xl: Platform.OS === 'ios' ? 24 : 16,
};

// Platform-specific elevation (Android)
export const elevation = {
    none: 0,
    low: 1,
    medium: 3,
    high: 8,
};

export default {
    getPlatformTheme,
    spacing,
    borderRadius,
    elevation,
    IOS_COLORS,
    MATERIAL_COLORS,
};
