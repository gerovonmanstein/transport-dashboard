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
    const [selectedStation, setSelectedStation] = useState<Station | null>(null)
    const [departures, setDepartures] = useState<Departure[]>([])
    const [loading, setLoading] = useState(false)
    const [offset, setOffset] = useState(0)
    const [hasMore, setHasMore] = useState(false)
    const [loadingMore, setLoadingMore] = useState(false)
    const [darkMode, setDarkMode] = useState(localStorage.getItem('darkMode') === 'true')
    const [mapType, setMapType] = useState<'street' | 'railway'>((localStorage.getItem('mapType') as 'street' | 'railway') || 'street')
    const [view, setView] = useState<'departures' | 'status'>('status')
    const [activeTrains, setActiveTrains] = useState<ActiveTrain[]>([])
    const [lockedDeparture, setLockedDeparture] = useState<{ line: string; direction: string } | null>(null)
    const mapRef = useRef<MapRef | null>(null)

    const { status } = useStatusWebSocket()
    const safeStatus = status ?? { allServicesReady: false }

    useEffect(() => {
        document.documentElement.classList.toggle('dark-mode', darkMode)
        localStorage.setItem('darkMode', String(darkMode))
    }, [darkMode])

    useEffect(() => { localStorage.setItem('mapType', mapType) }, [mapType])

    useEffect(() => {
        if (!safeStatus.allServicesReady) setView('status')
        else if (selectedStation) setView('departures')
    }, [safeStatus.allServicesReady, selectedStation])

    // Fetch active trains and update map
    const loadActiveTrains = useCallback(async (stationId?: string) => {
        try {
            const params = stationId ? `?stationId=${stationId}` : ''
            const response = await fetch(`/api/active-trains${params}`)
            if (response.ok) {
                const trains: ActiveTrain[] = await response.json()
                setActiveTrains(trains)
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

    // Show route on hover over a departure (only if not showing locked route)
    const handleDepartureHover = useCallback((line: string, direction: string) => {
        // If there's a locked departure, don't change the route on hover
        if (lockedDeparture) return

        const train = activeTrains.find(t => t.line === line && t.direction === direction)
        if (train && mapRef.current) {
            mapRef.current.showRouteForTrain(train.pastRoute, train.futureRoute)
            mapRef.current.dimBackground(true, { line, direction })
        }
    }, [activeTrains, lockedDeparture])

    // Hide route when leaving a departure (only if no locked route)
    const handleDepartureLeave = useCallback(() => {
        if (lockedDeparture) return

        if (mapRef.current) {
            mapRef.current.hideRoute()
            mapRef.current.dimBackground(false)
        }
    }, [lockedDeparture])

    // Click to lock/unlock a route
    const handleDepartureClick = useCallback(async (line: string, direction: string) => {
        // If clicking the same departure, unlock it
        if (lockedDeparture?.line === line && lockedDeparture?.direction === direction) {
            setLockedDeparture(null)
            if (mapRef.current) {
                mapRef.current.hideRoute()
                mapRef.current.dimBackground(false)
            }
            return
        }

        // Lock this departure
        setLockedDeparture({ line, direction })

        // Find train for position logic
        const train = activeTrains.find(t => t.line === line && t.direction === direction)

        // Fetch routed geometry from OSRM
        try {
            const response = await fetch(`/api/train-route/${encodeURIComponent(line)}/${encodeURIComponent(direction)}`)
            const data = await response.json()

            if (data.geometry && data.geometry.length >= 2 && mapRef.current) {
                mapRef.current.showRoutedGeometry(data.geometry, train ? {
                    position: train.position,
                    line: train.line,
                    direction: train.direction
                } : undefined)
                mapRef.current.dimBackground(true, { line, direction })
                return
            }
        } catch (err) {
            console.log('Failed to fetch routed geometry, using straight lines:', err)
        }

        // Fallback to straight lines if OSRM fails
        if (train && mapRef.current) {
            mapRef.current.showRouteForTrain(train.pastRoute, train.futureRoute)
            mapRef.current.dimBackground(true, { line, direction })
        }
    }, [activeTrains, lockedDeparture])

    // Update markers when active trains change
    useEffect(() => {
        if (mapRef.current && activeTrains.length > 0) {
            mapRef.current.addTrainMarkers(activeTrains, handleDepartureClick)
        }
    }, [activeTrains, handleDepartureClick])

    return (
        <>
            <Map ref={mapRef} darkMode={darkMode} mapType={mapType} onStationSelect={handleStationSelect} />
            <TopBar stationName={selectedStation?.name || (safeStatus.allServicesReady ? 'Select a Station' : 'Waiting for services...')} darkMode={darkMode} />
            <DarkModeToggle darkMode={darkMode} onToggle={() => setDarkMode(!darkMode)} />
            <MapTypeToggle mapType={mapType} darkMode={darkMode} onToggle={() => setMapType(m => m === 'street' ? 'railway' : 'street')} />
            <Filters onStationSelect={handleStationSelect} servicesReady={safeStatus.allServicesReady} darkMode={darkMode} />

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
                            lockedDeparture={lockedDeparture}
                        />
                    ) : (
                        <ServiceStatus darkMode={darkMode} status={safeStatus} />
                    )}
                </div>
            </div>
        </>
    )
}
