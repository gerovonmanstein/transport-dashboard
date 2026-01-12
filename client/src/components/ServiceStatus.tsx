import type { Status } from '../types'

interface Props {
    darkMode: boolean
    status: Status
}

// SVG Logo components
const FastAPILogo = () => (
    <svg viewBox="0 0 154 154" width="22" height="22">
        <circle cx="77" cy="77" r="77" fill="#009688" />
        <path d="M81.4 40.7L53.3 113.5h19.1l7.7-20.9h26.3l-11.3-17.4h-9.6l9.6-26.3L81.4 40.7z" fill="white" />
        <path d="M100.8 120.5l-11.3-17.4h-9.6l9.6-26.3 11.3 43.7z" fill="white" fillOpacity="0.6" />
    </svg>
)

const OxigraphLogo = () => (
    <svg viewBox="0 0 100 100" width="22" height="22">
        <circle cx="50" cy="50" r="45" fill="#2d3748" stroke="#4a5568" strokeWidth="3" />
        <circle cx="50" cy="30" r="8" fill="#48bb78" />
        <circle cx="30" cy="60" r="8" fill="#4299e1" />
        <circle cx="70" cy="60" r="8" fill="#ed8936" />
        <line x1="50" y1="38" x2="35" y2="54" stroke="#a0aec0" strokeWidth="2" />
        <line x1="50" y1="38" x2="65" y2="54" stroke="#a0aec0" strokeWidth="2" />
        <line x1="38" y1="60" x2="62" y2="60" stroke="#a0aec0" strokeWidth="2" />
    </svg>
)

const ReactLogo = () => (
    <svg viewBox="0 0 100 100" width="22" height="22">
        <circle cx="50" cy="50" r="8" fill="#61dafb" />
        <ellipse cx="50" cy="50" rx="40" ry="15" fill="none" stroke="#61dafb" strokeWidth="2" />
        <ellipse cx="50" cy="50" rx="40" ry="15" fill="none" stroke="#61dafb" strokeWidth="2" transform="rotate(60 50 50)" />
        <ellipse cx="50" cy="50" rx="40" ry="15" fill="none" stroke="#61dafb" strokeWidth="2" transform="rotate(120 50 50)" />
    </svg>
)

