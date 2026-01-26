# Transport Tracker

**Real-time train departure information for Germany, powered by semantic web technology.**

---

## Project Roadmap

A high-performance platform for visualizing train departures with live data integration, animated train tracking, and intelligent delay predictions.

### Development Status

| Component | Status | Completion |
|-----------|--------|------------|
| Interactive Map | Complete | ![100%](https://progress-bar.xyz/100/?width=100&color=2563eb) |
| Station Search | Complete | ![100%](https://progress-bar.xyz/100/?width=100&color=2563eb) |
| Departure Boards | Complete | ![100%](https://progress-bar.xyz/100/?width=100&color=2563eb) |
| Dark Mode | Complete | ![100%](https://progress-bar.xyz/100/?width=100&color=2563eb) |
| WebSocket Updates | Complete | ![100%](https://progress-bar.xyz/100/?width=100&color=2563eb) |
| RDF Knowledge Graph | Complete | ![100%](https://progress-bar.xyz/100/?width=100&color=2563eb) |
| **Mobile Apps (iOS/Android)** | **Complete** | ![100%](https://progress-bar.xyz/100/?width=100&color=2563eb) |
| Route Visualization | In Progress | ![60%](https://progress-bar.xyz/60/?width=100&color=f59e0b) |
| Live Train Positions | Planned | ![10%](https://progress-bar.xyz/10/?width=100&color=6b7280) |
| Delay Predictions | Planned | ![0%](https://progress-bar.xyz/0/?width=100&color=6b7280) |
| Regional Train Support | Future | ![0%](https://progress-bar.xyz/0/?width=100&color=6b7280) |

### Phase Overview

| Phase | Focus | Status |
|-------|-------|--------|
| **Phase 1** | Foundation — GTFS pipeline, RDF storage, UI components | **Complete** |
| **Phase 2** | Live Data — Route geometry, train animations, real-time positions | *In Progress* |
| **Phase 3** | Intelligence — Delay prediction, route planning, regional trains | Planned |

---


## Quick Start

Prerequisites: Docker Desktop must be running.

1. Clone and start:
```bash
git clone <repository-url>
cd BPC
docker compose up --build
```

2. Open http://localhost:3000 in your browser.

First startup takes approximately 30 seconds while GTFS data loads.

### Mobile App (iOS/Android)

To run the mobile app:

```bash
cd mobile
npm install
npm start
```

Then scan the QR code with:
- **iOS**: Camera app or Expo Go
- **Android**: Expo Go app

📱 **See [mobile/README.md](mobile/README.md) for complete mobile setup instructions.**

## Architecture

The application consists of three Docker containers:

| Container | Technology | Port | Purpose |
|-----------|------------|------|---------|
| client | React + Vite + Nginx | 3000 | User interface with map and departure boards |
| server | FastAPI (Python) | 8080 | REST API and WebSocket for real-time updates |
| oxigraph | Oxigraph | 3030 | RDF triple store for semantic queries |

### Data Flow

1. On startup, the server downloads GTFS data from gtfs.de
2. Data is filtered for ICE/IC/EC routes and preprocessed into CSV
3. YARRRML mappings (via Morph-KGC) transform CSV → RDF triples
4. RDF triples are stored in Oxigraph
5. Client connects via WebSocket for real-time status updates
6. User searches for stations and views departure information

## Features

### Map View
Displays all ICE/IC/EC stations across Germany. Click on a station marker or use the search to select a station.

### Departure Board
Shows upcoming departures with:
* Train line and destination
* Scheduled departure time
* Platform information
* Date separators for multi-day views

### Dark Mode
Toggle between light and dark themes. The map tiles adapt accordingly.

### Map Layers
Switch between standard OpenStreetMap view and OpenRailwayMap overlay showing rail infrastructure.

### Real-Time Updates
Status and statistics are pushed via WebSocket rather than HTTP polling, reducing server load.

## API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| /api/status | GET | Service health and data statistics |
| /api/autocomplete | GET | Station name search |
| /api/departures | GET | Departures for a station |
| /api/stations | GET | All stations for map display |
| /api/gtfs-stats | GET | GTFS data statistics |
| /ws/status | WebSocket | Real-time status and stats updates |

## Development

### Running Locally

```bash
docker compose up --build
```

To view logs:
```bash
docker compose logs -f server
```

### Project Structure

```
BPC/
  client/           React web frontend
    src/
      components/   UI components
      hooks/        Custom React hooks (WebSocket)
      utils/        API utilities
  mobile/           React Native mobile app (iOS/Android)
    src/
      screens/      App screens
      components/   Mobile UI components
      services/     API client and caching
  server/           FastAPI backend
    main.py         All server logic
  docker-compose.yml
```

## Data Sources

* GTFS Static: https://gtfs.de (free German rail data)

## Troubleshooting

**No stations on map**: Wait for data loading to complete. Check server logs for progress.

**WebSocket not connecting**: Clear browser cache (Ctrl+Shift+R) and reload.

**Departures not showing**: Ensure the station has ICE/IC/EC service. Regional trains are not included.

---

## Production Deployment

### System Requirements

- **CPU**: 2 vCPUs recommended (minimum 1 vCPU)
- **RAM**: 4-8GB recommended
- **Swap**: 4GB recommended
- **Disk**: 10GB minimum
- **OS**: Ubuntu 22.04+ or similar Linux distribution

### Deployment on Ubuntu Server

#### 1. Install Docker

```bash
# Update system
sudo apt update && sudo apt upgrade -y

# Install Docker and Docker Compose
sudo apt install docker.io docker-compose-v2 -y

# Start and enable Docker service
sudo systemctl start docker
sudo systemctl enable docker

# Add your user to docker group (logout/login required)
sudo usermod -aG docker $USER
```

#### 2. Setup GitLab SSH Access

The repository is private, so you need to add your server's SSH key to GitLab:

```bash
# Generate SSH key (press Enter for all prompts)
ssh-keygen -t ed25519 -C "production-server"

# Display the public key
cat ~/.ssh/id_ed25519.pub
```

**Add to GitLab:**
1. Copy the entire public key output (starts with `ssh-ed25519`)
2. Go to https://gitlab.lrz.de → Settings → SSH Keys
3. Paste the key and give it a title (e.g., "Production Server")
4. Click "Add key"

**Test the connection:**
```bash
ssh -T git@gitlab.lrz.de
# Should show: "Welcome to GitLab, @username!"
```

#### 3. Clone and Deploy

```bash
# Clone repository using SSH
git clone git@gitlab.lrz.de:gerovm/inhn0021.git transport-tracker
cd transport-tracker

# Create environment file with DB credentials
nano .env
```

Add your Deutsche Bahn API credentials:
```env
DB_CLIENT_ID=your_client_id
DB_CLIENT_SECRET=your_client_secret
```

**Deploy:**

For **standalone mode** (Caddy handles SSL automatically):
```bash
docker compose up -d --build
```

For **reverse proxy mode** (your reverse proxy handles SSL):
```bash
docker compose -f docker-compose.yml -f docker-compose.proxy.yml up -d --build
# OR use the update script:
./update.sh --proxy
```

#### 4. Updating the Application

```bash
cd transport-tracker

# For standalone mode
./update.sh

# For reverse proxy mode
./update.sh --proxy
```

The update script will:
- Pull latest code from GitLab
- Rebuild containers with changes
- Clean up old Docker images to save disk space

### Deployment Modes

| Mode | Command | SSL Handling | Ports Exposed |
|------|---------|--------------|---------------|
| **Standalone** | `docker compose up -d` | Caddy (automatic Let's Encrypt) | 80, 443 |
| **Reverse Proxy** | `docker compose -f docker-compose.yml -f docker-compose.proxy.yml up -d` | External reverse proxy | 80 (internal) |

### Monitoring

View container status:
```bash
docker compose ps
```

View logs:
```bash
docker compose logs -f server
docker compose logs -f client
docker compose logs -f oxigraph
```

Check resource usage:
```bash
docker stats
```
