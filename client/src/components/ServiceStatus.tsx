import { useQuery } from '@tanstack/react-query'
import { fetchGtfsStats } from '../utils/api'
import type { Status } from '../types'

interface Props {
    darkMode: boolean
    status: Status
}

export default function ServiceStatus({ darkMode, status }: Props) {
    const { data: gtfsStats } = useQuery({
        queryKey: ['gtfsStats'],
        queryFn: fetchGtfsStats,
        refetchInterval: 5000,
        enabled: status?.oxigraph?.ready === true,
    })

    if (!status) return <div className="status-loading">Loading status...</div>

    const { springBootServer, oxigraph, stationIndex, allServicesReady } = status

    const StatusBadge = ({ ready, children }: { ready: boolean; children: React.ReactNode }) => (
        <span className={`status-badge ${ready ? 'status-ready' : 'status-error'}`}>
            {ready ? '✓' : '✗'} {children}
        </span>
    )

    const StatItem = ({ label, value, icon }: { label: string; value: string; icon: string }) => (
        <div className="stat-item">
            <div className="stat-icon">{icon}</div>
            <div className="stat-content">
                <div className="stat-label">{label}</div>
                <div className="stat-value">{value}</div>
            </div>
        </div>
    )

    return (
        <div data-dark={darkMode}>
            <div className="status-header">
                <div className={`status-indicator ${allServicesReady ? 'ready' : 'error'}`}>
                    <span className="status-dot"></span>
                    {allServicesReady ? 'All Ready' : (
                        springBootServer?.ready === false ? 'Server Down' :
                            oxigraph?.ready === false ? 'Database Down' :
                                stationIndex?.ready === false ? 'No Data Loaded' :
                                    'Services Unavailable'
                    )}
                </div>
            </div>

            {!allServicesReady && (
                <div style={{
                    padding: '12px',
                    background: darkMode ? 'rgba(239, 68, 68, 0.1)' : '#fee2e2',
                    border: `1px solid ${darkMode ? 'rgba(239, 68, 68, 0.3)' : '#fecaca'}`,
                    borderRadius: '6px',
                    marginBottom: '16px',
                    fontSize: '13px',
                    color: darkMode ? '#f87171' : '#991b1b'
                }}>
                    <strong>⚠ Filters are disabled</strong> until all services are ready. Check the status below.
                </div>
            )}

            <div className="status-section">
                <div className="status-section-title">Core Services</div>
                <div className="status-grid">
                    <div className="status-item">
                        <div className="status-item-header">
                            <span className="status-item-name">Spring Boot Server</span>
                            <StatusBadge ready={springBootServer?.ready ?? false}>
                                {springBootServer?.ready ? 'Running' : 'Down'}
                            </StatusBadge>
                        </div>
                        {springBootServer?.port && <div className="status-item-detail">Port: {springBootServer.port}</div>}
                    </div>

                    <div className="status-item">
                        <div className="status-item-header">
                            <span className="status-item-name">Oxigraph (SPARQL)</span>
                            <StatusBadge ready={oxigraph?.ready ?? false}>
                                {oxigraph?.ready ? 'Running' : 'Down'}
                            </StatusBadge>
                        </div>
                        {oxigraph?.port && <div className="status-item-detail">Port: {oxigraph.port}</div>}
                        {oxigraph?.error && <div className="status-item-error">{oxigraph.error}</div>}
                    </div>

                    <div className="status-item">
                        <div className="status-item-header">
                            <span className="status-item-name">Station Index</span>
                            <StatusBadge ready={stationIndex?.ready ?? false}>
                                {stationIndex?.ready ? 'Loaded' : 'Not Loaded'}
                            </StatusBadge>
                        </div>
                        {stationIndex?.stationCount !== undefined && (
                            <div className="status-item-detail">{stationIndex.stationCount.toLocaleString()} stations indexed</div>
                        )}
                    </div>
                </div>
            </div>

            {gtfsStats && (
                <div className="status-section">
                    <div className="status-section-title">GTFS Data Statistics</div>
                    <div className="stats-grid">
                        <StatItem label="Stops" value={gtfsStats.stops?.toLocaleString() || '0'} icon="📍" />
                        <StatItem label="Routes" value={gtfsStats.routes?.toLocaleString() || '0'} icon="🛤️" />
                        <StatItem label="Trips" value={gtfsStats.trips?.toLocaleString() || '0'} icon="🚂" />
                        <StatItem label="Departures" value={gtfsStats.departures?.toLocaleString() || '0'} icon="🚉" />
                    </div>
                    {gtfsStats.stops > 0 && (
                        <div className="gtfs-status-success">
                            ✓ GTFS data loaded: {gtfsStats.stops.toLocaleString()} stops, {gtfsStats.routes.toLocaleString()} routes
                        </div>
                    )}
                    {gtfsStats.stops === 0 && oxigraph?.ready && (
                        <div className="gtfs-status-warning">
                            ⚠ No GTFS data found. Auto-loading in background... (Refresh in ~1 min)
                        </div>
                    )}
                </div>
            )}

            {!gtfsStats && oxigraph?.ready && (
                <div className="status-section">
                    <div className="status-section-title">GTFS Data</div>
                    <div className="gtfs-status-loading">Loading statistics...</div>
                </div>
            )}
        </div>
    )
}
