import { useState, useEffect, useRef, useCallback } from 'react'
import { useQuery } from '@tanstack/react-query'
import Map from './components/Map'
import Filters from './components/Filters'
import Departures from './components/Departures'
import ServiceStatus from './components/ServiceStatus'
import RouteView from './components/RouteView'
import TopBar from './components/TopBar'
import DarkModeToggle from './components/DarkModeToggle'
import MapTypeToggle from './components/MapTypeToggle'
import { fetchStatus, fetchDepartures } from './utils/api'
import type { Station, Vehicle, Departure, MapRef } from './types'

export default function App() {
    const [selectedStation, setSelectedStation] = useState<Station | null>(null)
    const [selectedVehicle, setSelectedVehicle] = useState<Vehicle | null>(null)
    const [departures, setDepartures] = useState<Departure[]>([])
    const [departuresLoading, setDeparturesLoading] = useState(false)
    const [departuresProgress, setDeparturesProgress] = useState(0)
    const [departuresOffset, setDeparturesOffset] = useState(0)
    const [hasMoreDepartures, setHasMoreDepartures] = useState(false)
    const [loadingMore, setLoadingMore] = useState(false)
    const [darkMode, setDarkMode] = useState(localStorage.getItem('darkMode') === 'true')
    const [mapType, setMapType] = useState<'street' | 'railway'>((localStorage.getItem('mapType') as 'street' | 'railway') || 'street')
    const [overlayView, setOverlayView] = useState<'departures' | 'status' | 'route'>('status')
    const [userManuallyToggled, setUserManuallyToggled] = useState(false)
    const mapRef = useRef<MapRef | null>(null)
    const progressRef = useRef<ReturnType<typeof setInterval> | null>(null)

    const { data: status = { allServicesReady: false } } = useQuery({
        queryKey: ['status'],
        queryFn: fetchStatus,
        refetchInterval: 3000,
    })

    useEffect(() => {
        document.documentElement.classList.toggle('dark-mode', darkMode)
        localStorage.setItem('darkMode', String(darkMode))
    }, [darkMode])

    useEffect(() => { localStorage.setItem('mapType', mapType) }, [mapType])

    useEffect(() => {
        if (!status.allServicesReady) {
            setOverlayView('status')
            setUserManuallyToggled(false)
        } else if (selectedVehicle) {
            setOverlayView('route')
        } else if (selectedStation && !userManuallyToggled) {
            setOverlayView('departures')
        } else if (!selectedStation && !userManuallyToggled && overlayView !== 'route') {
            setOverlayView('status')
        }
    }, [status.allServicesReady, selectedStation, selectedVehicle, userManuallyToggled, overlayView])

    const loadDepartures = useCallback(async (name: string, stopId?: string, offset = 0, append = false, stopIds?: string[]) => {
        if (!append) {
            setDeparturesLoading(true)
            setDeparturesProgress(0)
            setDepartures([])
            let p = 0
            progressRef.current = setInterval(() => { p = Math.min(p + 10, 90); setDeparturesProgress(p) }, 200)
        } else {
            setLoadingMore(true)
        }

        try {
            const data = await fetchDepartures(name, stopId, 20, offset, stopIds)
            if (append) {
                setDepartures((prev: Departure[]) => [...prev, ...data])
                setDeparturesOffset((prev: number) => prev + data.length)
            } else {
                setDepartures(data)
                setDeparturesOffset(data.length)
                setDeparturesProgress(100)
            }
            setHasMoreDepartures(data.length === 20)
        } catch (e) {
            console.error('Departures error:', e)
        } finally {
            if (!append && progressRef.current) clearInterval(progressRef.current)
            setDeparturesLoading(false)
            setLoadingMore(false)
        }
    }, [])

    const handleStationSelect = useCallback((s: Station) => {
        if (!s?.name) return
        setSelectedStation(s)
        setSelectedVehicle(null)
        setUserManuallyToggled(false)
        loadDepartures(s.name, s.stopId, 0, false, s.stopIds)
        if (mapRef.current && s.latitude && s.longitude) {
            mapRef.current.setView([s.latitude, s.longitude], 15)
            mapRef.current.addStationMarker(s)
        }
    }, [loadDepartures])

    const handleVehicleSelect = useCallback((v: Vehicle) => {
        setSelectedVehicle(v)
        setOverlayView('route')
    }, [])

    useEffect(() => () => { if (progressRef.current) clearInterval(progressRef.current) }, [])

    return (
        <>
            <Map ref={mapRef} darkMode={darkMode} mapType={mapType} onStationSelect={handleStationSelect} onVehicleSelect={handleVehicleSelect} />
            <TopBar stationName={selectedStation?.name || (status.allServicesReady ? 'Select a Station' : 'Waiting for services...')} darkMode={darkMode} />
            <DarkModeToggle darkMode={darkMode} onToggle={() => setDarkMode(!darkMode)} />
            <MapTypeToggle mapType={mapType} darkMode={darkMode} onToggle={() => setMapType(m => m === 'street' ? 'railway' : 'street')} />
            <Filters onStationSelect={handleStationSelect} servicesReady={status.allServicesReady} darkMode={darkMode} />

            <div className="panel" style={{ right: '16px', top: '50%', transform: 'translateY(-50%)', width: '384px' }} data-dark={darkMode}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', position: 'relative' }}>
                    <h2 style={{ margin: 0 }}>
                        {overlayView === 'departures' ? 'Departures' : overlayView === 'route' ? 'Route Details' : 'System Status'}
                    </h2>
                    {overlayView !== 'route' && (
                        <button
                            onClick={() => {
                                setUserManuallyToggled(true)
                                setOverlayView(overlayView === 'departures' ? 'status' : 'departures')
                            }}
                            style={{
                                position: 'absolute',
                                top: 0,
                                right: 0,
                                padding: '6px 12px',
                                fontSize: '12px',
                                fontWeight: 500,
                                color: darkMode ? '#e5e7eb' : '#374151',
                                background: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.05)',
                                border: `1px solid ${darkMode ? 'rgba(255, 255, 255, 0.2)' : 'rgba(0, 0, 0, 0.1)'}`,
                                borderRadius: '6px',
                                cursor: 'pointer',
                                transition: 'all 0.2s',
                            }}
                            onMouseEnter={(e) => {
                                (e.target as HTMLButtonElement).style.background = darkMode ? 'rgba(255, 255, 255, 0.2)' : 'rgba(0, 0, 0, 0.1)'
                            }}
                            onMouseLeave={(e) => {
                                (e.target as HTMLButtonElement).style.background = darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.05)'
                            }}
                        >
                            {overlayView === 'departures' ? 'Status' : 'Departures'}
                        </button>
                    )}
                </div>
                <div style={{ maxHeight: 'calc(85vh - 100px)', overflowY: 'auto' }}>
                    {overlayView === 'route' && selectedVehicle ? (
                        <RouteView
                            vehicle={selectedVehicle}
                            darkMode={darkMode}
                            onBack={() => { setSelectedVehicle(null); setOverlayView(selectedStation ? 'departures' : 'status') }}
                        />
                    ) : overlayView === 'departures' && status.allServicesReady && selectedStation ? (
                        <Departures
                            departures={departures}
                            selectedStation={selectedStation}
                            loading={departuresLoading}
                            progress={departuresProgress}
                            hasMore={hasMoreDepartures}
                            loadingMore={loadingMore}
                            onLoadMore={() => hasMoreDepartures && !loadingMore && loadDepartures(selectedStation.name, selectedStation.stopId, departuresOffset, true, selectedStation.stopIds)}
                            darkMode={darkMode}
                        />
                    ) : (
                        <ServiceStatus darkMode={darkMode} status={status} />
                    )}
                </div>
            </div>
        </>
    )
}
