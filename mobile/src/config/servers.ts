export interface ServerConfig {
    name: string;
    url: string;
    description: string;
    icon: string;
    isDefault?: boolean;
}

export const DEFAULT_SERVERS: Record<string, ServerConfig> = {
    hosted: {
        name: 'Official Server',
        url: 'https://trains.onthewifi.com',
        description: 'Recommended for most users. Always up-to-date.',
        icon: '☁️',
        isDefault: true,
    },
    selfhosted: {
        name: 'Self-Hosted',
        url: '',
        description: 'Connect to your own server instance.',
        icon: '🏠',
    },
};

/**
 * Validate server URL format
 */
export function validateServerURL(url: string): boolean {
    if (!url || url.trim() === '') {
        return false;
    }

    try {
        const parsed = new URL(url);

        // Allow http in development, require https in production
        if (!__DEV__ && parsed.protocol !== 'https:') {
            return false;
        }

        return true;
    } catch (error) {
        return false;
    }
}

/**
 * Format server URL by removing trailing slash
 */
export function formatServerURL(url: string): string {
    return url.replace(/\/+$/, '');
}
