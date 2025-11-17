const getEmoji = (type, line) => {
  const t = (type || '').toLowerCase()
  const l = (line || '').toLowerCase()
  if (t.includes('high-speed') || l.includes('ice')) return '🚄'
  if (t.includes('regional') || l.startsWith('re') || l.startsWith('rb')) return '🚆'
  if (t.includes('subway') || l.startsWith('s')) return '🚇'
  if (t.includes('bus')) return '🚌'
  if (t.includes('tram')) return '🚋'
  return '🚌'
}

const formatTime = (time) => {
  if (!time || time === 'N/A') return 'N/A'
  if (time.includes(':')) {
    const parts = time.split(':')
    return parts.length >= 2 ? `${parts[0]}:${parts[1]}` : time
  }
  return time
}

export default function Departures({ departures, selectedStation }) {

  return (
    <div className="panel" style={{ right: '16px', top: '50%', transform: 'translateY(-50%)', width: '384px' }}>
      <h2>Departures</h2>
      <div style={{ maxHeight: 'calc(85vh - 100px)', overflowY: 'auto' }}>
        {departures.length === 0 ? (
          <div style={{ textAlign: 'center', color: '#9ca3af', padding: '32px' }}>
            {selectedStation ? (
              <>
                <div style={{ marginBottom: '8px', fontWeight: 500 }}>No departures found</div>
                <div style={{ fontSize: '13px' }}>for {selectedStation.name}</div>
                <div style={{ fontSize: '12px', marginTop: '12px', color: '#6b7280' }}>
                  The station may not have scheduled departures, or data may still be loading.
                </div>
              </>
            ) : (
              'Select a station to see departures'
            )}
          </div>
        ) : (
          departures.map((dep, index) => (
            <div key={index} className="departure-item">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontSize: '20px' }}>{getEmoji(dep.type, dep.line)}</span>
                  <span style={{ fontSize: '18px', fontWeight: 'bold', color: '#0065BD' }}>
                    {dep.line || 'N/A'}
                  </span>
                </div>
                <span style={{ fontSize: '12px', color: '#6b7280', background: '#f3f4f6', padding: '4px 8px', borderRadius: '4px' }}>
                  {dep.type || 'N/A'}
                </span>
              </div>
              <div style={{ fontSize: '14px', color: '#6b7280', marginBottom: '8px' }}>
                <span style={{ fontWeight: 500 }}>To:</span> {dep.direction || 'N/A'}
              </div>
              {dep.platform && dep.platform !== 'N/A' && (
                <div style={{ fontSize: '12px', color: '#6b7280', marginBottom: '8px' }}>
                  Platform: <span style={{ fontWeight: 600, color: '#0065BD', background: '#e6f2ff', padding: '2px 8px', borderRadius: '4px' }}>{dep.platform}</span>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '8px', borderTop: '1px solid #f0f0f0' }}>
                <span style={{ fontSize: '18px', fontWeight: 600, color: '#1f2937' }}>
                  {formatTime(dep.actualTime || dep.plannedTime)}
                </span>
                {dep.delay && parseInt(dep.delay) > 0 && (
                  <span style={{ fontSize: '14px', color: '#dc2626' }}>
                    +{Math.floor(parseInt(dep.delay) / 60)} min
                  </span>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}

