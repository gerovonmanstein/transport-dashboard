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
      {status.allServicesReady ? (
        <Departures departures={departures} selectedStation={selectedStation} />
      ) : (
        <ServiceStatus darkMode={darkMode} status={status} />
      )}
    </>
  )
}

export default App

