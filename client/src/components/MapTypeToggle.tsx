interface Props { mapType: 'street' | 'railway'; onToggle: () => void; darkMode: boolean }

export default function MapTypeToggle({ mapType, onToggle, darkMode }: Props) {
    const isShowingOSM = mapType === 'street'

    return (
        <button
            onClick={onToggle}
            style={{
                position: 'fixed',
                top: '16px',
                right: '72px',
                zIndex: 50,
                background: darkMode ? 'rgba(17, 24, 39, 0.95)' : 'rgba(255, 255, 255, 0.95)',
                backdropFilter: 'blur(10px)',
                borderRadius: '8px',
                padding: '0',
                border: darkMode ? '1px solid rgba(75, 85, 99, 0.5)' : '1px solid rgba(0, 0, 0, 0.1)',
                cursor: 'pointer',
                boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
                transition: 'all 0.2s',
                color: darkMode ? '#f3f4f6' : '#1f2937',
                width: '48px',
                height: '48px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
            }}
            aria-label={isShowingOSM ? 'Switch to OpenRailwayMap' : 'Switch to OpenStreetMap'}
            title={isShowingOSM ? 'Switch to OpenRailwayMap' : 'Switch to OpenStreetMap'}
        >
            {isShowingOSM ? (
                <svg width="24" height="24" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
                </svg>
            ) : (
                <svg width="24" height="24" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
            )}
        </button>
    )
}
