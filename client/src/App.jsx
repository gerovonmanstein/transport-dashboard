import { useState, useEffect, useRef, useCallback } from 'react'
import Map from './components/Map'
import Filters from './components/Filters'
import Departures from './components/Departures'
import ServiceStatus from './components/ServiceStatus'
import RouteView from './components/RouteView'
import TopBar from './components/TopBar'
import DarkModeToggle from './components/DarkModeToggle'
import MapTypeToggle from './components/MapTypeToggle'
import { API_BASE_URL } from './utils/api'

function App() {
  const [selectedStation, setSelectedStation] = useState(null)
  const [selectedVehicle, setSelectedVehicle] = useState(null)
  const [departures, setDepartures] = useState([])
  const [filteredDepartures, setFilteredDepartures] = useState([])
  const [departuresLoading, setDeparturesLoading] = useState(false)
  const [departuresProgress, setDeparturesProgress] = useState(0)
  const [departuresOffset, setDeparturesOffset] = useState(0)
  const [hasMoreDepartures, setHasMoreDepartures] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [status, setStatus] = useState({ allServicesReady: false })
  const [darkMode, setDarkMode] = useState(localStorage.getItem('darkMode') === 'true')
  const [mapType, setMapType] = useState(localStorage.getItem('mapType') || 'street') // 'street' or 'railway'
  const [overlayView, setOverlayView] = useState('status') // 'departures', 'status', or 'route'
  const [userManuallyToggled, setUserManuallyToggled] = useState(false)
  const [timeRangeFilter, setTimeRangeFilter] = useState('1h')
  const mapRef = useRef(null)
  const progressIntervalRef = useRef(null)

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
      setOverlayView('status')
      setUserManuallyToggled(false)
    } else if (selectedVehicle) {
      setOverlayView('route')
    } else if (selectedStation && !userManuallyToggled) {
      setOverlayView('departures')
    } else if (!selectedStation && !userManuallyToggled && overlayView !== 'route') {
      setOverlayView('status')
    }
  }, [status.allServicesReady, selectedStation, selectedVehicle, userManuallyToggled])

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
    if (!station || !station.name) {
      console.error('Invalid station selected:', station)
      return
    }
    setSelectedStation(station)
    setSelectedVehicle(null) // Deselect vehicle when selecting station
    setUserManuallyToggled(false)
    loadDepartures(station.name, station.stopId)
    if (mapRef.current && station.latitude && station.longitude) {
      mapRef.current.setView([station.latitude, station.longitude], 15)
      mapRef.current.addStationMarker(station)
    }
  }

  const handleVehicleSelect = (vehicle) => {
    setSelectedVehicle(vehicle)
    setOverlayView('route')
    // We don't automatically clear selectedStation here, allowing user to go back easily?
    // Actually simpler to allow swapping.
  }

  const loadDepartures = async (stationName, stopId, offset = 0, append = false) => {
    if (!append) {
      setDeparturesLoading(true)
      setDeparturesProgress(0)
      setDepartures([])
      setDeparturesOffset(0)
      setHasMoreDepartures(false)
    } else {
      setLoadingMore(true)
    }

    // Clear any existing progress interval
    if (progressIntervalRef.current) {
      clearInterval(progressIntervalRef.current)
    }

    const progressKey = stopId || stationName
    const limit = 10 // Load 10 entries at a time

    // Start polling for progress (only for initial load)
    if (!append) {
      progressIntervalRef.current = setInterval(async () => {
        try {
          const progressRes = await fetch(`${API_BASE_URL}/departures/progress?key=${encodeURIComponent(progressKey)}`)
          if (progressRes.ok) {
            const progressData = await progressRes.json()
            setDeparturesProgress(progressData.progress || 0)
            if (!progressData.loading && progressIntervalRef.current) {
              clearInterval(progressIntervalRef.current)
              progressIntervalRef.current = null
            }
          }
        } catch (e) {
          // Ignore progress polling errors
        }
      }, 200) // Poll every 200ms
    }

    try {
      let url = `${API_BASE_URL}/departures?station=${encodeURIComponent(stationName)}&limit=${limit}&offset=${offset}`
      if (stopId) {
        url += `&stopId=${encodeURIComponent(stopId)}`
      }
      const res = await fetch(url)
      if (res.ok) {
        const data = await res.json()
        if (append) {
          setDepartures(prev => [...prev, ...data])
          setDeparturesOffset(prev => prev + data.length)
        } else {
          setDepartures(data)
          setDeparturesOffset(data.length)
        }
        // Check if there might be more results
        setHasMoreDepartures(data.length === limit)
        if (!append) {
          setDeparturesProgress(100)
        }
        // Filters will be applied via useEffect when departures state updates
      } else {
        console.error('Failed to load departures:', res.status)
        if (!append) {
          setDepartures([])
        }
      }
    } catch (error) {
      console.error('Error loading departures:', error)
      if (!append) {
        setDepartures([])
      }
    } finally {
      if (!append) {
        setDeparturesLoading(false)
        if (progressIntervalRef.current) {
          clearInterval(progressIntervalRef.current)
          progressIntervalRef.current = null
        }
      } else {
        setLoadingMore(false)
      }
    }
  }

  const loadMoreDepartures = () => {
    if (selectedStation && hasMoreDepartures && !loadingMore) {
      loadDepartures(selectedStation.name, selectedStation.stopId, departuresOffset, true)
    }
  }

  // Apply filters function
  const applyFilters = useCallback((departuresToFilter, timeRange) => {
    let filtered = [...departuresToFilter]

    setFilteredDepartures(filtered)
  }, [])

  // Apply filters immediately when filter values or departures change
  useEffect(() => {
    if (departures.length > 0) {
      applyFilters(departures, timeRangeFilter)
    } else {
      setFilteredDepartures([])
    }
  }, [departures, timeRangeFilter, applyFilters])

  // Handle filter apply button
  const handleApplyFilters = () => {
    if (selectedStation) {
      // Reload departures with current filters
      loadDepartures(selectedStation.name, selectedStation.stopId)
    } else if (departures.length > 0) {
      // Just reapply filters to existing departures
      applyFilters(departures, timeRangeFilter)
    }
  }

  // Cleanup interval on unmount
  useEffect(() => {
    return () => {
      if (progressIntervalRef.current) {
        clearInterval(progressIntervalRef.current)
      }
    }
  }, [])

  return (
    <>
      <Map
        ref={mapRef}
        darkMode={darkMode}
        mapType={mapType}
        onStationSelect={handleStationSelect}
        onVehicleSelect={handleVehicleSelect}
      />
      <TopBar
        stationName={selectedStation?.name || (status.allServicesReady ? 'Select a Station' : 'Waiting for services...')}
        darkMode={darkMode}
      />
      <DarkModeToggle darkMode={darkMode} onToggle={() => setDarkMode(!darkMode)} />
      <MapTypeToggle mapType={mapType} darkMode={darkMode} onToggle={() => setMapType(mapType === 'street' ? 'railway' : 'street')} />
      <Filters
        onStationSelect={handleStationSelect}
        servicesReady={status.allServicesReady}
        darkMode={darkMode}
        timeRange={timeRangeFilter}
        onTimeRangeChange={setTimeRangeFilter}
        onApply={handleApplyFilters}
      />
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
                e.target.style.background = darkMode ? 'rgba(255, 255, 255, 0.2)' : 'rgba(0, 0, 0, 0.1)'
              }}
              onMouseLeave={(e) => {
                e.target.style.background = darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.05)'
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
              onBack={() => {
                setSelectedVehicle(null);
                setOverlayView(selectedStation ? 'departures' : 'status');
              }}
            />
          ) : overlayView === 'departures' && status.allServicesReady && selectedStation ? (
            <Departures
              departures={filteredDepartures}
              selectedStation={selectedStation}
              loading={departuresLoading}
              progress={departuresProgress}
              hasMore={hasMoreDepartures}
              loadingMore={loadingMore}
              onLoadMore={loadMoreDepartures}
            />
          ) : (
            <ServiceStatus darkMode={darkMode} status={status} />
          )}
        </div>
      </div>
    </>
  )
}

export default App

