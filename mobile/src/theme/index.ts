// TUM Brand Colors
export const TUM_COLORS = {
    primary: '#0065BD',      // TUM Blue
    secondary: '#64A0C8',    // Light TUM Blue
    accent: '#E37222',       // TUM Orange
    white: '#FFFFFF',
    black: '#000000',
    gray: {
        50: '#F9FAFB',
        100: '#F3F4F6',
        200: '#E5E7EB',
        300: '#D1D5DB',
        400: '#9CA3AF',
        500: '#6B7280',
        600: '#4B5563',
        700: '#374151',
        800: '#1F2937',
        900: '#111827',
    },
};

export const colors = {
    primary: TUM_COLORS.primary,
    success: '#34C759',
    warning: '#FF9500',
    danger: '#FF3B30',

    // ICE train badge colors
    ice: '#FF0000',
    ic: '#FF6B6B',
    ec: '#4ECDC4',

    light: {
        background: TUM_COLORS.white,
        surface: TUM_COLORS.white,
        text: TUM_COLORS.black,
        textSecondary: TUM_COLORS.gray[600],
        border: TUM_COLORS.gray[200],
        glass: 'rgba(255, 255, 255, 0.85)',
    },

    dark: {
        background: TUM_COLORS.gray[900],
        surface: TUM_COLORS.gray[800],
        text: TUM_COLORS.white,
        textSecondary: TUM_COLORS.gray[400],
        border: TUM_COLORS.gray[700],
        glass: 'rgba(31, 41, 55, 0.85)',
    },
};

export const spacing = {
    xs: 4,
    sm: 8,
    md: 16,
    lg: 24,
    xl: 32,
    xxl: 48,
};

export const borderRadius = {
    sm: 8,
    md: 12,
    lg: 16,
    xl: 24,
    full: 9999,
};

export const shadows = {
    sm: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 2,
        elevation: 2,
    },
    md: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.1,
        shadowRadius: 6,
        elevation: 4,
    },
    lg: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.15,
        shadowRadius: 12,
        elevation: 8,
    },
};

export const typography = {
    largeTitle: {
        fontSize: 34,
        fontWeight: '700' as const,
        letterSpacing: 0.41,
    },
    title1: {
        fontSize: 28,
        fontWeight: '700' as const,
        letterSpacing: 0.36,
    },
    title2: {
        fontSize: 22,
        fontWeight: '700' as const,
        letterSpacing: 0.35,
    },
    headline: {
        fontSize: 17,
        fontWeight: '600' as const,
        letterSpacing: -0.41,
    },
    body: {
        fontSize: 17,
        fontWeight: '400' as const,
        letterSpacing: -0.41,
    },
    callout: {
        fontSize: 16,
        fontWeight: '400' as const,
        letterSpacing: -0.32,
    },
    subheadline: {
        fontSize: 15,
        fontWeight: '400' as const,
        letterSpacing: -0.24,
    },
    footnote: {
        fontSize: 13,
        fontWeight: '400' as const,
        letterSpacing: -0.08,
    },
    caption1: {
        fontSize: 12,
        fontWeight: '400' as const,
        letterSpacing: 0,
    },
    caption2: {
        fontSize: 11,
        fontWeight: '400' as const,
        letterSpacing: 0.07,
    },
};
