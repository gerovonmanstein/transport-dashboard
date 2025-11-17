import { useState, useEffect, useRef } from 'react'
import Map from './components/Map'
import Filters from './components/Filters'
import Departures from './components/Departures'
import ServiceStatus from './components/ServiceStatus'
import TopBar from './components/TopBar'
import DarkModeToggle from './components/DarkModeToggle'
import MapTypeToggle from './components/MapTypeToggle'
import { API_BASE_URL } from './utils/api'

function App() {
  const [selectedStation, setSelectedStation] = useState(null)
  const [departures, setDepartures] = useState([])
  const [status, setStatus] = useState({ allServicesReady: false })
  const [darkMode, setDarkMode] = useState(localStorage.getItem('darkMode') === 'true')
  const [mapType, setMapType] = useState(localStorage.getItem('mapType') || 'street') // 'street' or 'railway'
  const [overlayView, setOverlayView] = useState('status') // 'departures' or 'status'
  const [userManuallyToggled, setUserManuallyToggled] = useState(false)
  const mapRef = useRef(null)

  useEffect(() => {
    document.documentElement.classList.toggle('dark-mode', darkMode)
    localStorage.setItem('darkMode', darkMode.toString())
  }, [darkMode])

  useEffect(() => {
    localStorage.setItem('mapType', mapType)
  }, [mapType])

  useEffect(() => {
    checkServerHealth()
    const interval = setInterval(checkServerHealth, 3000)
    return () => clearInterval(interval)
  }, [])

  // Auto-switch view based on service status and station selection
  useEffect(() => {
    if (!status.allServicesReady) {
      // If services aren't ready, always show status (override manual toggle)
      setOverlayView('status')
      setUserManuallyToggled(false)
    } else if (!userManuallyToggled) {
      // If services are ready (filters unlocked) or station is selected, show departures (unless user manually toggled)
      setOverlayView('departures')
    }
  }, [status.allServicesReady, selectedStation, userManuallyToggled])

  const checkServerHealth = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/status`)
      if (res.ok) {
        const data = await res.json()
        setStatus(data)
      }
    } catch (error) {
      console.error('Health check failed:', error)
    }
  }

  const handleStationSelect = (station) => {
    setSelectedStation(station)
    loadDepartures(station.name, station.stopId)
    if (mapRef.current && station.latitude && station.longitude) {
      mapRef.current.setView([station.latitude, station.longitude], 15)
      mapRef.current.addStationMarker(station)
    }
  }

  const loadDepartures = async (stationName, stopId) => {
    try {
      let url = `${API_BASE_URL}/departures?station=${encodeURIComponent(stationName)}`
      if (stopId) {
        url += `&stopId=${encodeURIComponent(stopId)}`
      }
      const res = await fetch(url)
      if (res.ok) {
        const data = await res.json()
        setDepartures(data)
      } else {
        console.error('Failed to load departures:', res.status)
        setDepartures([])
      }
    } catch (error) {
      console.error('Error loading departures:', error)
      setDepartures([])
    }
  }

  return (
    <>
      <Map ref={mapRef} darkMode={darkMode} mapType={mapType} onStationSelect={handleStationSelect} />
      <TopBar stationName={selectedStation?.name || 'Select a Station'} darkMode={darkMode} />
      <DarkModeToggle darkMode={darkMode} onToggle={() => setDarkMode(!darkMode)} />
      <MapTypeToggle mapType={mapType} darkMode={darkMode} onToggle={() => setMapType(mapType === 'street' ? 'railway' : 'street')} />
      <Filters 
        onStationSelect={handleStationSelect}
        servicesReady={status.allServicesReady}
        darkMode={darkMode}
      />
      <div className="panel" style={{ right: '16px', top: '50%', transform: 'translateY(-50%)', width: '384px' }} data-dark={darkMode}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', position: 'relative' }}>
          <h2 style={{ margin: 0 }}>{overlayView === 'departures' ? 'Departures' : 'System Status'}</h2>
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
              e.target.style.background = darkMode ? 'rgba(255, 255, 255, 0.2)' : 'rgba(0, 0, 0, 0.1)'
            }}
            onMouseLeave={(e) => {
              e.target.style.background = darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.05)'
            }}
          >
            {overlayView === 'departures' ? 'Status' : 'Departures'}
          </button>
        </div>
        <div style={{ maxHeight: 'calc(85vh - 100px)', overflowY: 'auto' }}>
          {overlayView === 'departures' && status.allServicesReady ? (
            <Departures departures={departures} selectedStation={selectedStation} />
          ) : (
            <ServiceStatus darkMode={darkMode} status={status} />
          )}
        </div>
      </div>
    </>
  )
}

export default App

