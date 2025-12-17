import { useEffect, useState, useRef, useCallback } from 'react';
import type { Status } from '../types';

export function useStatusWebSocket() {
    const [status, setStatus] = useState<Status | null>(null);
    const [isConnected, setIsConnected] = useState(false);
    const wsRef = useRef<WebSocket | null>(null);
    const reconnectTimeoutRef = useRef<number | null>(null);
    const mountedRef = useRef(true);

    const connect = useCallback(() => {
        if (!mountedRef.current) return;

        // Use relative path - nginx will proxy this
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${protocol}//${window.location.host}/ws/status`;

        try {
            const ws = new WebSocket(wsUrl);
            wsRef.current = ws;

            ws.onopen = () => {
                console.log('[WS] Connected to status WebSocket');
                setIsConnected(true);
            };

            ws.onmessage = (event) => {
                try {
                    const data = JSON.parse(event.data);
                    setStatus(data);
                } catch (e) {
                    console.error('[WS] Failed to parse message:', e);
                }
            };

            ws.onclose = () => {
                console.log('[WS] Connection closed');
                setIsConnected(false);
                if (mountedRef.current) {
                    // Reconnect after 3 seconds
                    reconnectTimeoutRef.current = window.setTimeout(connect, 3000);
                }
            };

            ws.onerror = (error) => {
                console.error('[WS] WebSocket error:', error);
                ws.close();
            };
        } catch (e) {
            console.error('[WS] Failed to create WebSocket:', e);
            if (mountedRef.current) {
                reconnectTimeoutRef.current = window.setTimeout(connect, 3000);
            }
        }
    }, []);

    // Polling fallback function
    const fetchStatusHTTP = useCallback(async () => {
        try {
            const [statusRes, statsRes] = await Promise.all([
                fetch('/api/status'),
                fetch('/api/gtfs-stats')
            ]);

            if (statusRes.ok && statsRes.ok) {
                const statusData = await statusRes.json();
                const statsData = await statsRes.json();
                setStatus({
                    ...statusData,
                    gtfsStats: statsData
                });
            }
        } catch (e) {
            console.error('[HTTP] Failed to fetch status:', e);
        }
    }, []);

    useEffect(() => {
        mountedRef.current = true;

        // Initial fetch via HTTP (in case WS fails or is slow)
        fetchStatusHTTP();

        // Connect WebSocket
        connect();

        // Fallback polling every 5 seconds if WS is not connected
        const pollInterval = setInterval(() => {
            if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
                fetchStatusHTTP();
            }
        }, 5000);

        return () => {
            mountedRef.current = false;
            if (wsRef.current) {
                wsRef.current.close();
            }
            if (reconnectTimeoutRef.current) {
                clearTimeout(reconnectTimeoutRef.current);
            }
            clearInterval(pollInterval);
        };
    }, [connect, fetchStatusHTTP]);

    return { status, isConnected };
}


