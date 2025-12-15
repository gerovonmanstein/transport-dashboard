import { useEffect, useImperativeHandle, forwardRef, useRef } from 'react'
import L from 'leaflet'
import type { Station, MapRef } from '../types'

interface Props {
    darkMode: boolean
    mapType: 'street' | 'railway'
    onStationSelect?: (station: Station) => void
}

// Create a custom red dot icon with white border for ICE stations
const createStationIcon = (isSelected: boolean = false) => {
    const size = isSelected ? 16 : 10
    const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
      <circle cx="${size / 2}" cy="${size / 2}" r="${size / 2 - 1}" fill="#ec0016" stroke="#ffffff" stroke-width="2"/>
    </svg>
  `
    return L.divIcon({
        html: svg,
        className: 'station-marker',
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2]
    })
}

// Selected station icon - larger with shadow
const createSelectedIcon = () => {
    const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="10" fill="#ec0016" stroke="#ffffff" stroke-width="3"/>
      <circle cx="12" cy="12" r="4" fill="#ffffff"/>
    </svg>
  `
    return L.divIcon({
        html: svg,
        className: 'station-marker-selected',
        iconSize: [24, 24],
        iconAnchor: [12, 12]
    })
}

const Map = forwardRef<MapRef, Props>(({ darkMode, mapType, onStationSelect }, ref) => {
    const mapRef = useRef<L.Map | null>(null)
    const stationMarkersRef = useRef<L.Marker[]>([])
    const selectedMarkerRef = useRef<L.Marker | null>(null)
    const baseLayerRef = useRef<L.TileLayer | null>(null)
    const railwayLayerRef = useRef<L.TileLayer | null>(null)
    const stationsLoadedRef = useRef(false)

    // Keep track of latest onStationSelect callback
    const onStationSelectRef = useRef(onStationSelect)
    useEffect(() => { onStationSelectRef.current = onStationSelect }, [onStationSelect])

    useImperativeHandle(ref, () => ({
        setView: (center: [number, number], zoom: number) => mapRef.current?.setView(center, zoom),
        addStationMarker: (station: Station) => {
            if (!mapRef.current || !station.latitude || !station.longitude) return

            // Remove old selected marker
            if (selectedMarkerRef.current) {
                mapRef.current.removeLayer(selectedMarkerRef.current)
            }

            // Add new selected marker
            selectedMarkerRef.current = L.marker([station.latitude, station.longitude], {
                icon: createSelectedIcon(),
                zIndexOffset: 1000
            })
                .addTo(mapRef.current)
                // Add tooltip that shows on hover
                .bindTooltip(station.name, {
                    direction: 'top',
                    offset: [0, -10],
                    opacity: 0.9,
                    className: 'station-tooltip'
                })
        }
    }))

    // Load all stations for map display
    const loadStations = async () => {
        if (!mapRef.current) {
            console.warn('[Map] loadStations called but mapRef is null')
            return
        }
        if (stationsLoadedRef.current) {
            console.log('[Map] Stations already loaded')
            return
        }

        console.log('[Map] Fetching stations...')
        try {
            const response = await fetch('/api/stations')
            if (!response.ok) {
                console.error('[Map] Failed to fetch stations:', response.status, response.statusText)
                return
            }

            const stations: Station[] = await response.json()
            console.log(`[Map] Fetched ${stations.length} stations from API`)

            // Clear existing station markers
            stationMarkersRef.current.forEach(m => mapRef.current?.removeLayer(m))
            stationMarkersRef.current = []

            // Add markers for each station
            let addedCount = 0
            stations.forEach(station => {
                if (!station.latitude || !station.longitude || !mapRef.current) return

                const marker = L.marker([station.latitude, station.longitude], {
                    icon: createStationIcon()
                })

                // Direct click handler instead of popup
                marker.on('click', () => {
                    console.log('[Map] Station clicked:', station.name)
                    if (onStationSelectRef.current) {
                        onStationSelectRef.current(station)
                    }
                })

                // Add tooltip on hover
                marker.bindTooltip(station.name, {
                    direction: 'top',
                    offset: [0, -5],
                    opacity: 0.9,
                    className: 'station-tooltip'
                })

                marker.addTo(mapRef.current)
                stationMarkersRef.current.push(marker)
                addedCount++
            })

            stationsLoadedRef.current = true
            console.log(`[Map] Successfully added ${addedCount} markers to map`)

            // Force a map invalidation to ensure rendering
            mapRef.current.invalidateSize()

        } catch (error) {
            console.error('[Map] Error loading stations:', error)
        }
    }

    // Connect global function for legacy popup support if needed (can be removed later)
    useEffect(() => {
        (window as any).selectStation = (stopId: string, name: string, lat: number, lon: number) => {
            if (onStationSelect) {
                onStationSelect({ stopId, name, latitude: lat, longitude: lon })
            }
        }
        return () => { delete (window as any).selectStation }
    }, [onStationSelect])

    useEffect(() => {
        if (!mapRef.current) {
            console.log('[Map] Initializing Leaflet map...')
            const mapElement = document.getElementById('map')
            if (!mapElement) {
                console.error('[Map] #map element not found!')
                return
            }

            try {
                mapRef.current = L.map('map', { zoomControl: false }).setView([51.1657, 10.4515], 6) // Germany center
                L.control.zoom({ position: 'bottomright' }).addTo(mapRef.current)
                updateMapLayers()
                console.log('[Map] Map initialized')

                // Load stations immediately
                loadStations()
            } catch (err) {
                console.error('[Map] Initialization error:', err)
            }
        }
        return () => {
            if (mapRef.current) {
                console.log('[Map] Cleaning up map instance')
                mapRef.current.remove()
                mapRef.current = null
                stationsLoadedRef.current = false
            }
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    const updateMapLayers = () => {
        if (!mapRef.current) return

        if (baseLayerRef.current) {
            mapRef.current.removeLayer(baseLayerRef.current)
            baseLayerRef.current = null
        }
        if (railwayLayerRef.current) {
            mapRef.current.removeLayer(railwayLayerRef.current)
            railwayLayerRef.current = null
        }

        if (mapType === 'railway') {
            // Railway mode
            if (darkMode) {
                // ORIGINAL WORKING: dark_all at 0.6 opacity as base, then railway overlay
                baseLayerRef.current = L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
                    attribution: '© OpenStreetMap contributors',
                    maxZoom: 19,
                    opacity: 0.6
                })
                baseLayerRef.current.addTo(mapRef.current)
            } else {
                // FIX: Light mode was missing base layer - add voyager
                baseLayerRef.current = L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
                    attribution: '© OpenStreetMap contributors',
                    maxZoom: 19
                })
                baseLayerRef.current.addTo(mapRef.current)
            }
            // Add OpenRailwayMap overlay on top
            railwayLayerRef.current = L.tileLayer('https://{s}.tiles.openrailwaymap.org/standard/{z}/{x}/{y}.png', {
                attribution: '© OpenRailwayMap contributors',
                maxZoom: 19
            })
            railwayLayerRef.current.addTo(mapRef.current)
        } else {
            // Street mode
            if (darkMode) {
                // FIX: Use Stadia Alidade Smooth Dark - a visible dark theme
                baseLayerRef.current = L.tileLayer('https://tiles.stadiamaps.com/tiles/alidade_smooth_dark/{z}/{x}/{y}{r}.png', {
                    attribution: '© OpenStreetMap contributors, © Stadia Maps',
                    maxZoom: 19
                })
            } else {
                baseLayerRef.current = L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
                    attribution: '© OpenStreetMap contributors',
                    maxZoom: 19
                })
            }
            baseLayerRef.current.addTo(mapRef.current)
        }
    }

    useEffect(() => {
        if (!mapRef.current) return
        updateMapLayers()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [darkMode, mapType])

    // Add CSS for marker styling
    useEffect(() => {
        const style = document.createElement('style')
        style.textContent = `
      .station-marker, .station-marker-selected {
        background: transparent !important;
        border: none !important;
      }
      .station-marker svg {
        filter: drop-shadow(0 1px 2px rgba(0,0,0,0.3));
        transition: transform 0.15s ease;
      }
      .station-marker:hover svg {
        transform: scale(1.3);
      }
      .station-marker-selected svg {
        filter: drop-shadow(0 2px 4px rgba(0,0,0,0.4));
      }
      .leaflet-popup-content-wrapper {
        border-radius: 8px !important;
        box-shadow: 0 4px 12px rgba(0,0,0,0.15) !important;
      }
      .leaflet-popup-content {
        margin: 8px 12px !important;
      }
    `
        document.head.appendChild(style)
        return () => { document.head.removeChild(style) }
    }, [])

    return <div id="map" className="fullscreen-map" />
})

Map.displayName = 'Map'
export default Map
