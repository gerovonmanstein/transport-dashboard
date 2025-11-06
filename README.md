# INHN0021 - Public Transport Knowledge Graph Dashboard

A client-server application that converts public transport API data into RDF and visualizes it on an interactive dashboard.

## Project Structure

- **server/**: Java Spring Boot backend that handles client requests and coordinates API polling
- **kg-pipeline/**: Java data engineering core for API connection, data processing, and RDF mapping
- **client/**: Web-based visualization dashboard with interactive map

## Prerequisites

Before you begin, ensure you have the following installed:

1. **Java Development Kit (JDK) 17 or higher**
   - Download from: https://adoptium.net/
   - Verify installation: `java -version`

2. **Apache Maven 3.6+**
   - Download from: https://maven.apache.org/download.cgi
   - Verify installation: `mvn -version`

3. **Apache Jena Fuseki** (SPARQL endpoint server)
   - Download from: https://jena.apache.org/download/
   - Or use Docker: `docker run -d --name fuseki -p 3030:3030 -e ADMIN_PASSWORD=admin stain/jena-fuseki`

4. **Web Server** (for serving the client)
   - Python: `python -m http.server 3000`
   - Node.js: `npx http-server -p 3000`
   - Or any other static file server

5. **API Keys** (optional, for production APIs)
   - Deutsche Bahn API key (if required)
   - Flixbus API key (if required)

## Setup Instructions

### Step 1: Set Up Apache Jena Fuseki (SPARQL Endpoint)

The knowledge graph requires a SPARQL endpoint. You can set it up in two ways:

#### Option A: Using Docker (Recommended)

```bash
docker run -d --name fuseki -p 3030:3030 -e ADMIN_PASSWORD=admin stain/jena-fuseki
```

**Note:** If the image doesn't exist, it will be pulled automatically from Docker Hub.

#### Option B: Manual Installation (If Docker doesn't work)

1. **Download Apache Jena Fuseki:**
   - Go to: https://jena.apache.org/download/
   - Download the latest "apache-jena-fuseki" distribution (ZIP or TAR.GZ)
   - Extract the archive to a folder (e.g., `C:\fuseki` or `~/fuseki`)

2. **Run Fuseki Server:**
   
   **Windows:**
   ```cmd
   cd C:\fuseki
   fuseki-server.bat --update --mem /transport
   ```
   
   **Linux/Mac:**
   ```bash
   cd ~/fuseki
   ./fuseki-server --update --mem /transport
   ```

3. **Access the web interface:**
   - Open browser: http://localhost:3030
   - You should see the Fuseki interface

4. **Create a new dataset:**
   - Click "Manage datasets" (or go to http://localhost:3030/#/manage)
   - Click "Add new dataset"
   - Dataset name: `transport`
   - Dataset type: Select "in-memory" (or "Persistent" for data persistence)
   - Check "Allow update" checkbox
   - Click "Create dataset"

**Alternative: Create dataset via command line**
```bash
# Windows
fuseki-server.bat --update --mem /transport

# Linux/Mac  
./fuseki-server --update --mem /transport
```

This automatically creates the `/transport` dataset with update enabled.

### Step 2: Configure Environment Variables (Optional)

If you have API keys, set them as environment variables:

**Windows (PowerShell):**
```powershell
$env:DB_API_KEY="your-deutsche-bahn-api-key"
$env:FLIXBUS_API_KEY="your-flixbus-api-key"
```

**Windows (Command Prompt):**
```cmd
set DB_API_KEY=your-deutsche-bahn-api-key
set FLIXBUS_API_KEY=your-flixbus-api-key
```

**Linux/Mac:**
```bash
export DB_API_KEY="your-deutsche-bahn-api-key"
export FLIXBUS_API_KEY="your-flixbus-api-key"
```

### Step 3: Build the Projects

Open a terminal in the project root directory and build both Maven projects:

```bash
# Build the server
cd server
mvn clean install

# Build the kg-pipeline
cd ../kg-pipeline
mvn clean install

# Return to root
cd ..
```

**Note:** The first build will download all dependencies, which may take a few minutes.

### Step 4: Run the Server

In a terminal, navigate to the server directory and run:

```bash
cd server
mvn spring-boot:run
```

Or if you've built the JAR:

```bash
java -jar target/server-1.0-SNAPSHOT.jar
```

You should see:
```
Transport Server started successfully!
```

The server will be available at: http://localhost:8080

**Verify the server is running:**
- Open: http://localhost:8080/api/health
- You should see: `{"status":"healthy","service":"transport-server"}`

### Step 5: Serve the Client

Open a **new terminal** and navigate to the client directory:

**Using Python:**
```bash
cd client
python -m http.server 3000
```

**Using Node.js:**
```bash
cd client
npx http-server -p 3000
```

**Using PHP:**
```bash
cd client
php -S localhost:3000
```

The client will be available at: http://localhost:3000

### Step 6: Access the Dashboard

1. Open your web browser
2. Navigate to: http://localhost:3000
3. You should see the Public Transport Dashboard

## Usage

### Using the Dashboard

1. **Apply Filters:**
   - Enter a station name (e.g., "Berlin")
   - Select a transport type (Train, Bus, etc.)
   - Choose a time range
   - Click "Apply Filters"

2. **View Results:**
   - The map will show markers for transport locations
   - The table below will display departure information
   - Delays are highlighted in red, early arrivals in green

3. **Clear Filters:**
   - Click "Clear Filters" to reset all filters

### API Endpoints

The server provides the following REST endpoints:

- `GET /api/health` - Health check endpoint
- `POST /api/filters` - Send filter criteria to the server
- `GET /api/data` - Retrieve filtered transport data

**Example API calls:**

```bash
# Health check
curl http://localhost:8080/api/health

# Send filters
curl -X POST http://localhost:8080/api/filters \
  -H "Content-Type: application/json" \
  -d '{"station":"Berlin","transportType":"train","timeRange":"1h"}'

# Get filtered data
curl "http://localhost:8080/api/data?station=Berlin&transportType=train"
```

## Development with IntelliJ IDEA

### Importing the Projects

1. Open IntelliJ IDEA
2. File → Open → Select the project root folder (`inhn0021`)
3. IntelliJ should detect the Maven projects automatically
4. Wait for Maven to download dependencies (check the bottom-right progress bar)

### Running from IntelliJ

1. **Server:**
   - Navigate to `server/src/main/java/Application.java`
   - Right-click → Run 'Application.main()'
   - Or use the green play button next to the `main` method

2. **Client:**
   - Use IntelliJ's built-in web server, or
   - Right-click `client/index.html` → Open in Browser
   - Or use an external web server as described in Step 5

### Project Structure in IntelliJ

- **server** - Main application module (Spring Boot)
- **kg-pipeline** - Library module (can be added as a dependency to server)
- **client** - Static web files

## Troubleshooting

### Server won't start

- **Port 8080 already in use:**
  - Change the port in `server/src/main/resources/application.properties`
  - Or stop the process using port 8080

- **Maven build fails:**
  - Ensure you have JDK 17+ installed
  - Check internet connection (Maven needs to download dependencies)
  - Try: `mvn clean install -U` (forces update of dependencies)

### SPARQL endpoint connection issues

- **Connection refused:**
  - Ensure Fuseki is running on port 3030
  - Check: http://localhost:3030
  - Verify the dataset "transport" exists

- **Update endpoint not working:**
  - Ensure the dataset has "Allow update" enabled
  - Check Fuseki logs for errors

### Client can't connect to server

- **CORS errors:**
  - Ensure the server is running on port 8080
  - Check browser console for specific error messages
  - Verify CORS settings in `server/src/main/java/Controller.java`

- **404 errors:**
  - Check that the server is running
  - Verify the API base URL in `client/dashboard.js` matches your server port

### No data displayed

- The current implementation has placeholder endpoints
- You need to integrate the kg-pipeline components with the server
- Connect `ApiConnector`, `DataProcessor`, `RdfMapper`, and `SparqlInterface` to the `Controller`

## Next Steps

1. **Integrate the Pipeline:**
   - Connect the kg-pipeline components to the server's Controller
   - Implement the actual API polling logic
   - Set up scheduled tasks to fetch data periodically

2. **Configure Real APIs:**
   - Obtain API keys for Deutsche Bahn or Flixbus
   - Update API endpoints in `Config.java`
   - Test API connectivity

3. **Enhance the Dashboard:**
   - Add real-time updates
   - Implement auto-refresh functionality
   - Add more visualization options

## Project Architecture

```
┌─────────────┐
│   Client    │ (HTML/JS/CSS)
│  (Browser)  │
└──────┬──────┘
       │ HTTP/REST
       │
┌──────▼──────┐
│   Server    │ (Spring Boot)
│  (Port 8080)│
└──────┬──────┘
       │
       ├──────────────┐
       │              │
┌──────▼──────┐  ┌────▼────────┐
│ kg-pipeline │  │  SPARQL     │
│  (Jena)     │  │  Endpoint   │
└──────┬──────┘  │  (Fuseki)   │
       │         └─────────────┘
       │
┌──────▼──────┐
│ Public APIs │
│ (DB/Flixbus)│
└─────────────┘
```

## Dependencies

### Server
- Spring Boot 3.2.0
- Apache HttpClient 5.2.1
- Jackson (JSON processing)

### kg-pipeline
- Apache Jena 4.9.0 (RDF processing)
- Apache HttpClient 5.2.1
- Jackson (JSON processing)

### Client
- Leaflet.js (Map visualization)
- Vanilla JavaScript (No framework required)

## License

[Add your license here]

## Authors

[Add author information here]
