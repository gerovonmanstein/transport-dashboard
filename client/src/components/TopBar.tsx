interface Props { stationName: string; darkMode: boolean }

export default function TopBar({ stationName, darkMode }: Props) {
    return (
        <div
            className="top-bar"
            data-dark={darkMode}
            style={{
                position: 'fixed',
                top: '16px',
                left: '50%',
                transform: 'translateX(-50%)',
                zIndex: 50,
                background: darkMode ? 'rgba(17, 24, 39, 0.95)' : 'rgba(255, 255, 255, 0.95)',
                backdropFilter: 'blur(10px)',
                borderRadius: '8px',
                padding: '12px 24px',
                minWidth: '300px',
                textAlign: 'center',
                boxShadow: '0 10px 25px rgba(0, 0, 0, 0.15)',
                border: darkMode ? '1px solid rgba(75, 85, 99, 0.5)' : '1px solid rgba(0, 0, 0, 0.1)',
                color: darkMode ? '#f3f4f6' : '#1f2937'
            }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '12px' }}>
                <h1 style={{ fontSize: '18px', fontWeight: 'bold', margin: 0, color: 'inherit' }}>
                    Transport Knowledge Graph
                </h1>
                <span style={{ color: darkMode ? '#6b7280' : '#9ca3af' }}>•</span>
                <span style={{ fontSize: '16px', fontWeight: 500, color: darkMode ? '#4da6ff' : '#0065BD' }}>
                    {stationName}
                </span>
            </div>
        </div>
    )
}
