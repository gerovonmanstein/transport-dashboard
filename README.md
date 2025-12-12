# Transport Application (ICE Network & Deutschland-Ticket)

A dockerized transport tracking application providing real-time ICE tracking and live departure boards for stations across Germany.

## 🚀 Quick Start

Get the application running in 60 seconds.

### Prerequisites
*   [Docker Desktop](https://www.docker.com/products/docker-desktop/) (must be running)

### Run the App
1.  **Clone the repository**:
    ```bash
    git clone <repository-url>
    cd project
    ```

2.  **Start the services**:
    ```bash
    docker-compose up --build
    ```
    *First run will take a few minutes to download the latest GTFS data for Germany.*

3.  **Access the Dashboard**:
    Open [http://localhost:3000](http://localhost:3000) in your browser.

## 🏗️ Architecture
The system consists of four main containers:

*   **`client`**: React Frontend (Vite + Nginx) - The user interface.
*   **`server`**: Java Spring Boot - API that queries the Knowledge Graph.
*   **`oxigraph`**: Graph Database - Stores transport data as RDF triples.
*   **`data-loader`**: Setup Script - Automatically downloads GTFS data on first start.

## 🛠️ Troublehsooting
*   **Blank Map?**: Give the server a moment to finish indexing the station data (watch the logs: `docker-compose logs -f server`).
*   **Data not updating?**: The application pulls real-time updates every 30 seconds.

## Data Sources
*   GTFS Static: [GTFS.de](https://gtfs.de/)
*   GTFS Realtime: [GTFS.de Realtime](https://gtfs.de/)
