import type { Vehicle } from '../types'

interface Props {
    vehicle: Vehicle
    darkMode: boolean
    onBack: () => void
}

export default function RouteView({ vehicle, darkMode, onBack }: Props) {
    const glassStyle = {
        background: darkMode ? 'rgba(30, 41, 59, 0.7)' : 'rgba(255, 255, 255, 0.7)',
        backdropFilter: 'blur(10px)',
        color: darkMode ? '#f8fafc' : '#1e293b'
    }

    return (
        <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
            <button
                onClick={onBack}
                style={{
                    background: 'none',
                    border: 'none',
                    color: darkMode ? '#94a3b8' : '#64748b',
                    cursor: 'pointer',
                    padding: '8px 0',
                    display: 'flex',
                    alignItems: 'center',
                    fontSize: '14px'
                }}
            >
                ← Back
            </button>

            <div style={{ marginBottom: '16px' }}>
                <h2 style={{ margin: 0, fontSize: '18px' }}>{vehicle.routeId || 'Train'}</h2>
                <div style={{ fontSize: '12px', opacity: 0.7 }}>Trip ID: {vehicle.tripId}</div>
            </div>

            <div style={{ flex: 1, overflowY: 'auto' }}>
                <div style={{
                    ...glassStyle,
                    padding: '20px',
                    borderRadius: '8px',
                    border: `1px solid ${darkMode ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)'}`,
                    textAlign: 'center',
                    opacity: 0.7
                }}>
                    Route details not available for static GTFS data.
                    <br /><br />
                    Real-time route tracking requires live vehicle positions.
                </div>
            </div>
        </div>
    )
}
