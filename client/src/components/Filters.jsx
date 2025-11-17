import { useState } from 'react'
import Autocomplete from './Autocomplete'

export default function Filters({ onStationSelect, servicesReady, darkMode }) {
  const [station, setStation] = useState('')
  const [transportType, setTransportType] = useState('')
  const [timeRange, setTimeRange] = useState('1h')

  const handleClear = () => {
    setStation('')
    setTransportType('')
    setTimeRange('1h')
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
          value={transportType} 
          onChange={(e) => setTransportType(e.target.value)}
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
          value={timeRange} 
          onChange={(e) => setTimeRange(e.target.value)}
          disabled={!servicesReady}
        >
          <option value="1h">Next Hour</option>
          <option value="2h">Next 2 Hours</option>
          <option value="4h">Next 4 Hours</option>
          <option value="24h">Next 24 Hours</option>
        </select>
      </div>

      <div style={{ display: 'flex', gap: '8px', marginTop: '16px' }}>
        <button className="btn btn-primary" style={{ flex: 1 }} onClick={handleClear}>
          Clear
        </button>
      </div>
    </div>
  )
}

