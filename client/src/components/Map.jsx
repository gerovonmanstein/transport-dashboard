import { useEffect, useImperativeHandle, forwardRef, useRef } from 'react'
import L from 'leaflet'
import { fetchRealtimeVehicles } from '../utils/api'

const Map = forwardRef(({ darkMode, mapType, onStationSelect, onVehicleSelect }, ref) => {
  const mapRef = useRef(null)
  const markersRef = useRef([])
  const vehicleMarkersRef = useRef([])
  const updateIntervalRef = useRef(null)
  const baseLayerRef = useRef(null)
  const railwayLayerRef = useRef(null)

  const updateZoomControls = () => {
    const zoomControls = document.querySelector('.leaflet-control-zoom')
    if (!zoomControls) return
    if (darkMode) {
      zoomControls.style.background = 'rgba(17, 24, 39, 0.95)'
      zoomControls.style.border = '1px solid rgba(75, 85, 99, 0.5)'
      zoomControls.querySelectorAll('a').forEach(btn => {
        btn.style.backgroundColor = 'rgba(31, 41, 55, 0.9)'
        btn.style.color = '#f3f4f6'
        btn.style.border = '1px solid rgba(75, 85, 99, 0.5)'
      })
    }
  }

  useImperativeHandle(ref, () => ({
    setView: (center, zoom) => mapRef.current?.setView(center, zoom),
    addStationMarker: (station) => {
      if (!mapRef.current) return
      markersRef.current.forEach(m => mapRef.current.removeLayer(m))
      markersRef.current = []
      const icon = L.icon({
        iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-red.png',
        iconSize: [30, 48],
        iconAnchor: [15, 48]
      })
      const marker = L.marker([station.latitude, station.longitude], { icon })
        .addTo(mapRef.current)
        .bindPopup(`<strong>📍 ${station.name}</strong>`)
      markersRef.current.push(marker)
    }
  }))

  useEffect(() => {
    if (!mapRef.current) {
      const mapElement = document.getElementById('map')
      if (!mapElement) return
      mapRef.current = L.map('map', { zoomControl: false }).setView([52.5200, 13.4050], 10)
      L.control.zoom({ position: 'bottomright' }).addTo(mapRef.current)
      updateMapLayers()
      setTimeout(updateZoomControls, 100)
    }
    return () => {
      if (updateIntervalRef.current) clearInterval(updateIntervalRef.current)
      if (mapRef.current) {
        mapRef.current.remove()
        mapRef.current = null
      }
    }
  }, [])

  const updateMapLayers = () => {
    if (!mapRef.current) return

    // Remove existing layers
    if (baseLayerRef.current) {
      mapRef.current.removeLayer(baseLayerRef.current)
      baseLayerRef.current = null
    }
    if (railwayLayerRef.current) {
      mapRef.current.removeLayer(railwayLayerRef.current)
      railwayLayerRef.current = null
    }

    // Determine base tile layer based on map type and dark mode
    let baseTileUrl
    let baseAttribution

    if (mapType === 'railway') {
      // OpenRailwayMap - always use standard tiles
      baseTileUrl = 'https://{s}.tiles.openrailwaymap.org/standard/{z}/{x}/{y}.png'
      baseAttribution = '© OpenRailwayMap contributors'

      // In dark mode, add a dark base layer underneath for better contrast
      if (darkMode) {
        // Add dark base layer first (lower z-index)
        const darkBase = L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
          attribution: '© OpenStreetMap contributors',
          maxZoom: 19,
          opacity: 0.6
        })
        darkBase.addTo(mapRef.current)
        railwayLayerRef.current = darkBase
      }
    } else {
      // OpenStreetMap - use CartoDB Voyager for both light and dark mode
      // Light mode: Voyager with labels
      // Dark mode: Voyager with labels (same base, but we'll adjust with CSS filter)
      baseTileUrl = 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png'
      baseAttribution = '© OpenStreetMap contributors'

      // In dark mode, add railway overlay for train line visibility
      if (darkMode) {
        railwayLayerRef.current = L.tileLayer('https://{s}.tiles.openrailwaymap.org/standard/{z}/{x}/{y}.png', {
          attribution: '© OpenRailwayMap contributors',
          maxZoom: 19,
          opacity: 0.7
        })
        railwayLayerRef.current.addTo(mapRef.current)
      }
    }

    // Add base layer
    baseLayerRef.current = L.tileLayer(baseTileUrl, {
      attribution: baseAttribution,
      maxZoom: 19
    })
    baseLayerRef.current.addTo(mapRef.current)
  }

  useEffect(() => {
    if (!mapRef.current) return
    updateMapLayers()
    setTimeout(updateZoomControls, 100)
  }, [darkMode, mapType])

  useEffect(() => {
    const updateVehicles = async () => {
      try {
        const vehicles = await fetchRealtimeVehicles()
        const moving = vehicles.filter(v =>
          v.latitude && v.longitude &&
          v.currentStatus !== 'STOPPED_AT' &&
          v.currentStatus !== 'INCOMING_AT'
        )

        vehicleMarkersRef.current.forEach(m => mapRef.current?.removeLayer(m))
        vehicleMarkersRef.current = []

        moving.slice(0, 100).forEach(vehicle => {
          const color = getVehicleColor(vehicle)
          const icon = L.divIcon({
            className: 'vehicle-marker',
            html: `<div style="
              width: 12px; height: 12px; border-radius: 50%;
              background: ${color}; border: 2px solid white;
              box-shadow: 0 2px 8px rgba(0,0,0,0.3);
            "></div>`,
            iconSize: [12, 12],
            iconAnchor: [6, 6]
          })

          const marker = L.marker([vehicle.latitude, vehicle.longitude], { icon })
            .addTo(mapRef.current)
            .on('click', () => {
              if (onVehicleSelect) {
                onVehicleSelect(vehicle)
              }
            })
          // .bindPopup(`<strong>${vehicle.routeId || 'Vehicle'}</strong><br>${vehicle.type || 'Train'}`) // Removed popup in favor of sidebar selection
          vehicleMarkersRef.current.push(marker)
        })
      } catch (error) {
        console.warn('Error loading vehicles:', error)
      }
    }

    updateVehicles()
    updateIntervalRef.current = setInterval(updateVehicles, 10000)

    return () => {
      if (updateIntervalRef.current) clearInterval(updateIntervalRef.current)
    }
  }, [])

  return <div id="map" className="fullscreen-map" />
})

const getVehicleColor = (vehicle) => {
  const route = (vehicle.routeId || '').toLowerCase()
  const type = (vehicle.type || '').toLowerCase()

  if (route.includes('ice') || route.includes('ic') || route.includes('ec')) return '#e74c3c'
  if (route.startsWith('re') || route.startsWith('rb')) return '#f39c12'
  if (route.startsWith('s') || type.includes('subway')) return '#27ae60'
  if (type.includes('bus')) return '#3498db'
  return '#3498db'
}

export default Map

