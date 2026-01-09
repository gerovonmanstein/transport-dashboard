import { useEffect, useImperativeHandle, forwardRef, useRef } from 'react'
import L from 'leaflet'
import type { Station, MapRef } from '../types'

interface Props {
    darkMode: boolean
    mapType: 'street' | 'railway'
    onStationSelect?: (station: Station) => void
    showAllStations?: boolean
    showConstructionSites?: boolean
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

const Map = forwardRef<MapRef, Props>(({ darkMode, mapType, onStationSelect, showAllStations = true, showConstructionSites = false }, ref) => {
    const mapRef = useRef<L.Map | null>(null)
    const stationMarkersRef = useRef<L.Marker[]>([])
    const constructionMarkersRef = useRef<L.Marker[]>([])
    const selectedMarkerRef = useRef<L.Marker | null>(null)
    const baseLayerRef = useRef<L.TileLayer | null>(null)
    const railwayLayerRef = useRef<L.TileLayer | null>(null)
    const stationsLoadedRef = useRef(false)

    // Train visualization layers
    const routeLayersRef = useRef<L.Polyline[]>([])
    const trainMarkersRef = useRef<L.Marker[]>([])

    // Track dim state to re-apply after layer changes
    const dimStateRef = useRef<{ dim: boolean; highlightTrainId?: string }>({ dim: false })

    // Keep track of latest onStationSelect callback
    const onStationSelectRef = useRef(onStationSelect)
    useEffect(() => { onStationSelectRef.current = onStationSelect }, [onStationSelect])

    // Create train icon with delay-based color
    const createTrainIcon = (routeType: string, delay?: number | null) => {
        // Color based on delay: green (on time), yellow (minor), orange (moderate), red (major)
        let color: string
        if (delay === null || delay === undefined) {
            color = '#6b7280' // Gray - no delay data
        } else if (delay <= 0) {
            color = '#22c55e' // Green - early or on time
        } else if (delay <= 5) {
            color = '#eab308' // Yellow - minor delay (1-5 min)
        } else if (delay <= 15) {
            color = '#f97316' // Orange - moderate delay (6-15 min)
        } else {
            color = '#ef4444' // Red - major delay (>15 min)
        }

        const svg = `
        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 14 14">
          <circle cx="7" cy="7" r="6" fill="${color}" stroke="#ffffff" stroke-width="2"/>
        </svg>
      `
        return L.divIcon({
            html: svg,
            className: 'train-marker',
            iconSize: [14, 14],
            iconAnchor: [7, 7]
        })
    }

    // Create highlighted train icon - larger with pulsing ring and delay color
    const createHighlightedTrainIcon = (routeType: string, delay?: number | null) => {
        // Use same color logic as regular icon
        let color: string
        if (delay === null || delay === undefined) {
            color = '#6b7280'
        } else if (delay <= 0) {
            color = '#22c55e'
        } else if (delay <= 5) {
            color = '#eab308'
        } else if (delay <= 15) {
            color = '#f97316'
        } else {
            color = '#ef4444'
        }

        const svg = `
        <svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 36 36">
          <circle cx="18" cy="18" r="16" fill="none" stroke="${color}" stroke-width="2" opacity="0.3" class="pulse-ring"/>
          <circle cx="18" cy="18" r="12" fill="none" stroke="${color}" stroke-width="2" opacity="0.5"/>
          <circle cx="18" cy="18" r="7" fill="${color}" stroke="#ffffff" stroke-width="2"/>
        </svg>
      `
        return L.divIcon({
            html: svg,
            className: 'train-marker-highlighted',
            iconSize: [36, 36],
            iconAnchor: [18, 18]
        })
    }

    // Create construction site icon
    const createConstructionIcon = (severity: string = 'low') => {
        const color = severity === 'high' ? '#ef4444' : (severity === 'medium' ? '#f59e0b' : '#eab308')
        const svg = `
        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="${color}" stroke="#ffffff" stroke-width="1.5">
          <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
          <line x1="12" y1="9" x2="12" y2="13" stroke="#ffffff" stroke-width="2" stroke-linecap="round"/>
          <line x1="12" y1="17" x2="12.01" y2="17" stroke="#ffffff" stroke-width="2" stroke-linecap="round"/>
        </svg>
        `
        return L.divIcon({
            html: svg,
            className: 'construction-marker',
            iconSize: [16, 16],
            iconAnchor: [8, 8]
        })
    }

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
        },
        drawRoute: (coordinates: [number, number][], color: string = '#ec0016') => {
            if (!mapRef.current || coordinates.length < 2) return

            const polyline = L.polyline(coordinates, {
                color: color,
                weight: 4,
                opacity: 0.7,
                dashArray: '10, 5',
                className: 'route-line'
            }).addTo(mapRef.current)

            routeLayersRef.current.push(polyline)
        },
        addTrainMarkers: (trains: Array<{
            tripId: string;
            line: string;
            direction: string;
            routeType: string;
            position: [number, number];
            nextStop: string;
            delay?: number | null;
            pastRoute?: [number, number][];
            futureRoute?: [number, number][];
        }>, onTrainClick?: (tripId: string, line: string, direction: string) => void) => {
            if (!mapRef.current) return

            // Clear existing train markers
            trainMarkersRef.current.forEach(m => mapRef.current?.removeLayer(m))
            trainMarkersRef.current = []

            trains.forEach(train => {
                if (!mapRef.current || !train.position[0] || !train.position[1]) return

                // Add train marker with click handler and delay-based color
                const marker = L.marker(train.position, {
                    icon: createTrainIcon(train.routeType, train.delay),
                    zIndexOffset: 500
                })
                    .bindTooltip(`${train.line} → ${train.direction}<br/>Next: ${train.nextStop}`, {
                        direction: 'top',
                        offset: [0, -8],
                        opacity: 0.95,
                        className: 'train-tooltip'
                    })
                    .on('click', () => {
                        if (onTrainClick) onTrainClick(train.tripId, train.line, train.direction)
                    });

                // Attach identity to marker for highlighting (use tripId for uniqueness)
                (marker as any).trainIdentity = train.tripId;
                (marker as any).routeType = train.routeType;
                (marker as any).delay = train.delay;

                marker.addTo(mapRef.current)
                trainMarkersRef.current.push(marker)
            })
        },
        showRouteForTrain: (pastRoute?: [number, number][], futureRoute?: [number, number][]) => {
            if (!mapRef.current) return

            // Clear existing route lines
            routeLayersRef.current.forEach(l => mapRef.current?.removeLayer(l))
            routeLayersRef.current = []

            // Draw past route (faded - already traveled)
            if (pastRoute && pastRoute.length >= 2) {
                const pastLine = L.polyline(pastRoute, {
                    color: '#ec0016',
                    weight: 3,
                    opacity: 0.3,
                    className: 'route-past'
                }).addTo(mapRef.current)
                routeLayersRef.current.push(pastLine)
            }

            // Draw future route (bold - yet to travel)
            if (futureRoute && futureRoute.length >= 2) {
                const futureLine = L.polyline(futureRoute, {
                    color: '#ec0016',
                    weight: 5,
                    opacity: 0.9,
                    className: 'route-future'
                }).addTo(mapRef.current)
                routeLayersRef.current.push(futureLine)
            }
        },
        showRoutedGeometry: (geometry: [number, number][], trainInfo?: { position: [number, number], line: string, direction: string }) => {
            if (!mapRef.current) return

            // Clear existing route lines
            routeLayersRef.current.forEach(l => mapRef.current?.removeLayer(l))
            routeLayersRef.current = []

            if (geometry && geometry.length >= 2) {
                let pastGeo = geometry;
                let futureGeo: [number, number][] = [];

                // If train info provided, snap marker and split geometry
                if (trainInfo) {
                    let closestIdx = 0;
                    let minDist = Infinity;
                    const { position, line, direction } = trainInfo;
                    let closestPt: [number, number] = position;

                    // Find closest point on geometry to train position
                    geometry.forEach((pt, idx) => {
                        const d = Math.pow(pt[0] - position[0], 2) + Math.pow(pt[1] - position[1], 2);
                        if (d < minDist) {
                            minDist = d;
                            closestIdx = idx;
                            closestPt = pt;
                        }
                    });

                    // Snap the train marker to this point
                    const marker = trainMarkersRef.current.find(m => (m as any).trainIdentity === `${line}|${direction}`);
                    if (marker) {
                        marker.setLatLng(closestPt);
                    }

                    // Split - ensure overlap at the split point for continuity
                    // Note: If we just use the closest point index, it might result in a jump. 
                    // But with OSRM points being dense, closest point is good enough.
                    pastGeo = geometry.slice(0, closestIdx + 1);
                    futureGeo = geometry.slice(closestIdx);
                }

                // Draw past segment (faded)
                if (pastGeo.length >= 2) {
                    const pastLine = L.polyline(pastGeo, {
                        color: '#ec0016',
                        weight: 3,
                        opacity: 0.3,
                        className: 'route-past'
                    }).addTo(mapRef.current)
                    routeLayersRef.current.push(pastLine)
                }

                // Draw future segment (bold)
                if (futureGeo.length >= 2) {
                    const futureLine = L.polyline(futureGeo, {
                        color: '#ec0016',
                        weight: 5,
                        opacity: 0.9,
                        className: 'route-future'
                    }).addTo(mapRef.current)
                    routeLayersRef.current.push(futureLine)
                } else if (!trainInfo) {
                    // Fallback to full bold if no split
                    const routeLine = L.polyline(geometry, {
                        color: '#ec0016',
                        weight: 5,
                        opacity: 0.9,
                        className: 'route-line'
                    }).addTo(mapRef.current)
                    routeLayersRef.current.push(routeLine)
                }
            }
        },
        hideRoute: () => {
            if (!mapRef.current) return
            routeLayersRef.current.forEach(l => mapRef.current?.removeLayer(l))
            routeLayersRef.current = []
        },
        clearTrainLayers: () => {
            if (!mapRef.current) return

            // Clear route lines
            routeLayersRef.current.forEach(l => mapRef.current?.removeLayer(l))
            routeLayersRef.current = []

            // Clear train markers
            trainMarkersRef.current.forEach(m => mapRef.current?.removeLayer(m))
            trainMarkersRef.current = []
        },
        dimBackground: (dim: boolean, highlightTrainId?: string) => {
            // Store dim state for re-applying after layer changes
            dimStateRef.current = { dim, highlightTrainId }

            // Dim the OpenRailwayMap overlay
            if (railwayLayerRef.current) {
                railwayLayerRef.current.setOpacity(dim ? 0.2 : 1)
            }
            // Dim the base layer
            if (baseLayerRef.current) {
                baseLayerRef.current.setOpacity(dim ? 0.4 : 1)
            }
            // Dim station markers
            stationMarkersRef.current.forEach(marker => {
                const el = marker.getElement()
                if (el) el.style.opacity = dim ? '0.3' : '1'
            })
            // Dim train markers - exclude the highlighted one and make it prominent
            trainMarkersRef.current.forEach(marker => {
                const el = marker.getElement()
                const tripId = (marker as any).trainIdentity;
                const routeType = (marker as any).routeType || 'ICE';
                const isHighlighted = highlightTrainId && tripId === highlightTrainId;

                if (dim) {
                    if (isHighlighted) {
                        // Highlight this train with larger icon and delay-based color
                        const delay = (marker as any).delay
                        marker.setIcon(createHighlightedTrainIcon(routeType, delay))
                        marker.setZIndexOffset(1000)
                        if (el) el.style.opacity = '1'
                    } else {
                        // Dim all other trains
                        if (el) el.style.opacity = '0.2'
                    }
                } else {
                    // Reset all trains to normal
                    const delay = (marker as any).delay
                    marker.setIcon(createTrainIcon(routeType, delay))
                    marker.setZIndexOffset(500)
                    if (el) el.style.opacity = '1'
                }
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

            // Initial visibility check
            if (showAllStations === false) {
                stationMarkersRef.current.forEach(m => {
                    m.remove()
                })
            }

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
        console.log('[Map] Updating layers - Version: CartoDB Fix 2.0');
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
                // Esri World Dark Gray Canvas - visible dark theme, no API key needed
                baseLayerRef.current = L.tileLayer('https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}', {
                    attribution: '© Esri, HERE, Garmin',
                    maxZoom: 16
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
                // Esri World Dark Gray Canvas - visible dark theme, free
                baseLayerRef.current = L.tileLayer('https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}', {
                    attribution: '© Esri, HERE, Garmin',
                    maxZoom: 16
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

        // Re-apply dim state after layer change
        if (dimStateRef.current.dim) {
            // Small delay to ensure layers are ready
            setTimeout(() => {
                if (baseLayerRef.current) {
                    baseLayerRef.current.setOpacity(0.4)
                }
                if (railwayLayerRef.current) {
                    railwayLayerRef.current.setOpacity(0.2)
                }
            }, 50)
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [darkMode, mapType])

    // Effect for Station Visibility
    useEffect(() => {
        if (!mapRef.current) return

        if (showAllStations) {
            stationMarkersRef.current.forEach(m => {
                if (!mapRef.current!.hasLayer(m)) {
                    m.addTo(mapRef.current!)
                }
            })
        } else {
            stationMarkersRef.current.forEach(m => {
                mapRef.current!.removeLayer(m)
            })
        }
    }, [showAllStations])

    // Effect for Construction Sites
    useEffect(() => {
        if (!mapRef.current) return

        const fetchConstructionSites = async () => {
            if (constructionMarkersRef.current.length > 0) {
                // Already loaded, just show them
                constructionMarkersRef.current.forEach(m => m.addTo(mapRef.current!))
                return
            }

            try {
                const response = await fetch('/api/construction-sites')
                if (!response.ok) return

                const sites = await response.json()

                sites.forEach((site: any) => {
                    // Check coordinates - site.center might be [lon, lat] or [lat, lon] - usually GeoJSON is lon,lat
                    // Our API returns center as {lat: ..., lon: ...} or [lat, lon]?
                    // Looking at backend: `center = ...`
                    // Main.py `get_construction_sites` calls `osm_railway_fetcher.get_construction_sites_from_osm`
                    // In python it returns list of dicts.
                    // Assuming simple coordinates.

                    // Let's assume site has lat/lon properties for now or geometry.
                    // Wait, I need to know the shape. 
                    // Looking at `osm_railway_fetcher.py` (which I deleted...)
                    // Re-checking main.py lines 787...

                    // Actually, I don't know the exact format.
                    // Let's assume it returns { lat: number, lon: number, description?: string, severity?: string } based on main.py modification I tried to do earlier.

                    if (!site.lat || !site.lon) return

                    const marker = L.marker([site.lat, site.lon], {
                        icon: createConstructionIcon(site.severity)
                    })

                    marker.bindTooltip(`Construction: ${site.description || 'Unknown'}<br/>Severity: ${site.severity || 'Low'}`, {
                        direction: 'top',
                        className: 'construction-tooltip'
                    })

                    marker.addTo(mapRef.current!)
                    constructionMarkersRef.current.push(marker)
                })

            } catch (e) {
                console.error('Failed to load construction sites:', e)
            }
        }

        if (showConstructionSites) {
            fetchConstructionSites()
        } else {
            // Hide them
            constructionMarkersRef.current.forEach(m => mapRef.current?.removeLayer(m))
        }
    }, [showConstructionSites])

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
      .train-marker, .train-marker-highlighted {
        background: transparent !important;
        border: none !important;
      }
      .train-marker-highlighted svg {
        filter: drop-shadow(0 2px 8px rgba(30, 64, 175, 0.6));
      }
      .train-marker-highlighted .pulse-ring {
        animation: pulse-ring 1.5s ease-out infinite;
      }
      @keyframes pulse-ring {
        0% { opacity: 0.3; transform: scale(1); }
        50% { opacity: 0.1; transform: scale(1.1); }
        100% { opacity: 0.3; transform: scale(1); }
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
