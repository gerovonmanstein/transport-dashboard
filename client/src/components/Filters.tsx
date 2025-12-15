import { useState } from 'react'
import Autocomplete from './Autocomplete'
import type { Station } from '../types'

interface Props {
    onStationSelect: (station: Station) => void
    servicesReady: boolean
    darkMode: boolean
}

export default function Filters({ onStationSelect, servicesReady, darkMode }: Props) {
    const [station, setStation] = useState('')

    const handleClear = () => setStation('')

    return (
        <div className="panel" style={{ left: '16px', top: '50%', transform: 'translateY(-50%)', width: '320px' }}>
            <h2>Filters</h2>

            <div className="input-group">
                <label>Station:</label>
                <Autocomplete
                    value={station}
                    onChange={setStation}
                    onSelect={(s) => { setStation(s.name); onStationSelect(s) }}
                    disabled={!servicesReady}
                />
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
                        if (servicesReady) (e.target as HTMLButtonElement).style.background = darkMode ? 'rgba(255, 255, 255, 0.15)' : '#e5e7eb'
                    }}
                    onMouseLeave={(e) => {
                        if (servicesReady) (e.target as HTMLButtonElement).style.background = darkMode ? 'rgba(255, 255, 255, 0.1)' : '#f3f4f6'
                    }}
                >
                    Clear
                </button>
                <button
                    className="btn btn-primary"
                    style={{ flex: 1, background: '#0065BD', color: '#ffffff', border: 'none' }}
                    disabled={!servicesReady}
                >
                    Apply
                </button>
            </div>
        </div>
    )
}
