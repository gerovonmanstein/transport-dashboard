export const API_BASE_URL = 'http://localhost:8080/api'

export const fetchSuggestions = async (query) => {
  const res = await fetch(`${API_BASE_URL}/autocomplete?q=${encodeURIComponent(query)}&limit=15`)
  return res.ok ? await res.json() : []
}

export const fetchDepartures = async (stationName) => {
  const res = await fetch(`${API_BASE_URL}/departures?station=${encodeURIComponent(stationName)}`)
  return res.ok ? await res.json() : []
}

export const fetchRealtimeVehicles = async () => {
  const res = await fetch(`${API_BASE_URL}/realtime/vehicles`)
  return res.ok ? await res.json() : []
}

