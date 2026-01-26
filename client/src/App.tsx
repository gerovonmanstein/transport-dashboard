import { useState, useEffect, useRef, useCallback } from 'react'
import Map from './components/Map'
import Filters from './components/Filters'
import Departures from './components/Departures'
import ServiceStatus from './components/ServiceStatus'
import TopBar from './components/TopBar'
import DarkModeToggle from './components/DarkModeToggle'
import MapTypeToggle from './components/MapTypeToggle'
import { fetchDepartures } from './utils/api'
import { useStatusWebSocket } from './hooks/useStatusWebSocket'
import type { Station, Departure, MapRef, ActiveTrain } from './types'

export default function App() {
    // Mobile detection
    const [isMobile, setIsMobile] = useState(window.innerWidth < 768)
    const [mobileSearchQuery, setMobileSearchQuery] = useState('')
    const [mobileSearchResults, setMobileSearchResults] = useState<Station[]>([])
    const [sheetPosition, setSheetPosition] = useState<'peek' | 'half' | 'full'>('full')
    const [selectedStation, setSelectedStation] = useState<Station | null>(null)
    const [departures, setDepartures] = useState<Departure[]>([])
    const [loading, setLoading] = useState(false)
    const [offset, setOffset] = useState(0)
    const [hasMore, setHasMore] = useState(false)
    const [loadingMore, setLoadingMore] = useState(false)
    const [darkMode, setDarkMode] = useState(localStorage.getItem('darkMode') === 'true')
    const [mapType, setMapType] = useState<'street' | 'railway'>((localStorage.getItem('mapType') as 'street' | 'railway') || 'street')
    const [view, setView] = useState<'departures' | 'status'>('status')
    const [showAllStations, setShowAllStations] = useState(true)
    const [showConstructionSites, setShowConstructionSites] = useState(false)
    const [activeTrains, setActiveTrains] = useState<ActiveTrain[]>([])
    // Use tripId+plannedTime for unique train identification
    const [lockedTrain, setLockedTrain] = useState<{ tripId: string; line: string; direction: string; plannedTime?: string } | null>(null)
    const mapRef = useRef<MapRef | null>(null)

    const { status } = useStatusWebSocket()
    const safeStatus = status ?? { allServicesReady: false }

    useEffect(() => {
        document.documentElement.classList.toggle('dark-mode', darkMode)
        localStorage.setItem('darkMode', String(darkMode))
    }, [darkMode])

    // Mobile detection
    useEffect(() => {
        const handleResize = () => setIsMobile(window.innerWidth < 768)
        window.addEventListener('resize', handleResize)
        return () => window.removeEventListener('resize', handleResize)
    }, [])

    // Mobile search autocomplete
    useEffect(() => {
        if (!mobileSearchQuery.trim() || !isMobile) {
            setMobileSearchResults([])
            return
        }

        const fetchResults = async () => {
            try {
                const response = await fetch(`/api/autocomplete?q=${encodeURIComponent(mobileSearchQuery)}`)
                if (response.ok) {
                    const results = await response.json()
                    setMobileSearchResults(results.slice(0, 5))
                }
            } catch (e) {
                console.error('Search error:', e)
            }
        }

        const timeout = setTimeout(fetchResults, 200)
        return () => clearTimeout(timeout)
    }, [mobileSearchQuery, isMobile])

    useEffect(() => { localStorage.setItem('mapType', mapType) }, [mapType])

    useEffect(() => {
        if (!safeStatus.allServicesReady) setView('status')
        else if (selectedStation) setView('departures')
    }, [safeStatus.allServicesReady, selectedStation])

    // Fetch active trains and update map
    const loadActiveTrains = useCallback(async (stationId?: string) => {
        try {
            const params = stationId ? `?stationId=${stationId}` : ''
            console.log('[App] Loading active trains for station:', stationId, 'URL:', `/api/active-trains${params}`)
            const response = await fetch(`/api/active-trains${params}`)
            if (response.ok) {
                const trains: ActiveTrain[] = await response.json()
                console.log('[App] Loaded active trains:', trains.length, 'trains')
                console.log('[App] Train data:', trains)
                setActiveTrains(trains)
            } else {
                console.error('[App] Failed to load active trains:', response.status, response.statusText)
            }
        } catch (e) {
            console.error('Error loading active trains:', e)
        }
    }, [])

    // Auto-refresh trains every 15 seconds when station is selected
    useEffect(() => {
        if (!selectedStation?.stopId || !safeStatus.allServicesReady) return

        // Initial load
        loadActiveTrains(selectedStation.stopId)

        // Refresh interval
        const interval = setInterval(() => {
            loadActiveTrains(selectedStation.stopId)
        }, 15000)

        return () => clearInterval(interval)
    }, [selectedStation?.stopId, safeStatus.allServicesReady, loadActiveTrains])

    const loadDepartures = useCallback(async (station: Station, appendOffset = 0, append = false) => {
        if (!append) {
            setLoading(true)
            setDepartures([])
        } else {
            setLoadingMore(true)
        }

        try {
            const data = await fetchDepartures(station.name, station.stopId, 20, appendOffset, station.stopIds)
            if (append) {
                setDepartures(prev => [...prev, ...data])
                setOffset(prev => prev + data.length)
            } else {
                setDepartures(data)
                setOffset(data.length)

                // Priority prefetch routes for visible departures (non-blocking)
                if (data.length > 0) {
                    const routesToPrefetch = data
                        .slice(0, 10)
                        .filter(d => d.line && d.direction)
                        .map(d => ({ line: d.line, direction: d.direction }))

                    if (routesToPrefetch.length > 0) {
                        fetch('/api/prefetch-routes', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ routes: routesToPrefetch })
                        }).catch(() => { }) // Ignore errors, this is best-effort
                    }
                }
            }
            setHasMore(data.length === 20)
        } catch (e) {
            console.error('Error loading departures:', e)
        } finally {
            setLoading(false)
            setLoadingMore(false)
        }
    }, [])

    const handleStationSelect = useCallback((s: Station) => {
        if (!s?.name) return
        setSelectedStation(s)
        loadDepartures(s)

        // Clear old visualization and set new view
        if (mapRef.current) {
            mapRef.current.clearTrainLayers()
            if (s.latitude && s.longitude) {
                mapRef.current.setView([s.latitude, s.longitude], 10)  // Zoom out a bit to see trains
                mapRef.current.addStationMarker(s)
            }
        }

        // Load active trains passing through this station
        if (s.stopId) {
            loadActiveTrains(s.stopId)
        }
    }, [loadDepartures, loadActiveTrains])

    // Auto-refresh departures every 30 seconds
    useEffect(() => {
        if (!selectedStation || !safeStatus.allServicesReady) return

        const interval = setInterval(() => {
            loadDepartures(selectedStation, 0, false)
        }, 30000)

        return () => clearInterval(interval)
    }, [selectedStation, safeStatus.allServicesReady, loadDepartures])

    // Show route on hover over a departure (only if not showing locked route)
    const handleDepartureHover = useCallback((line: string, direction: string) => {
        // If there's a locked train, don't change the route on hover
        if (lockedTrain) return

        const train = activeTrains.find(t => t.line === line && t.direction === direction)
        if (train && mapRef.current) {
            mapRef.current.showRouteForTrain(train.pastRoute, train.futureRoute)
            mapRef.current.dimBackground(true, train.tripId)
        }
    }, [activeTrains, lockedTrain])

    // Hide route when leaving a departure (only if no locked route)
    const handleDepartureLeave = useCallback(() => {
        if (lockedTrain) return

        if (mapRef.current) {
            mapRef.current.hideRoute()
            mapRef.current.dimBackground(false)
        }
    }, [lockedTrain])

    // Click to lock/unlock a route - uses tripId for unique identification
    const handleTrainClick = useCallback(async (tripId: string, line: string, direction: string) => {
        // If clicking the same train, unlock it
        if (lockedTrain?.tripId === tripId) {
            setLockedTrain(null)
            if (mapRef.current) {
                mapRef.current.hideRoute()
                mapRef.current.dimBackground(false)
            }
            return
        }

        // Lock this specific train
        setLockedTrain({ tripId, line, direction })

        // Find train for position logic
        const train = activeTrains.find(t => t.tripId === tripId)

        // Fetch routed geometry from BRouter
        try {
            const response = await fetch(`/api/train-route/${encodeURIComponent(line)}/${encodeURIComponent(direction)}`)
            const data = await response.json()

            if (data.geometry && data.geometry.length >= 2 && mapRef.current) {
                mapRef.current.showRoutedGeometry(data.geometry, train ? {
                    position: train.position,
                    line: train.line,
                    direction: train.direction
                } : undefined)
                mapRef.current.dimBackground(true, tripId)
                return
            }
        } catch (err) {
            console.log('Failed to fetch routed geometry, using straight lines:', err)
        }

        // Fallback to straight lines if routing fails
        if (train && mapRef.current) {
            mapRef.current.showRouteForTrain(train.pastRoute, train.futureRoute)
            mapRef.current.dimBackground(true, tripId)
        }
    }, [activeTrains, lockedTrain])

    // Handle departure board click - fetch and show route even if no active train
    const handleDepartureClick = useCallback(async (line: string, direction: string, plannedTime?: string) => {
        // Find matching train if one exists
        const train = activeTrains.find(t => t.line === line && t.direction === direction)

        // If clicking same departure, unlock
        if (lockedTrain?.line === line && lockedTrain?.direction === direction && lockedTrain?.plannedTime === plannedTime) {
            setLockedTrain(null)
            if (mapRef.current) {
                mapRef.current.hideRoute()
                mapRef.current.dimBackground(false)
            }
            return
        }

        // Lock this departure (use tripId if train exists, or generate a key)
        const tripId = train?.tripId || `${line}|${direction}`
        setLockedTrain({ tripId, line, direction, plannedTime })

        // Fetch routed geometry
        try {
            const response = await fetch(`/api/train-route/${encodeURIComponent(line)}/${encodeURIComponent(direction)}`)
            const data = await response.json()

            if (data.geometry && data.geometry.length >= 2 && mapRef.current) {
                mapRef.current.showRoutedGeometry(data.geometry, train ? {
                    position: train.position,
                    line: train.line,
                    direction: train.direction
                } : undefined)
                mapRef.current.dimBackground(true, tripId)
                return
            }
        } catch (err) {
            console.log('Failed to fetch routed geometry:', err)
        }

        // Fallback to straight lines if routing fails and train exists
        if (train && mapRef.current) {
            mapRef.current.showRouteForTrain(train.pastRoute, train.futureRoute)
            mapRef.current.dimBackground(true, tripId)
        }
    }, [activeTrains, lockedTrain])

    // Update markers when active trains change
    useEffect(() => {
        console.log('[App] Active trains changed, count:', activeTrains.length)
        console.log('[App] mapRef.current exists:', !!mapRef.current)
        if (mapRef.current && activeTrains.length > 0) {
            console.log('[App] Adding train markers to map')
            mapRef.current.addTrainMarkers(activeTrains, handleTrainClick)
        } else if (mapRef.current && activeTrains.length === 0) {
            console.log('[App] No active trains, clearing markers')
            mapRef.current.clearTrainLayers()
        }
    }, [activeTrains, handleTrainClick])

    return (
        <>
            <Map
                ref={mapRef}
                darkMode={darkMode}
                mapType={mapType}
                onStationSelect={handleStationSelect}
                showAllStations={showAllStations}
                showConstructionSites={showConstructionSites}
            />
            <TopBar stationName={selectedStation?.name || (safeStatus.allServicesReady ? 'Select a Station' : 'Waiting for services...')} darkMode={darkMode} />
            <DarkModeToggle darkMode={darkMode} onToggle={() => setDarkMode(!darkMode)} />
            <MapTypeToggle mapType={mapType} darkMode={darkMode} onToggle={() => setMapType(m => m === 'street' ? 'railway' : 'street')} />

            {/* Desktop: Filters panel */}
            {!isMobile && (
                <Filters
                    onStationSelect={handleStationSelect}
                    stationsReady={safeStatus.stationIndex?.ready || false}
                    darkMode={darkMode}
                    showAllStations={showAllStations}
                    onToggleStations={setShowAllStations}
                    showConstruction={showConstructionSites}
                    onToggleConstruction={setShowConstructionSites}
                />
            )}

            {/* Mobile: Integrated Header */}
            {isMobile && (
                <div className="mobile-header">
                    <div className="mobile-header-top">
                        <h1 className="mobile-header-title">Transport Tracker</h1>
                        <div className="mobile-header-controls">
                            <DarkModeToggle darkMode={darkMode} onToggle={() => setDarkMode(!darkMode)} />
                            <MapTypeToggle mapType={mapType} darkMode={darkMode} onToggle={() => setMapType(m => m === 'street' ? 'railway' : 'street')} />
                        </div>
                    </div>
                    <div className="mobile-search-bar">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={darkMode ? '#9ca3af' : '#6b7280'} strokeWidth="2">
                            <circle cx="11" cy="11" r="8" />
                            <path d="m21 21-4.35-4.35" />
                        </svg>
                        <input
                            type="text"
                            className="mobile-search-input"
                            placeholder="Search stations..."
                            value={mobileSearchQuery}
                            onChange={(e) => setMobileSearchQuery(e.target.value)}
                        />
                        {mobileSearchQuery && (
                            <button
                                onClick={() => setMobileSearchQuery('')}
                                style={{ background: 'transparent', border: 'none', padding: 4, cursor: 'pointer', display: 'flex' }}
                            >
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={darkMode ? '#9ca3af' : '#6b7280'} strokeWidth="2">
                                    <circle cx="12" cy="12" r="10" />
                                    <path d="m15 9-6 6m0-6 6 6" />
                                </svg>
                            </button>
                        )}
                    </div>
                </div>
            )}

            {/* Mobile: Search Results */}
            {isMobile && mobileSearchResults.length > 0 && (
                <div className="mobile-search-results">
                    {mobileSearchResults.map((station, idx) => (
                        <div
                            key={idx}
                            className="mobile-search-result-item"
                            onClick={() => {
                                handleStationSelect(station)
                                setMobileSearchQuery('')
                                setMobileSearchResults([])
                                setSheetPosition('full')
                            }}
                            style={{ color: darkMode ? '#f3f4f6' : '#111827' }}
                        >
                            {station.name}
                        </div>
                    ))}
                </div>
            )}

            {/* Mobile: Bottom Sheet for Departures */}
            {isMobile && selectedStation && (
                <>
                    <div
                        className={`sheet-backdrop ${selectedStation ? 'visible' : ''}`}
                        onClick={() => setSelectedStation(null)}
                    />
                    <div
                        className={`mobile-bottom-sheet ${sheetPosition}`}
                        onTouchStart={(e) => {
                            const touch = e.touches[0]
                            const startY = touch.clientY
                            const startTime = Date.now()
                            let currentY = startY

                            const handleTouchMove = (e: TouchEvent) => {
                                currentY = e.touches[0].clientY
                                const deltaY = currentY - startY

                                // Only allow dragging down from full, or up from peek
                                if ((sheetPosition === 'full' && deltaY > 0) ||
                                    (sheetPosition === 'peek' && deltaY < 0) ||
                                    sheetPosition === 'half') {
                                    e.preventDefault()
                                }
                            }

                            const handleTouchEnd = () => {
                                const deltaY = currentY - startY
                                const deltaTime = Date.now() - startTime
                                const velocity = deltaY / deltaTime

                                // Velocity-based snapping
                                if (Math.abs(velocity) > 0.5) {
                                    if (velocity > 0) {
                                        // Swiped down
                                        setSheetPosition(sheetPosition === 'full' ? 'peek' : 'peek')
                                    } else {
                                        // Swiped up
                                        setSheetPosition(sheetPosition === 'peek' ? 'full' : 'full')
                                    }
                                } else {
                                    // Distance-based snapping
                                    if (Math.abs(deltaY) > 50) {
                                        if (deltaY > 0 && sheetPosition === 'full') {
                                            setSheetPosition('peek')
                                        } else if (deltaY < 0 && sheetPosition === 'peek') {
                                            setSheetPosition('full')
                                        }
                                    }
                                }

                                document.removeEventListener('touchmove', handleTouchMove)
                                document.removeEventListener('touchend', handleTouchEnd)
                            }

                            document.addEventListener('touchmove', handleTouchMove, { passive: false })
                            document.addEventListener('touchend', handleTouchEnd)
                        }}
                    >
                        <div
                            className="sheet-handle"
                            onClick={() => {
                                if (sheetPosition === 'peek') setSheetPosition('full')
                                else if (sheetPosition === 'full') setSheetPosition('peek')
                            }}
                        />
                        <div className="sheet-header">
                            <h3 className="sheet-title">{selectedStation.name}</h3>
                        </div>
                        <div className="sheet-content">
                            {view === 'departures' && safeStatus.allServicesReady ? (
                                <Departures
                                    departures={departures}
                                    selectedStation={selectedStation}
                                    loading={loading}
                                    hasMore={hasMore}
                                    loadingMore={loadingMore}
                                    onLoadMore={() => hasMore && !loadingMore && loadDepartures(selectedStation, offset, true)}
                                    darkMode={darkMode}
                                    onDepartureHover={handleDepartureHover}
                                    onDepartureLeave={handleDepartureLeave}
                                    onDepartureClick={(line, direction, plannedTime) => {
                                        handleDepartureClick(line, direction, plannedTime)
                                        setSheetPosition('peek') // Minimize sheet when departure is clicked
                                    }}
                                    lockedDeparture={lockedTrain ? { line: lockedTrain.line, direction: lockedTrain.direction, plannedTime: lockedTrain.plannedTime } : null}
                                />
                            ) : (
                                <ServiceStatus darkMode={darkMode} status={safeStatus} />
                            )}
                        </div>
                    </div>
                </>
            )}

            {/* Desktop: Departures/Status panel */}
            {!isMobile && (
                <div className="panel" style={{ right: '16px', top: '50%', transform: 'translateY(-50%)', width: '384px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                        <h2 style={{ margin: 0 }}>{view === 'departures' ? 'Departures' : 'System Status'}</h2>
                        <button
                            onClick={() => setView(v => v === 'departures' ? 'status' : 'departures')}
                            style={{
                                padding: '6px 12px',
                                fontSize: '12px',
                                fontWeight: 500,
                                color: darkMode ? '#e5e7eb' : '#374151',
                                background: darkMode ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.05)',
                                border: `1px solid ${darkMode ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.1)'}`,
                                borderRadius: '6px',
                                cursor: 'pointer',
                            }}
                        >
                            {view === 'departures' ? 'Status' : 'Departures'}
                        </button>
                    </div>
                    <div style={{ maxHeight: 'calc(85vh - 100px)', overflowY: 'auto' }}>
                        {view === 'departures' && safeStatus.allServicesReady && selectedStation ? (
                            <Departures
                                departures={departures}
                                selectedStation={selectedStation}
                                loading={loading}
                                hasMore={hasMore}
                                loadingMore={loadingMore}
                                onLoadMore={() => hasMore && !loadingMore && loadDepartures(selectedStation, offset, true)}
                                darkMode={darkMode}
                                onDepartureHover={handleDepartureHover}
                                onDepartureLeave={handleDepartureLeave}
                                onDepartureClick={handleDepartureClick}
                                lockedDeparture={lockedTrain ? { line: lockedTrain.line, direction: lockedTrain.direction, plannedTime: lockedTrain.plannedTime } : null}
                            />
                        ) : (
                            <ServiceStatus darkMode={darkMode} status={safeStatus} />
                        )}
                    </div>
                </div>
            )}
        </>
    )
}
