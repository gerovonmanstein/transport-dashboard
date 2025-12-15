# Transport Dashboard Client

React frontend for the Transport Knowledge Graph Dashboard.

## Technology Stack

| Technology | Purpose |
|------------|---------|
| React 18 | UI framework |
| TypeScript | Type safety |
| Vite | Build tool and dev server |
| Leaflet.js | Map rendering |
| nginx | Production static file serving |

## Project Structure

```
src/
  components/
    Map.tsx           Interactive map with station markers
    Departures.tsx    Departure board with date separators
    ServiceStatus.tsx System status display
    Filters.tsx       Station search panel
    Autocomplete.tsx  Station name search input
    TopBar.tsx        Header with station name
    DarkModeToggle.tsx  Theme toggle button
    MapTypeToggle.tsx   Street/railway layer toggle
  hooks/
    useStatusWebSocket.ts  WebSocket connection for status updates
  utils/
    api.ts            HTTP API client functions
  types/
    index.ts          TypeScript interfaces
  App.tsx             Main application component
  main.tsx            Application entry point
  index.css           Global styles
```

## Development

Install dependencies:
```bash
npm install
```

Start development server:
```bash
npm run dev
```

Build for production:
```bash
npm run build
```

## Docker

The Dockerfile uses a two-stage build:
1. Node.js builds the production bundle
2. nginx serves the static files

nginx also proxies:
* `/api/*` requests to the backend server
* `/ws/*` WebSocket connections to the backend

## Features

**Real-Time Status**
Uses WebSocket instead of HTTP polling for status updates. The `useStatusWebSocket` hook manages the connection with automatic reconnection.

**Map Layers**
Supports two tile providers:
* OpenStreetMap (street view with dark mode support)
* OpenRailwayMap (railway infrastructure overlay)

**Dark Mode**
Full dark mode support with coordinated theming across map tiles, panels, and departure lists.

**Departure Display**
* Infinite scroll loading
* Date separators for multi-day schedules
* Train type color coding (ICE white/red, IC red/white)
* Platform information
