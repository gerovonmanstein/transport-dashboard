import { useState, useEffect } from 'react'
import { API_BASE_URL } from '../utils/api'

export default function ServiceStatus({ darkMode, status }) {
  const [gtfsStats, setGtfsStats] = useState(null)

  useEffect(() => {
    if (!status) return
    
    const fetchGtfsStatsDirect = async () => {
      try {
        const query = encodeURIComponent(`
          PREFIX transport: <http://transport.example.org/ontology#>
          SELECT (COUNT(DISTINCT ?stop) AS ?stops) 
                 (COUNT(DISTINCT ?route) AS ?routes) 
                 (COUNT(DISTINCT ?trip) AS ?trips)
                 (COUNT(DISTINCT ?departure) AS ?departures)
          WHERE {
            { ?stop a transport:TransportStop . }
            UNION
            { ?route a transport:TransportRoute . }
            UNION
            { ?trip a transport:TransportTrip . }
            UNION
            { ?departure a transport:TransportDeparture . }
          }
        `)
        const res = await fetch(`http://localhost:3030/transport/sparql?query=${query}`, {
          headers: { Accept: 'application/sparql-results+json' }
        })
        if (res.ok) {
          const data = await res.json()
          const bindings = data.results?.bindings?.[0]
          if (bindings) {
            setGtfsStats({
              stops: parseInt(bindings.stops?.value || 0),
              routes: parseInt(bindings.routes?.value || 0),
              trips: parseInt(bindings.trips?.value || 0),
              departures: parseInt(bindings.departures?.value || 0)
            })
          }
        }
      } catch (e) {
        console.warn('Could not fetch GTFS stats:', e)
      }
    }

    const fetchGtfsStats = async () => {
      if (!status.fuseki?.ready) return
      try {
        const statsRes = await fetch(`${API_BASE_URL}/gtfs-stats`)
        if (statsRes.ok) {
          const stats = await statsRes.json()
          if (stats.stops !== undefined) {
            setGtfsStats(stats)
            return
          }
        }
        fetchGtfsStatsDirect()
      } catch (e) {
        fetchGtfsStatsDirect()
      }
    }

    fetchGtfsStats()
    const interval = setInterval(fetchGtfsStats, 5000)
    return () => clearInterval(interval)
  }, [status])

  if (!status) {
    return (
      <div className="panel" style={{ right: '16px', top: '50%', transform: 'translateY(-50%)', width: '384px' }}>
        <h2>System Status</h2>
        <div className="status-loading">Loading status...</div>
      </div>
    )
  }

  const { springBootServer, fuseki, stationIndex, allServicesReady } = status

  const StatusBadge = ({ ready, children }) => (
    <span className={`status-badge ${ready ? 'status-ready' : 'status-error'}`}>
      {ready ? '✓' : '✗'} {children}
    </span>
  )

  const StatItem = ({ label, value, icon }) => (
    <div className="stat-item">
      <div className="stat-icon">{icon}</div>
      <div className="stat-content">
        <div className="stat-label">{label}</div>
        <div className="stat-value">{value}</div>
      </div>
    </div>
  )

  return (
    <div className="panel" style={{ right: '16px', top: '50%', transform: 'translateY(-50%)', width: '384px' }} data-dark={darkMode}>
      <div className="status-header">
        <h2>System Status</h2>
        <div className={`status-indicator ${allServicesReady ? 'ready' : 'starting'}`}>
          <span className="status-dot"></span>
          {allServicesReady ? 'All Ready' : 'Starting...'}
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
              <StatusBadge ready={springBootServer?.ready}>
                {springBootServer?.ready ? 'Running' : 'Down'}
              </StatusBadge>
            </div>
            {springBootServer?.port && (
              <div className="status-item-detail">Port: {springBootServer.port}</div>
            )}
          </div>

          <div className="status-item">
            <div className="status-item-header">
              <span className="status-item-name">Fuseki (SPARQL)</span>
              <StatusBadge ready={fuseki?.ready}>
                {fuseki?.ready ? 'Running' : 'Down'}
              </StatusBadge>
            </div>
            {fuseki?.port && (
              <div className="status-item-detail">Port: {fuseki.port}</div>
            )}
            {fuseki?.error && (
              <div className="status-item-error">{fuseki.error}</div>
            )}
          </div>

          <div className="status-item">
            <div className="status-item-header">
              <span className="status-item-name">Station Index</span>
              <StatusBadge ready={stationIndex?.ready}>
                {stationIndex?.ready ? 'Loaded' : 'Not Loaded'}
              </StatusBadge>
            </div>
            {stationIndex?.stationCount !== undefined && (
              <div className="status-item-detail">
                {stationIndex.stationCount.toLocaleString()} stations indexed
              </div>
            )}
          </div>
        </div>
      </div>

      {gtfsStats && (
        <div className="status-section">
          <div className="status-section-title">GTFS Data Statistics</div>
          <div className="stats-grid">
            <StatItem 
              label="Stops" 
              value={gtfsStats.stops?.toLocaleString() || '0'} 
              icon="📍"
            />
            <StatItem 
              label="Routes" 
              value={gtfsStats.routes?.toLocaleString() || '0'} 
              icon="🛤️"
            />
            <StatItem 
              label="Trips" 
              value={gtfsStats.trips?.toLocaleString() || '0'} 
              icon="🚂"
            />
            <StatItem 
              label="Departures" 
              value={gtfsStats.departures?.toLocaleString() || '0'} 
              icon="🚉"
            />
          </div>
          {gtfsStats.stops > 0 && (
            <div className="gtfs-status-success">
              ✓ GTFS data loaded: {gtfsStats.stops.toLocaleString()} stops, {gtfsStats.routes.toLocaleString()} routes, {gtfsStats.trips.toLocaleString()} trips, {gtfsStats.departures?.toLocaleString() || '0'} departures
            </div>
          )}
          {gtfsStats.stops === 0 && fuseki?.ready && (
            <div className="gtfs-status-warning">
              ⚠ No GTFS data found. Load data via API.
            </div>
          )}
        </div>
      )}

      {!gtfsStats && fuseki?.ready && (
        <div className="status-section">
          <div className="status-section-title">GTFS Data</div>
          <div className="gtfs-status-loading">Loading statistics...</div>
        </div>
      )}
    </div>
  )
}

