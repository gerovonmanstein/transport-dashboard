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

const getEmoji = (type?: string, line?: string): string => {
    const t = (type || '').toLowerCase()
    const l = (line || '').toLowerCase()
    if (t.includes('high-speed') || l.includes('ice')) return '🚄'
    if (t.includes('regional') || l.startsWith('re') || l.startsWith('rb')) return '🚆'
    if (t.includes('subway') || l.startsWith('s') || l.startsWith('u')) return '🚇'
    if (t.includes('bus')) return '🚌'
    if (t.includes('tram')) return '🚋'
    return '🚌'
}

const getTransportCategory = (type?: string, line?: string): string => {
    const t = (type || '').toLowerCase()
    const l = (line || '').toLowerCase()

    if (t.includes('high-speed') || l.includes('ice') || l.includes('ic') || l.includes('ec') || l.includes('tgv')) {
        return 'long-distance'
    }
    if (t.includes('regional') || /^re\d/i.test(l) || /^rb\d/i.test(l) || l.startsWith('re ') || l.startsWith('rb ')) {
        return 'regional'
    }
    if (t.includes('subway') || /^[su]\d/i.test(l) || l.startsWith('s ') || l.startsWith('u ')) {
        return 'subway-bus'
    }
    if (t.includes('bus')) return 'subway-bus'
    if (t.includes('urban') || (t.includes('rail') && !t.includes('regional'))) return 'urban'
    return 'subway-bus'
}

const getTransportColors = (category: string) => {
    switch (category) {
        case 'subway-bus': return { border: '#0065BD', background: '#f0f7ff', text: '#1f2937' }
        case 'urban': return { border: '#10b981', background: '#f0fdf4', text: '#1f2937' }
        case 'long-distance': return { border: '#6b7280', background: '#f9fafb', text: '#1f2937' }
        case 'regional': return { border: '#ef4444', background: '#fef2f2', text: '#1f2937' }
        default: return { border: '#0065BD', background: '#f0f7ff', text: '#1f2937' }
    }
}

const formatTime = (time?: string): string => {
    if (!time || time === 'N/A') return 'N/A'
    if (time.includes(':')) {
        const parts = time.split(':')
        if (parts.length >= 2) return `${parts[0].padStart(2, '0')}:${parts[1].padStart(2, '0')}`
    }
    return time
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
            <div style={{ textAlign: 'center', padding: '48px 24px' }}>
                <div style={{ marginBottom: '24px' }}>
                    <div style={{
                        width: '64px', height: '64px',
                        border: '4px solid #e5e7eb', borderTop: '4px solid #0065BD',
                        borderRadius: '50%', animation: 'spin 1s linear infinite', margin: '0 auto'
                    }} />
                    <style>{`@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }`}</style>
                </div>
                <div style={{ fontSize: '16px', fontWeight: 500, color: '#374151', marginBottom: '8px' }}>Loading departures...</div>
                <div style={{ fontSize: '14px', color: '#6b7280', marginBottom: '16px' }}>{selectedStation ? `for ${selectedStation.name}` : 'Please wait'}</div>
                <div style={{ width: '100%', height: '8px', background: '#e5e7eb', borderRadius: '4px', overflow: 'hidden', marginBottom: '8px' }}>
                    <div style={{ width: `${progress}%`, height: '100%', background: '#0065BD', transition: 'width 0.3s ease', borderRadius: '4px' }} />
                </div>
                <div style={{ fontSize: '12px', color: '#9ca3af' }}>{progress}% complete</div>
            </div>
        )
    }

    if (!departures.length) {
        return (
            <div style={{ textAlign: 'center', color: '#9ca3af', padding: '32px' }}>
                {selectedStation ? (
                    <>
                        <div style={{ marginBottom: '8px', fontWeight: 500 }}>No departures found</div>
                        <div style={{ fontSize: '13px' }}>for {selectedStation.name}</div>
                        <div style={{ fontSize: '12px', marginTop: '12px', color: '#6b7280' }}>
                            The station may not have scheduled departures, or data may still be loading.
                        </div>
                    </>
                ) : 'Select a station to see departures'}
            </div>
        )
    }

    return (
        <div ref={containerRef}>
            {departures.map((dep, index) => {
                const category = getTransportCategory(dep.type, dep.line)
                const colors = getTransportColors(category)

                return (
                    <div
                        key={`${dep.routeId || index}-${dep.tripId || index}`}
                        className="departure-item"
                        style={{ border: `2px solid ${colors.border}`, background: colors.background, borderRadius: '8px', padding: '12px', marginBottom: '12px' }}
                    >
                        <div style={{ marginBottom: '8px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                                <span style={{ fontSize: '20px' }}>{getEmoji(dep.type, dep.line)}</span>
                                <span style={{ fontSize: '20px', fontWeight: 'bold', color: colors.text }}>
                                    {dep.line && dep.line !== 'N/A'
                                        ? `${dep.line}${dep.direction && dep.direction !== 'N/A' ? ` to ${dep.direction}` : ''}`
                                        : dep.direction || 'N/A'}
                                </span>
                            </div>
                        </div>

                        {dep.platform && dep.platform !== 'N/A' && (
                            <div style={{ fontSize: '12px', color: '#6b7280', marginBottom: '8px', marginLeft: '28px' }}>
                                Platform: <span style={{ fontWeight: 600, color: colors.border, background: colors.background, padding: '2px 8px', borderRadius: '4px', border: `1px solid ${colors.border}` }}>{dep.platform}</span>
                            </div>
                        )}

                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '8px', borderTop: `1px solid ${colors.border}`, marginTop: '8px' }}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                {dep.plannedTime && dep.plannedTime !== 'N/A' ? (
                                    <span style={{ fontSize: '18px', fontWeight: 600, color: colors.text }}>{formatTime(dep.plannedTime)}</span>
                                ) : dep.actualTime && dep.actualTime !== 'N/A' ? (
                                    <span style={{ fontSize: '18px', fontWeight: 600, color: colors.text }}>{formatTime(dep.actualTime)}</span>
                                ) : (
                                    <span style={{ fontSize: '14px', color: '#9ca3af', fontStyle: 'italic' }}>Time not available</span>
                                )}
                                {dep.actualTime && dep.actualTime !== 'N/A' && dep.plannedTime && dep.plannedTime !== 'N/A' && dep.actualTime !== dep.plannedTime && (
                                    <span style={{ fontSize: '12px', color: '#6b7280' }}>Actual: {formatTime(dep.actualTime)}</span>
                                )}
                            </div>
                            {dep.delay && parseInt(String(dep.delay)) > 0 && (
                                <span style={{ fontSize: '14px', color: '#dc2626' }}>+{Math.floor(parseInt(String(dep.delay)) / 60)} min</span>
                            )}
                        </div>
                    </div>
                )
            })}
            {hasMore && (
                <div id="scroll-sentinel" style={{ height: '20px', display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '16px' }}>
                    {loadingMore && <div style={{ fontSize: '14px', color: '#6b7280' }}>Loading more...</div>}
                </div>
            )}
        </div>
    )
}
