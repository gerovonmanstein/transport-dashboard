import { useRef, useEffect } from 'react'
import type { Departure, Station } from '../types'

interface Props {
    departures: Departure[]
    selectedStation: Station | null
    loading?: boolean
    hasMore?: boolean
    loadingMore?: boolean
    onLoadMore?: () => void
    darkMode?: boolean
    onDepartureHover?: (line: string, direction: string) => void
    onDepartureLeave?: () => void
    onDepartureClick?: (line: string, direction: string, plannedTime?: string) => void
    lockedDeparture?: { line: string; direction: string; plannedTime?: string } | null
}

const formatTime = (time?: string): string => {
    if (!time || time === 'N/A') return '--:--'
    // Remove seconds if present (04:38:00 -> 04:38)
    const cleaned = time.replace(/:\d{2}$/, '')
    const parts = cleaned.split(':')

    if (parts.length >= 2) {
        let hours = parseInt(parts[0])
        const minutes = parts[1].padStart(2, '0')

        // Handle GTFS times past midnight (e.g., 25:00, 29:48)
        if (hours >= 24) {
            hours = hours % 24
        }

        return `${hours.toString().padStart(2, '0')}:${minutes}`
    }

    return time
}

// DB Bahnhof.de style colors
const TRAIN_COLORS: Record<string, { bg: string; text: string }> = {
    'ICE': { bg: '#ffffff', text: '#ec0016' },
    'IC': { bg: '#ec0016', text: '#ffffff' },
    'EC': { bg: '#ec0016', text: '#ffffff' },
}

