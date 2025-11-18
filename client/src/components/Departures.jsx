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

export default function Departures({ departures, selectedStation, loading = false, progress = 0 }) {

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: '48px 24px' }}>
        <div style={{ marginBottom: '24px' }}>
          <div style={{ 
            width: '64px', 
            height: '64px', 
            border: '4px solid #e5e7eb',
            borderTop: '4px solid #0065BD',
            borderRadius: '50%',
            animation: 'spin 1s linear infinite',
            margin: '0 auto'
          }}></div>
          <style>{`
            @keyframes spin {
              0% { transform: rotate(0deg); }
              100% { transform: rotate(360deg); }
            }
          `}</style>
        </div>
        <div style={{ fontSize: '16px', fontWeight: 500, color: '#374151', marginBottom: '8px' }}>
          Loading departures...
        </div>
        <div style={{ fontSize: '14px', color: '#6b7280', marginBottom: '16px' }}>
          {selectedStation ? `for ${selectedStation.name}` : 'Please wait'}
        </div>
        <div style={{ 
          width: '100%', 
          height: '8px', 
          background: '#e5e7eb', 
          borderRadius: '4px',
          overflow: 'hidden',
          marginBottom: '8px'
        }}>
          <div style={{
            width: `${progress}%`,
            height: '100%',
            background: '#0065BD',
            transition: 'width 0.3s ease',
            borderRadius: '4px'
          }}></div>
        </div>
        <div style={{ fontSize: '12px', color: '#9ca3af' }}>
          {progress}% complete
        </div>
      </div>
    )
  }

  return (
    <>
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
    </>
  )
}

