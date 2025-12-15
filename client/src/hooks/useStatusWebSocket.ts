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
        const wsUrl = `ws://${window.location.host}/ws/status`;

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

    useEffect(() => {
        mountedRef.current = true;

        // Connect WebSocket for live updates (no initial HTTP fetch needed)
        connect();

        return () => {
            mountedRef.current = false;
            if (wsRef.current) {
                wsRef.current.close();
            }
            if (reconnectTimeoutRef.current) {
                clearTimeout(reconnectTimeoutRef.current);
            }
        };
    }, [connect]);

    return { status, isConnected };
}