export default function Departures({ departures, selectedStation, loading, hasMore, loadingMore, onLoadMore, darkMode = false, onDepartureHover, onDepartureLeave, onDepartureClick, lockedDeparture }: Props) {
    // Dark mode color scheme
    const theme = {
        bg: darkMode ? '#1f2937' : '#ffffff',
        bgHover: darkMode ? '#374151' : '#f5f5f5',
        text: darkMode ? '#f3f4f6' : '#282d37',
        textSecondary: darkMode ? '#9ca3af' : '#646973',
        textMuted: darkMode ? '#6b7280' : '#a0a4ab',
        border: darkMode ? '#374151' : '#e5e5e5',
        spinnerTrack: darkMode ? '#374151' : '#f0f0f0',
        spinnerActive: '#ec0016',
    }
    const containerRef = useRef<HTMLDivElement>(null)
    const observerRef = useRef<IntersectionObserver | null>(null)

    useEffect(() => {
        if (!onLoadMore || !hasMore) return

        observerRef.current = new IntersectionObserver(
            ([entry]) => { if (entry.isIntersecting && hasMore && !loadingMore) onLoadMore() },
            { root: containerRef.current?.parentElement, rootMargin: '100px', threshold: 0.1 }
        )

        const sentinel = document.getElementById('scroll-sentinel')
        if (sentinel) observerRef.current.observe(sentinel)

        return () => { if (observerRef.current && sentinel) observerRef.current.unobserve(sentinel) }
    }, [hasMore, loadingMore, onLoadMore])

    if (loading) {
        return (
            <div style={{ textAlign: 'center', padding: '60px 24px' }}>
                <div style={{ position: 'relative', width: '64px', height: '64px', margin: '0 auto 24px' }}>
                    <div style={{
                        position: 'absolute', inset: 0,
                        border: `3px solid ${theme.spinnerTrack}`, borderRadius: '50%'
                    }} />
                    <div style={{
                        position: 'absolute', inset: 0,
                        border: '3px solid transparent', borderTopColor: theme.spinnerActive,
                        borderRadius: '50%', animation: 'spin 0.8s linear infinite'
                    }} />
                </div>
                <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
                <div style={{ fontSize: '16px', fontWeight: 600, color: theme.text, marginBottom: '8px' }}>
                    Loading departures...
                </div>
                <div style={{ fontSize: '14px', color: theme.textSecondary }}>
                    {selectedStation?.name}
                </div>
            </div>
        )
    }

    if (!departures.length) {
        // Funny Deutsche Bahn excuse messages for no departures
        const excuses = [
            "🍂 Leaves on the tracks... in December.",
            "🌡️ The rails are too hot. Or too cold. We're not sure.",
            "🐿️ A squirrel looked at the overhead wire suspiciously.",
            "👻 Conductor saw something spooky. Taking a break.",
            "📱 The WiFi on the train wasn't loading TikTok.",
            "🤔 Engineering thinks about it. Very hard.",
            "🎭 The train is having an existential crisis.",
            "☕ The driver's coffee was too hot. Safety first!",
        ]
        const randomExcuse = excuses[Math.floor(Math.random() * excuses.length)]

        return (
            <div style={{ textAlign: 'center', padding: '48px 24px' }}>
                <div style={{ fontSize: '40px', marginBottom: '16px' }}>🚂💨</div>
                <div style={{ fontSize: '16px', fontWeight: 600, color: theme.text, marginBottom: '8px' }}>
                    {selectedStation ? 'No departures found' : 'Select a station'}
                </div>
                {selectedStation && (
                    <div style={{ fontSize: '14px', color: theme.textSecondary, fontStyle: 'italic' }}>
                        Official reason: {randomExcuse}
                    </div>
                )}
            </div>
        )
    }

    return (
        <div ref={containerRef}>
            {departures.map((dep, index) => {
                const routeType = dep.routeType || 'ICE'
                const trainColors = TRAIN_COLORS[routeType] || TRAIN_COLORS['ICE']

                // Date separator logic
                const currentDate = dep.date;
                const prevDate = index > 0 ? departures[index - 1].date : null;
                const showSeparator = currentDate && currentDate !== prevDate;

                const separator = showSeparator || (index === 0 && currentDate) ? (
                    <div
                        key={`sep-${currentDate}`}
                        style={{
                            padding: '12px 0',
                            textAlign: 'center',
                            fontSize: '13px',
                            fontWeight: 600,
                            color: theme.textSecondary,
                            background: theme.bgHover,
                            borderBottom: `1px solid ${theme.border}`,
                            borderTop: index > 0 ? `1px solid ${theme.border}` : 'none'
                        }}
                    >
                        {(() => {
                            if (!currentDate) return '';
                            // Parse YYYYMMDD
                            const year = parseInt(currentDate.substring(0, 4));
                            const month = parseInt(currentDate.substring(4, 6)) - 1; // 0-indexed
                            const day = parseInt(currentDate.substring(6, 8));
                            const dateObj = new Date(year, month, day);

                            const dayName = dateObj.toLocaleDateString('en-US', { weekday: 'long' });
                            return `--- ${dayName} ${day.toString().padStart(2, '0')}.${(month + 1).toString().padStart(2, '0')}.${year} ---`;
                        })()}
                    </div>
                ) : null;

                return (
                    <div key={`${dep.line}-${dep.direction}-${dep.plannedTime}-${index}-wrapper`}>
                        {separator}
                        <div
                            key={`${dep.line}-${dep.direction}-${dep.plannedTime}-${index}`}
                            style={{
                                display: 'flex',
                                alignItems: 'stretch',
                                borderBottom: `1px solid ${theme.border}`,
                                borderLeft: lockedDeparture?.line === dep.line && lockedDeparture?.direction === dep.direction && lockedDeparture?.plannedTime === dep.plannedTime
                                    ? '4px solid #ec0016'
                                    : '4px solid transparent',
                                background: lockedDeparture?.line === dep.line && lockedDeparture?.direction === dep.direction && lockedDeparture?.plannedTime === dep.plannedTime
                                    ? (darkMode ? '#374151' : '#fff5f5')
                                    : theme.bg,
                                transition: 'all 0.15s ease',
                                cursor: 'pointer'
                            }}
                            onClick={() => {
                                if (dep.line && dep.direction && onDepartureClick) {
                                    onDepartureClick(dep.line, dep.direction, dep.plannedTime);
                                }
                            }}
                            onMouseEnter={(e) => {
                                if (!(lockedDeparture?.line === dep.line && lockedDeparture?.direction === dep.direction && lockedDeparture?.plannedTime === dep.plannedTime)) {
                                    (e.currentTarget as HTMLDivElement).style.background = theme.bgHover;
                                }
                                if (dep.line && dep.direction && onDepartureHover) onDepartureHover(dep.line, dep.direction);
                            }}
                            onMouseLeave={(e) => {
                                if (!(lockedDeparture?.line === dep.line && lockedDeparture?.direction === dep.direction && lockedDeparture?.plannedTime === dep.plannedTime)) {
                                    (e.currentTarget as HTMLDivElement).style.background = theme.bg;
                                }
                                if (onDepartureLeave) onDepartureLeave();
                            }}
                        >
                            {/* Time - Large and Bold */}
                            <div style={{
                                minWidth: '80px',
                                padding: '16px 12px 16px 0',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center'
                            }}>
                                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                                    <span style={{
                                        fontSize: '28px',
                                        fontWeight: 700,
                                        color: theme.text,
                                        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
                                        letterSpacing: '-1px',
                                        lineHeight: '1.2'
                                    }}>
                                        {formatTime(dep.plannedTime)}
                                    </span>
                                    {/* Delay indicator */}
                                    {dep.delay !== undefined && dep.delay !== null ? (
                                        dep.delay === 0 ? (
                                            <span style={{
                                                fontSize: '11px',
                                                fontWeight: 600,
                                                color: '#16a34a',
                                                marginTop: '3px',
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '2px'
                                            }}>
                                                ✓ On time
                                            </span>
                                        ) : (
                                            <span style={{
                                                fontSize: '11px',
                                                fontWeight: 700,
                                                color: '#ffffff',
                                                marginTop: '3px',
                                                background: '#dc2626',
                                                padding: '2px 6px',
                                                borderRadius: '4px',
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '2px'
                                            }}>
                                                +{dep.delay} min
                                            </span>
                                        )
                                    ) : dep.date && (
                                        <span style={{
                                            fontSize: '11px',
                                            color: theme.textSecondary,
                                            marginTop: '2px',
                                            fontWeight: 500
                                        }}>
                                            {(() => {
                                                const today = new Date().toISOString().split('T')[0].replace(/-/g, '');
                                                const tomorrow = new Date(Date.now() + 86400000).toISOString().split('T')[0].replace(/-/g, '');
                                                if (dep.date === today) return 'Today';
                                                if (dep.date === tomorrow) return 'Tomorrow';
                                                // Format 20251215 -> 15.12.
                                                return `${dep.date.substring(6, 8)}.${dep.date.substring(4, 6)}.`;
                                            })()}
                                        </span>
                                    )}
                                </div>
                            </div>

                            {/* Main Info - Destination is PRIMARY */}
                            <div style={{
                                flex: 1,
                                padding: '14px 0',
                                display: 'flex',
                                flexDirection: 'column',
                                justifyContent: 'center',
                                minWidth: 0
                            }}>
                                {/* DESTINATION - Largest, Most Important */}
                                <div style={{
                                    fontSize: '18px',
                                    fontWeight: 700,
                                    color: theme.text,
                                    marginBottom: '6px',
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis'
                                }}>
                                    {dep.direction || 'Unbekanntes Ziel'}
                                </div>

                                {/* Train Type & Number */}
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    {/* Train badge - DB style */}
                                    <span style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        minWidth: '44px',
                                        height: '22px',
                                        padding: '0 6px',
                                        borderRadius: '3px',
                                        fontSize: '12px',
                                        fontWeight: 700,
                                        letterSpacing: '0.5px',
                                        background: trainColors.bg,
                                        color: trainColors.text,
                                        border: routeType === 'ICE' ? '2px solid #ec0016' : 'none'
                                    }}>
                                        {routeType}
                                    </span>

                                    {/* Train number */}
                                    <span style={{
                                        fontSize: '14px',
                                        fontWeight: 500,
                                        color: theme.textSecondary
                                    }}>
                                        {dep.line}
                                    </span>
                                </div>
                            </div>

                            {/* Platform - Right aligned */}
                            <div style={{
                                minWidth: '60px',
                                padding: '16px 0 16px 12px',
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'flex-end',
                                justifyContent: 'center'
                            }}>
                                {dep.platform ? (
                                    <>
                                        <span style={{ fontSize: '11px', color: theme.textSecondary, marginBottom: '2px' }}>Platform</span>
                                        <span style={{
                                            fontSize: '20px',
                                            fontWeight: 700,
                                            color: theme.text
                                        }}>
                                            {dep.platform.replace('Gl. ', '').replace('Gleis ', '')}
                                        </span>
                                    </>
                                ) : (
                                    <span style={{ fontSize: '12px', color: theme.textMuted }}>—</span>
                                )}
                            </div>
                        </div>
                    </div>
                )
            })}

            {hasMore && (
                <div
                    id="scroll-sentinel"
                    style={{
                        display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center',
                        padding: '24px', gap: '12px',
                        background: `linear-gradient(to bottom, transparent, ${theme.bg})`,
                    }}
                >
                    {loadingMore ? (
                        <>
                            <div style={{
                                display: 'flex', alignItems: 'center', gap: '12px'
                            }}>
                                <div style={{
                                    width: '20px', height: '20px',
                                    border: `3px solid ${theme.border}`,
                                    borderTopColor: '#ec0016',
                                    borderRadius: '50%',
                                    animation: 'spin 0.8s linear infinite'
                                }} />
                                <span style={{ fontSize: '14px', fontWeight: 500, color: theme.text }}>Loading more departures...</span>
                            </div>
                            <span style={{ fontSize: '12px', color: theme.textSecondary }}>
                                {departures.length} departures loaded • Fetching next 20
                            </span>
                        </>
                    ) : (
                        <button
                            onClick={onLoadMore}
                            style={{
                                padding: '10px 20px',
                                background: 'linear-gradient(135deg, #ec0016 0%, #a0000f 100%)',
                                color: 'white',
                                border: 'none',
                                borderRadius: '8px',
                                fontWeight: 600,
                                cursor: 'pointer',
                                transition: 'transform 0.2s'
                            }}
                            onMouseEnter={(e) => (e.target as HTMLButtonElement).style.transform = 'scale(1.02)'}
                            onMouseLeave={(e) => (e.target as HTMLButtonElement).style.transform = 'scale(1)'}
                        >
                            Load More ({departures.length} loaded)
                        </button>
                    )}
                </div>
            )}
        </div>
    )
}
