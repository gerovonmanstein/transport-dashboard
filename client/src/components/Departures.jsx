import React from 'react'

const getEmoji = (type, line) => {
  const t = (type || '').toLowerCase()
  const l = (line || '').toLowerCase()
  if (t.includes('high-speed') || l.includes('ice')) return '🚄'
  if (t.includes('regional') || l.startsWith('re') || l.startsWith('rb')) return '🚆'
  if (t.includes('subway') || l.startsWith('s') || l.startsWith('u')) return '🚇'
  if (t.includes('bus')) return '🚌'
  if (t.includes('tram')) return '🚋'
  return '🚌'
}

const getTransportCategory = (type, line) => {
  const t = (type || '').toLowerCase()
  const l = (line || '').toLowerCase()
  
  // Long distance trains (ICE, IC, EC, TGV) - check first before regional
  if (t.includes('high-speed') || l.includes('ice') || l.includes('ic') || l.includes('ec') || l.includes('tgv')) {
    return 'long-distance'
  }
  
  // Regional trains (RE, RB, Regional) - check before urban
  if (t.includes('regional') || /^re\d/i.test(l) || /^rb\d/i.test(l) || l.startsWith('re ') || l.startsWith('rb ')) {
    return 'regional'
  }
  
  // Subways (U-Bahn, S-Bahn, subway)
  if (t.includes('subway') || /^[su]\d/i.test(l) || l.startsWith('s ') || l.startsWith('u ')) {
    return 'subway-bus'
  }
  
  // Buses
  if (t.includes('bus')) {
    return 'subway-bus'
  }
  
  // Urban trains (S-Bahn, U-Bahn, other urban rail) - but not if already classified
  if (t.includes('urban') || (t.includes('rail') && !t.includes('regional'))) {
    return 'urban'
  }
  
  // Default to subway-bus for unknown types
  return 'subway-bus'
}

const getTransportColors = (category) => {
  switch (category) {
    case 'subway-bus':
      return {
        border: '#0065BD', // Blue border
        background: '#f0f7ff', // Very light blue background
        text: '#1f2937'
      }
    case 'urban':
      return {
        border: '#10b981', // Green border
        background: '#f0fdf4', // Very light green background
        text: '#1f2937'
      }
    case 'long-distance':
      return {
        border: '#6b7280', // Gray border
        background: '#f9fafb', // Very light gray background
        text: '#1f2937'
      }
    case 'regional':
      return {
        border: '#ef4444', // Red border
        background: '#fef2f2', // Very light red background
        text: '#1f2937'
      }
    default:
      return {
        border: '#0065BD',
        background: '#f0f7ff',
        text: '#1f2937'
      }
  }
}

const formatTime = (time) => {
  if (!time || time === 'N/A') return 'N/A'
  // Handle GTFS time format (HH:MM:SS or HH:MM)
  if (time.includes(':')) {
    const parts = time.split(':')
    if (parts.length >= 2) {
      // Format as HH:MM
      return `${parts[0].padStart(2, '0')}:${parts[1].padStart(2, '0')}`
    }
    return time
  }
  return time
}

export default function Departures({ departures, selectedStation, loading = false, progress = 0, hasMore = false, loadingMore = false, onLoadMore }) {
  const scrollContainerRef = React.useRef(null)
  const observerRef = React.useRef(null)
  
  React.useEffect(() => {
    // Set up intersection observer for infinite scroll
    if (!onLoadMore || !hasMore) return
    
    const options = {
      root: scrollContainerRef.current?.parentElement,
      rootMargin: '100px',
      threshold: 0.1
    }
    
    observerRef.current = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting && hasMore && !loadingMore) {
        onLoadMore()
      }
    }, options)
    
    const sentinel = document.getElementById('scroll-sentinel')
    if (sentinel) {
      observerRef.current.observe(sentinel)
    }
    
    return () => {
      if (observerRef.current && sentinel) {
        observerRef.current.unobserve(sentinel)
      }
    }
  }, [hasMore, loadingMore, onLoadMore])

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
        <div ref={scrollContainerRef}>
          {departures.map((dep, index) => {
            const category = getTransportCategory(dep.type, dep.line)
            const colors = getTransportColors(category)
            
            return (
              <div 
                key={`${dep.routeId || index}-${dep.tripId || index}`} 
                className="departure-item"
                style={{
                  border: `2px solid ${colors.border}`,
                  background: colors.background,
                  borderRadius: '8px',
                  padding: '12px',
                  marginBottom: '12px'
                }}
              >
                {/* Destination as main title */}
                <div style={{ marginBottom: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                    <span style={{ fontSize: '20px' }}>{getEmoji(dep.type, dep.line)}</span>
                    <span style={{ fontSize: '20px', fontWeight: 'bold', color: colors.text }}>
                      {dep.direction || 'N/A'}
                    </span>
                  </div>
                  {/* Line below destination */}
                  <div style={{ fontSize: '14px', color: '#6b7280', marginLeft: '28px' }}>
                    Line {dep.line || 'N/A'}
                  </div>
                </div>
                
                {/* Platform if available */}
                {dep.platform && dep.platform !== 'N/A' && (
                  <div style={{ fontSize: '12px', color: '#6b7280', marginBottom: '8px', marginLeft: '28px' }}>
                    Platform: <span style={{ fontWeight: 600, color: colors.border, background: colors.background, padding: '2px 8px', borderRadius: '4px', border: `1px solid ${colors.border}` }}>{dep.platform}</span>
                  </div>
                )}
                
                {/* Time and delay */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '8px', borderTop: `1px solid ${colors.border}`, marginTop: '8px' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    {dep.plannedTime && dep.plannedTime !== 'N/A' ? (
                      <span style={{ fontSize: '18px', fontWeight: 600, color: colors.text }}>
                        {formatTime(dep.plannedTime)}
                      </span>
                    ) : dep.actualTime && dep.actualTime !== 'N/A' ? (
                      <span style={{ fontSize: '18px', fontWeight: 600, color: colors.text }}>
                        {formatTime(dep.actualTime)}
                      </span>
                    ) : (
                      <span style={{ fontSize: '14px', color: '#9ca3af', fontStyle: 'italic' }}>
                        Time not available
                      </span>
                    )}
                    {dep.actualTime && dep.actualTime !== 'N/A' && dep.plannedTime && dep.plannedTime !== 'N/A' && dep.actualTime !== dep.plannedTime && (
                      <span style={{ fontSize: '12px', color: '#6b7280' }}>
                        Actual: {formatTime(dep.actualTime)}
                      </span>
                    )}
                  </div>
                  {dep.delay && parseInt(dep.delay) > 0 && (
                    <span style={{ fontSize: '14px', color: '#dc2626' }}>
                      +{Math.floor(parseInt(dep.delay) / 60)} min
                    </span>
                  )}
                </div>
              </div>
            )
          })}
          {/* Scroll sentinel for infinite scroll */}
          {hasMore && (
            <div id="scroll-sentinel" style={{ height: '20px', display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '16px' }}>
              {loadingMore && (
                <div style={{ fontSize: '14px', color: '#6b7280' }}>Loading more...</div>
              )}
            </div>
          )}
        </div>
      )}
    </>
  )
}