export default function ServiceStatus({ darkMode, status }: Props) {
    // Use gtfsStats from the status object (comes via WebSocket now)
    const gtfsStats = status?.gtfsStats

    const theme = {
        bg: darkMode ? '#1e293b' : '#f8fafc',
        card: darkMode ? '#334155' : '#ffffff',
        cardBorder: darkMode ? '#475569' : '#e2e8f0',
        text: darkMode ? '#f1f5f9' : '#1e293b',
        textMuted: darkMode ? '#94a3b8' : '#64748b',
        success: '#22c55e',
        warning: '#f59e0b',
        error: '#ef4444',
        accent: '#ec0016',
    }

    if (!status) {
        return (
            <div style={{ textAlign: 'center', padding: '40px 20px', color: theme.textMuted }}>
                Connecting to services...
            </div>
        )
    }

    const { apiServer, oxigraph, stationIndex, departureData, allServicesReady } = status

    // Compact service card
    const ServiceCard = ({
        name, logo, ready, detail
    }: {
        name: string; logo: React.ReactNode; ready: boolean; detail?: string
    }) => (
        <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            padding: '12px 14px',
            background: theme.card,
            border: `1px solid ${theme.cardBorder}`,
            borderRadius: '10px',
        }}>
            <div style={{
                width: '36px',
                height: '36px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: darkMode ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.03)',
                borderRadius: '8px',
            }}>
                {logo}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{
                    fontSize: '14px',
                    fontWeight: 600,
                    color: theme.text,
                    marginBottom: '2px'
                }}>
                    {name}
                </div>
                <div style={{ fontSize: '12px', color: theme.textMuted }}>
                    {detail}
                </div>
            </div>
            <div style={{
                width: '8px',
                height: '8px',
                borderRadius: '50%',
                background: ready ? theme.success : theme.error,
                boxShadow: ready ? `0 0 8px ${theme.success}` : `0 0 8px ${theme.error}`,
            }} />
        </div>
    )

    // Stat card - clean without icons
    const StatCard = ({ value, label }: { value: string | number; label: string }) => (
        <div style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            padding: '14px 8px',
            background: theme.card,
            border: `1px solid ${theme.cardBorder}`,
            borderRadius: '10px',
            flex: 1,
            minWidth: '70px',
        }}>
            <div style={{ fontSize: '20px', fontWeight: 700, color: theme.text }}>
                {typeof value === 'number' ? value.toLocaleString() : value}
            </div>
            <div style={{ fontSize: '11px', color: theme.textMuted, textTransform: 'uppercase', letterSpacing: '0.5px', marginTop: '4px' }}>
                {label}
            </div>
        </div>
    )

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* Overall Status */}
            <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '10px',
                padding: '14px',
                background: allServicesReady
                    ? `linear-gradient(135deg, ${theme.success}15, ${theme.success}05)`
                    : `linear-gradient(135deg, ${theme.warning}15, ${theme.warning}05)`,
                border: `1px solid ${allServicesReady ? theme.success : theme.warning}40`,
                borderRadius: '12px',
            }}>
                <div style={{
                    width: '12px',
                    height: '12px',
                    borderRadius: '50%',
                    background: allServicesReady ? theme.success : theme.warning,
                    animation: !allServicesReady ? 'pulse 1.5s infinite' : undefined,
                }} />
                <span style={{
                    fontSize: '15px',
                    fontWeight: 600,
                    color: allServicesReady ? theme.success : theme.warning
                }}>
                    {allServicesReady ? 'All Systems Operational' : 'Services Initializing...'}
                </span>
                <style>{`@keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.5; } }`}</style>
            </div>

            {/* Services */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{
                    fontSize: '11px',
                    fontWeight: 600,
                    color: theme.textMuted,
                    textTransform: 'uppercase',
                    letterSpacing: '1px',
                    marginBottom: '4px'
                }}>
                    Services
                </div>
                <ServiceCard
                    name="FastAPI"
                    logo={<FastAPILogo />}
                    ready={apiServer?.ready ?? false}
                    detail={`Python Backend • Port ${apiServer?.port || 8080}`}
                />
                <ServiceCard
                    name="Oxigraph"
                    logo={<OxigraphLogo />}
                    ready={oxigraph?.ready ?? false}
                    detail={`Knowledge Graph • Port ${oxigraph?.port || 3030}`}
                />
                <ServiceCard
                    name="React + Nginx"
                    logo={<ReactLogo />}
                    ready={true}
                    detail="Frontend • Port 3000"
                />
            </div>

            {/* Data Stats */}
            {gtfsStats ? (
                <div>
                    <div style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        fontSize: '11px',
                        fontWeight: 600,
                        color: theme.textMuted,
                        textTransform: 'uppercase',
                        letterSpacing: '1px',
                        marginBottom: '8px'
                    }}>
                        <span>GTFS Data</span>
                        <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '4px 10px',
                            background: status.lastGtfsSync?.success === false ? 'rgba(239, 68, 68, 0.1)' : 'rgba(34, 197, 94, 0.1)',
                            borderRadius: '12px',
                            border: `1px solid ${status.lastGtfsSync?.success === false ? 'rgba(239, 68, 68, 0.3)' : 'rgba(34, 197, 94, 0.3)'}`,
                            fontSize: '10px',
                            fontWeight: 'normal',
                            textTransform: 'none'
                        }}>
                            {status.preloadProgress && !status.preloadProgress.done ? (
                                <>
                                    <div style={{
                                        width: '12px',
                                        height: '12px',
                                        border: '2px solid rgba(147, 51, 234, 0.3)',
                                        borderTop: '2px solid rgb(147, 51, 234)',
                                        borderRadius: '50%',
                                        animation: 'spin 1s linear infinite'
                                    }} />
                                    <span style={{ color: theme.accent }}>Syncing...</span>
                                </>
                            ) : status.lastGtfsSync?.timestamp ? (
                                <>
                                    <span style={{ color: status.lastGtfsSync.success ? '#22c55e' : '#ef4444', fontSize: '12px' }}>●</span>
                                    <span style={{ color: theme.textMuted }}>
                                        {new Date(status.lastGtfsSync.timestamp).toLocaleString('de-DE', {
                                            month: 'short',
                                            day: 'numeric',
                                            hour: '2-digit',
                                            minute: '2-digit'
                                        })}
                                    </span>
                                </>
                            ) : (
                                <span style={{ color: theme.textMuted }}>Not synced</span>
                            )}
                        </div>
                    </div>
                    <div style={{ display: 'flex', gap: '8px' }}>
                        <StatCard value={gtfsStats.stops} label="Stations" />
                        <StatCard value={gtfsStats.routes} label="Routes" />
                        <StatCard value={gtfsStats.departures > 1000 ? `${Math.round(gtfsStats.departures / 1000)}K` : gtfsStats.departures} label="Departures" />
                    </div>

                    {/* DB API Stats */}
                    {status.dbStats && (
                        <div style={{ marginTop: '12px' }}>
                            <div style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                fontSize: '11px',
                                fontWeight: 600,
                                color: theme.textMuted,
                                textTransform: 'uppercase',
                                letterSpacing: '1px',
                                marginBottom: '8px'
                            }}>
                                <span>Official DB Data</span>
                                <div style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '6px',
                                    padding: '4px 10px',
                                    background: status.lastDbSync?.success === false ? 'rgba(239, 68, 68, 0.1)' : 'rgba(34, 197, 94, 0.1)',
                                    borderRadius: '12px',
                                    border: `1px solid ${status.lastDbSync?.success === false ? 'rgba(239, 68, 68, 0.3)' : 'rgba(34, 197, 94, 0.3)'}`,
                                    fontSize: '10px',
                                    fontWeight: 'normal',
                                    textTransform: 'none'
                                }}>
                                    {status.dbLoadingProgress && !status.dbLoadingProgress.done ? (
                                        <>
                                            <div style={{
                                                width: '12px',
                                                height: '12px',
                                                border: '2px solid rgba(147, 51, 234, 0.3)',
                                                borderTop: '2px solid rgb(147, 51, 234)',
                                                borderRadius: '50%',
                                                animation: 'spin 1s linear infinite'
                                            }} />
                                            <span style={{ color: theme.accent }}>Syncing...</span>
                                        </>
                                    ) : status.lastDbSync?.timestamp ? (
                                        <>
                                            <span style={{ color: status.lastDbSync.success ? '#22c55e' : '#ef4444', fontSize: '12px' }}>●</span>
                                            <span style={{ color: theme.textMuted }}>
                                                {new Date(status.lastDbSync.timestamp).toLocaleString('de-DE', {
                                                    month: 'short',
                                                    day: 'numeric',
                                                    hour: '2-digit',
                                                    minute: '2-digit'
                                                })}
                                            </span>
                                        </>
                                    ) : (
                                        <span style={{ color: theme.textMuted }}>Not synced</span>
                                    )}
                                </div>
                            </div>
                            <div style={{ display: 'flex', gap: '8px' }}>
                                <StatCard value={status.dbStats.departures} label="Live Departures" />
                            </div>

                            {/* Background Loading Progress */}
                            {status.dbLoadingProgress && status.dbLoadingProgress.total > 0 && (
                                <div style={{ marginTop: '8px' }}>
                                    <div style={{
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                        marginBottom: '4px'
                                    }}>
                                        <span style={{ fontSize: '12px', color: theme.textMuted }}>
                                            {status.dbLoadingProgress.done ? 'Cache Update Complete' : 'Caching Stations...'}
                                        </span>
                                        <span style={{ fontSize: '12px', fontWeight: 600, color: status.dbLoadingProgress.done ? theme.success : theme.accent }}>
                                            {status.dbLoadingProgress.done ? '100%' : `${Math.round((status.dbLoadingProgress.current / status.dbLoadingProgress.total) * 100)}%`}
                                        </span>
                                    </div>
                                    <div style={{
                                        height: '4px',
                                        background: darkMode ? '#334155' : '#e2e8f0',
                                        borderRadius: '2px',
                                        overflow: 'hidden'
                                    }}>
                                        <div style={{
                                            height: '100%',
                                            background: status.dbLoadingProgress.done ? theme.success : theme.accent,
                                            width: `${(status.dbLoadingProgress.current / status.dbLoadingProgress.total) * 100}%`,
                                            transition: 'width 0.3s ease'
                                        }} />
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                    {/* Real-time Data Stats */}
                    {status.realtimeData && status.realtimeData.active && (
                        <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
                            <div style={{
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                padding: '14px 8px',
                                background: theme.card,
                                border: `1px solid ${theme.cardBorder}`,
                                borderRadius: '10px',
                                flex: 1,
                                minWidth: '70px',
                            }}>
                                <div style={{ fontSize: '20px', fontWeight: 700, color: theme.accent }}>
                                    {status.realtimeData.entries.toLocaleString()}
                                </div>
                                <div style={{ fontSize: '11px', color: theme.textMuted, textTransform: 'uppercase', letterSpacing: '0.5px', marginTop: '4px' }}>
                                    Active Delays
                                </div>
                            </div>
                        </div>
                    )}



                    {/* Route Preload Progress */}
                    {status.preloadProgress && status.preloadProgress.total > 0 && (
                        <div style={{ marginTop: '12px' }}>
                            <div style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                marginBottom: '6px'
                            }}>
                                <span style={{ fontSize: '12px', color: theme.textMuted }}>
                                    Route Pre-caching
                                </span>
                                <span style={{ fontSize: '12px', fontWeight: 600, color: status.preloadProgress.done ? theme.success : '#3b82f6' }}>
                                    {status.preloadProgress.done ? '✓ Complete' : `${Math.round((status.preloadProgress.current / status.preloadProgress.total) * 100)}%`}
                                </span>
                            </div>
                            <div style={{
                                height: '4px',
                                background: darkMode ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)',
                                borderRadius: '2px',
                                overflow: 'hidden'
                            }}>
                                <div style={{
                                    height: '100%',
                                    width: `${Math.round((status.preloadProgress.current / status.preloadProgress.total) * 100)}%`,
                                    background: status.preloadProgress.done ? theme.success : '#3b82f6',
                                    transition: 'width 0.3s ease'
                                }} />
                            </div>
                        </div>
                    )}
                </div>
            ) : stationIndex?.ready ? (
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    padding: '20px',
                    color: theme.textMuted,
                    fontSize: '13px',
                }}>
                    <div style={{
                        width: '16px',
                        height: '16px',
                        border: `2px solid ${theme.textMuted}`,
                        borderTopColor: theme.accent,
                        borderRadius: '50%',
                        animation: 'spin 0.8s linear infinite'
                    }} />
                    Loading statistics...
                    <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
                </div>
            ) : oxigraph?.ready ? (
                <div style={{
                    padding: '16px',
                    background: `${theme.warning}15`,
                    border: `1px solid ${theme.warning}40`,
                    borderRadius: '10px',
                    fontSize: '13px',
                    color: theme.warning,
                    textAlign: 'center'
                }}>
                    Loading ICE/IC train data... (~30 seconds on first start)
                </div>
            ) : null}

            {/* Footer */}
            <div style={{
                fontSize: '11px',
                color: theme.textMuted,
                textAlign: 'center',
                padding: '8px',
                borderTop: `1px solid ${theme.cardBorder}`,
            }}>
                Transport Knowledge Graph • ICE/IC/EC (v3.1)
            </div>
        </div>
    )
}
