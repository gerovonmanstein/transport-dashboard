import { useEffect, useImperativeHandle, forwardRef, useRef } from 'react'
import L from 'leaflet'
import type { Station, Vehicle, MapRef } from '../types'

interface Props {
    darkMode: boolean
    mapType: 'street' | 'railway'
    onStationSelect?: (station: Station) => void
    onVehicleSelect?: (vehicle: Vehicle) => void
}

const Map = forwardRef<MapRef, Props>(({ darkMode, mapType }, ref) => {
    const mapRef = useRef<L.Map | null>(null)
    const markersRef = useRef<L.Marker[]>([])
    const baseLayerRef = useRef<L.TileLayer | null>(null)
    const railwayLayerRef = useRef<L.TileLayer | null>(null)

    const updateZoomControls = () => {
        const zoomControls = document.querySelector('.leaflet-control-zoom') as HTMLElement | null
        if (!zoomControls) return
        if (darkMode) {
            zoomControls.style.background = 'rgba(17, 24, 39, 0.95)'
            zoomControls.style.border = '1px solid rgba(75, 85, 99, 0.5)'
            zoomControls.querySelectorAll('a').forEach((btn: HTMLAnchorElement) => {
                btn.style.backgroundColor = 'rgba(31, 41, 55, 0.9)'
                btn.style.color = '#f3f4f6'
                btn.style.border = '1px solid rgba(75, 85, 99, 0.5)'
            })
        }
    }

    useImperativeHandle(ref, () => ({
        setView: (center: [number, number], zoom: number) => mapRef.current?.setView(center, zoom),
        addStationMarker: (station: Station) => {
            if (!mapRef.current || !station.latitude || !station.longitude) return
            markersRef.current.forEach(m => mapRef.current?.removeLayer(m))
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
            if (mapRef.current) {
                mapRef.current.remove()
                mapRef.current = null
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

        let baseTileUrl: string
        let baseAttribution: string

        if (mapType === 'railway') {
            baseTileUrl = 'https://{s}.tiles.openrailwaymap.org/standard/{z}/{x}/{y}.png'
            baseAttribution = '© OpenRailwayMap contributors'

            if (darkMode) {
                const darkBase = L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
                    attribution: '© OpenStreetMap contributors',
                    maxZoom: 19,
                    opacity: 0.6
                })
                darkBase.addTo(mapRef.current)
                railwayLayerRef.current = darkBase
            }
        } else {
            baseTileUrl = 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png'
            baseAttribution = '© OpenStreetMap contributors'

            if (darkMode) {
                railwayLayerRef.current = L.tileLayer('https://{s}.tiles.openrailwaymap.org/standard/{z}/{x}/{y}.png', {
                    attribution: '© OpenRailwayMap contributors',
                    maxZoom: 19,
                    opacity: 0.7
                })
                railwayLayerRef.current.addTo(mapRef.current)
            }
        }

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
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [darkMode, mapType])

    return <div id="map" className="fullscreen-map" />
})

Map.displayName = 'Map'
export default Map
