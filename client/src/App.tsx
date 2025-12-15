import { useState, useEffect, useRef, useCallback } from 'react'
import { useQuery } from '@tanstack/react-query'
import Map from './components/Map'
import Filters from './components/Filters'
import Departures from './components/Departures'
import ServiceStatus from './components/ServiceStatus'
import TopBar from './components/TopBar'
import DarkModeToggle from './components/DarkModeToggle'
import MapTypeToggle from './components/MapTypeToggle'
import { fetchStatus, fetchDepartures } from './utils/api'
import type { Station, Departure, MapRef } from './types'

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
    const mapRef = useRef<MapRef | null>(null)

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
        if (!status.allServicesReady) setView('status')
        else if (selectedStation) setView('departures')
    }, [status.allServicesReady, selectedStation])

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
        if (mapRef.current && s.latitude && s.longitude) {
            mapRef.current.setView([s.latitude, s.longitude], 15)
            mapRef.current.addStationMarker(s)
        }
    }, [loadDepartures])

    return (
        <>
            <Map ref={mapRef} darkMode={darkMode} mapType={mapType} onStationSelect={handleStationSelect} />
            <TopBar stationName={selectedStation?.name || (status.allServicesReady ? 'Select a Station' : 'Waiting for services...')} darkMode={darkMode} />
            <DarkModeToggle darkMode={darkMode} onToggle={() => setDarkMode(!darkMode)} />
            <MapTypeToggle mapType={mapType} darkMode={darkMode} onToggle={() => setMapType(m => m === 'street' ? 'railway' : 'street')} />
            <Filters onStationSelect={handleStationSelect} servicesReady={status.allServicesReady} darkMode={darkMode} />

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
                    {view === 'departures' && status.allServicesReady && selectedStation ? (
                        <Departures
                            departures={departures}
                            selectedStation={selectedStation}
                            loading={loading}
                            hasMore={hasMore}
                            loadingMore={loadingMore}
                            onLoadMore={() => hasMore && !loadingMore && loadDepartures(selectedStation, offset, true)}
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
