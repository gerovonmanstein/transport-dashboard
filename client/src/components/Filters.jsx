import { useState } from 'react'
import Autocomplete from './Autocomplete'

export default function Filters({ 
  onStationSelect, 
  servicesReady, 
  darkMode,
  transportType,
  timeRange,
  onTransportTypeChange,
  onTimeRangeChange,
  onApply
}) {
  const [station, setStation] = useState('')

  const handleClear = () => {
    setStation('')
    if (onTransportTypeChange) onTransportTypeChange('')
    if (onTimeRangeChange) onTimeRangeChange('1h')
  }

  return (
    <div className="panel" style={{ left: '16px', top: '50%', transform: 'translateY(-50%)', width: '320px' }}>
      <h2>Filters</h2>
      
      <div className="input-group">
        <label>Station:</label>
        <Autocomplete
          value={station}
          onChange={setStation}
          onSelect={(s) => {
            setStation(s.name)
            onStationSelect(s)
          }}
          disabled={!servicesReady}
        />
      </div>

      <div className="input-group">
        <label>Transport Type:</label>
        <select 
          value={transportType || ''} 
          onChange={(e) => {
            if (onTransportTypeChange) {
              onTransportTypeChange(e.target.value)
            }
          }}
          disabled={!servicesReady}
        >
          <option value="">All Types</option>
          <option value="train">Train</option>
          <option value="bus">Bus</option>
          <option value="tram">Tram</option>
          <option value="subway">Subway</option>
        </select>
      </div>

      <div className="input-group">
        <label>Time Range:</label>
        <select 
          value={timeRange || '1h'} 
          onChange={(e) => {
            if (onTimeRangeChange) {
              onTimeRangeChange(e.target.value)
            }
          }}
          disabled={!servicesReady}
        >
          <option value="1h">Next Hour</option>
          <option value="2h">Next 2 Hours</option>
          <option value="4h">Next 4 Hours</option>
          <option value="24h">Next 24 Hours</option>
        </select>
      </div>

      <div style={{ display: 'flex', gap: '8px', marginTop: '16px' }}>
        <button 
          className="btn" 
          style={{ 
            flex: 1,
            background: darkMode ? 'rgba(255, 255, 255, 0.1)' : '#f3f4f6',
            color: darkMode ? '#9ca3af' : '#6b7280',
            border: `1px solid ${darkMode ? 'rgba(255, 255, 255, 0.2)' : '#d1d5db'}`,
            cursor: servicesReady ? 'pointer' : 'not-allowed'
          }} 
          onClick={handleClear}
          disabled={!servicesReady}
          onMouseEnter={(e) => {
            if (servicesReady) {
              e.target.style.background = darkMode ? 'rgba(255, 255, 255, 0.15)' : '#e5e7eb'
            }
          }}
          onMouseLeave={(e) => {
            if (servicesReady) {
              e.target.style.background = darkMode ? 'rgba(255, 255, 255, 0.1)' : '#f3f4f6'
            }
          }}
        >
          Clear
        </button>
        <button 
          className="btn btn-primary" 
          style={{ 
            flex: 1,
            background: darkMode ? '#0065BD' : '#0065BD',
            color: '#ffffff',
            border: 'none'
          }} 
          onClick={onApply}
          disabled={!servicesReady}
        >
          Apply
        </button>
      </div>
    </div>
  )
}

