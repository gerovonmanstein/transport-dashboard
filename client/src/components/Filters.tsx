import { useState } from 'react'
import Autocomplete from './Autocomplete'
import type { Station } from '../types'

interface Props {
    onStationSelect: (station: Station) => void
    stationsReady: boolean
    darkMode: boolean
    showAllStations: boolean
    onToggleStations: (show: boolean) => void
    showConstruction: boolean
    onToggleConstruction: (show: boolean) => void
}

export default function Filters({
    onStationSelect,
    stationsReady,
    darkMode,
    showAllStations,
    onToggleStations,
    showConstruction,
    onToggleConstruction
}: Props) {
    const [searchValue, setSearchValue] = useState("")

    // Toggle Switch Component
    const Toggle = ({ label, checked, onChange, disabled = false }: { label: string, checked: boolean, onChange: (v: boolean) => void, disabled?: boolean }) => (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <span style={{ fontSize: '14px', color: darkMode ? '#e5e7eb' : '#374151' }}>{label}</span>
            <button
                onClick={() => !disabled && onChange(!checked)}
                style={{
                    position: 'relative',
                    width: '40px',
                    height: '24px',
                    background: checked ? '#ec0016' : (darkMode ? '#4b5563' : '#e5e7eb'),
                    borderRadius: '12px',
                    border: 'none',
                    cursor: disabled ? 'not-allowed' : 'pointer',
                    opacity: disabled ? 0.6 : 1,
                    transition: 'background 0.2s',
                    padding: 0
                }}
            >
                <div style={{
                    position: 'absolute',
                    top: '2px',
                    left: checked ? '18px' : '2px',
                    width: '20px',
                    height: '20px',
                    background: '#ffffff',
                    borderRadius: '50%',
                    transition: 'left 0.2s',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.3)'
                }} />
            </button>
        </div>
    )

    return (
        <div className="panel" style={{ left: '16px', top: '50%', transform: 'translateY(-50%)', width: '300px' }}>
            <h2 style={{ marginBottom: '20px' }}>Map Filters</h2>

            <div className="input-group" style={{ marginBottom: '24px' }}>
                <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: 500 }}>Search Station</label>
                <Autocomplete
                    value={searchValue}
                    onChange={setSearchValue}
                    onSelect={(s) => {
                        onStationSelect(s)
                        setSearchValue(s.name) // Update text to match selection
                    }}
                    placeholder={!stationsReady ? "Loading... (You can type)" : "Search station..."}
                    // Always enabled to prevent UX frustration
                    disabled={false}
                />
            </div>

            <div style={{ borderTop: `1px solid ${darkMode ? 'rgba(255,255,255,0.1)' : '#e5e7eb'}`, paddingTop: '20px' }}>
                <Toggle
                    label="Show All Stations"
                    checked={showAllStations}
                    onChange={onToggleStations}
                />
                <Toggle
                    label="Construction Sites"
                    checked={showConstruction}
                    onChange={onToggleConstruction}
                />
            </div>

            {!stationsReady && (
                <div style={{ fontSize: '12px', color: '#ef4444', marginTop: '12px', fontStyle: 'italic' }}>
                    Loading stations...
                </div>
            )}
        </div>
    )
}
