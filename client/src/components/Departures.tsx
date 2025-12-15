import { useRef, useEffect } from 'react'
import type { Departure, Station } from '../types'

interface Props {
    departures: Departure[]
    selectedStation: Station | null
    loading?: boolean
    progress?: number
    hasMore?: boolean
    loadingMore?: boolean
    onLoadMore?: () => void
}

const formatTime = (time?: string): string => {
    if (!time || time === 'N/A') return '--:--'
    // Remove seconds if present (04:38:00 -> 04:38)
    const cleaned = time.replace(/:\d{2}$/, '')
    const parts = cleaned.split(':')
    return parts.length >= 2 ? `${parts[0].padStart(2, '0')}:${parts[1].padStart(2, '0')}` : time
}

// DB Bahnhof.de style colors
const TRAIN_COLORS: Record<string, { bg: string; text: string }> = {
    'ICE': { bg: '#ffffff', text: '#ec0016' },
    'IC': { bg: '#ec0016', text: '#ffffff' },
    'EC': { bg: '#ec0016', text: '#ffffff' },
}

export default function Departures({ departures, selectedStation, loading, progress = 0, hasMore, loadingMore, onLoadMore }: Props) {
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
                        border: '3px solid #f0f0f0', borderRadius: '50%'
                    }} />
                    <div style={{
                        position: 'absolute', inset: 0,
                        border: '3px solid transparent', borderTopColor: '#ec0016',
                        borderRadius: '50%', animation: 'spin 0.8s linear infinite'
                    }} />
                </div>
                <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
                <div style={{ fontSize: '16px', fontWeight: 600, color: '#282d37', marginBottom: '8px' }}>
                    Abfahrten werden geladen...
                </div>
                <div style={{ fontSize: '14px', color: '#646973' }}>
                    {selectedStation?.name}
                </div>
            </div>
        )
    }

    if (!departures.length) {
        return (
            <div style={{ textAlign: 'center', padding: '48px 24px' }}>
                <div style={{ fontSize: '40px', marginBottom: '16px' }}>🚉</div>
                <div style={{ fontSize: '16px', fontWeight: 500, color: '#646973' }}>
                    {selectedStation ? 'Keine Abfahrten gefunden' : 'Station auswählen'}
                </div>
            </div>
        )
    }

    return (
        <div ref={containerRef}>
            {departures.map((dep, index) => {
                const routeType = dep.routeType || 'ICE'
                const colors = TRAIN_COLORS[routeType] || TRAIN_COLORS['ICE']

                return (
                    <div
                        key={`${dep.line}-${dep.direction}-${dep.plannedTime}-${index}`}
                        style={{
                            display: 'flex',
                            alignItems: 'stretch',
                            borderBottom: '1px solid #e5e5e5',
                            background: '#ffffff',
                            transition: 'background 0.15s ease',
                            cursor: 'pointer'
                        }}
                        onMouseEnter={(e) => { (e.currentTarget as HTMLDivElement).style.background = '#f5f5f5' }}
                        onMouseLeave={(e) => { (e.currentTarget as HTMLDivElement).style.background = '#ffffff' }}
                    >
                        {/* Time - Large and Bold */}
                        <div style={{
                            minWidth: '80px',
                            padding: '16px 12px 16px 0',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center'
                        }}>
                            <span style={{
                                fontSize: '28px',
                                fontWeight: 700,
                                color: '#282d37',
                                fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
                                letterSpacing: '-1px'
                            }}>
                                {formatTime(dep.plannedTime)}
                            </span>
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
                                color: '#282d37',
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
                                    background: colors.bg,
                                    color: colors.text,
                                    border: routeType === 'ICE' ? '2px solid #ec0016' : 'none'
                                }}>
                                    {routeType}
                                </span>

                                {/* Train number */}
                                <span style={{
                                    fontSize: '14px',
                                    fontWeight: 500,
                                    color: '#646973'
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
                                    <span style={{ fontSize: '11px', color: '#646973', marginBottom: '2px' }}>Gleis</span>
                                    <span style={{
                                        fontSize: '20px',
                                        fontWeight: 700,
                                        color: '#282d37'
                                    }}>
                                        {dep.platform.replace('Gl. ', '').replace('Gleis ', '')}
                                    </span>
                                </>
                            ) : (
                                <span style={{ fontSize: '12px', color: '#a0a4ab' }}>—</span>
                            )}
                        </div>
                    </div>
                )
            })}

            {hasMore && (
                <div
                    id="scroll-sentinel"
                    style={{
                        display: 'flex', justifyContent: 'center', alignItems: 'center',
                        padding: '20px', gap: '8px'
                    }}
                >
                    {loadingMore && (
                        <>
                            <div style={{
                                width: '16px', height: '16px',
                                border: '2px solid #e5e5e5',
                                borderTopColor: '#ec0016',
                                borderRadius: '50%',
                                animation: 'spin 0.8s linear infinite'
                            }} />
                            <span style={{ fontSize: '14px', color: '#646973' }}>Weitere laden...</span>
                        </>
                    )}
                </div>
            )}
        </div>
    )
}
