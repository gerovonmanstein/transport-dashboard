# Quick Setup Guide

## TL;DR - Get Running in 5 Steps

### 1. Start SPARQL Endpoint (Fuseki)
```bash
docker run -d --name fuseki -p 3030:3030 -e ADMIN_PASSWORD=admin stain/jena-fuseki
```
Then visit http://localhost:3030 and create a dataset named "transport"

### 2. Build Projects
```bash
cd server && mvn clean install && cd ..
cd kg-pipeline && mvn clean install && cd ..
```

### 3. Start Server
```bash
cd server
mvn spring-boot:run
```
Server runs on http://localhost:8080

### 4. Start Client (in new terminal)
```bash
cd client
python -m http.server 3000
```
Client runs on http://localhost:3000

### 5. Open Browser
Navigate to: http://localhost:3000

---

## Detailed Step-by-Step

### Prerequisites Check

```bash
# Check Java version (need 17+)
java -version

# Check Maven
mvn -version

# Check Docker (optional, for Fuseki)
docker --version
```

### Step 1: SPARQL Endpoint Setup

**Option A: Docker (Easiest)**
```bash
docker run -d --name fuseki -p 3030:3030 -e ADMIN_PASSWORD=admin stain/jena-fuseki
```

**Option B: Manual Download (If Docker fails)**

1. **Download Fuseki:**
   - Go to: https://jena.apache.org/download/
   - Download "apache-jena-fuseki" (latest version)
   - Extract to a folder

2. **Run Fuseki:**
   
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

3. **Access:** http://localhost:3030

4. **Create dataset (if needed):**
   - Go to http://localhost:3030/#/manage
   - Add dataset "transport" with "Allow update" enabled

**Verify:**
- Open http://localhost:3030
- You should see the Fuseki interface

### Step 2: Build Maven Projects

```bash
# Build server
cd server
mvn clean install
cd ..

# Build kg-pipeline
cd kg-pipeline
mvn clean install
cd ..
```

**First time will take 2-5 minutes** (downloading dependencies)

### Step 3: Run Server

```bash
cd server
mvn spring-boot:run
```

**Expected output:**
```
  .   ____          _            __ _ _
 /\\ / ___'_ __ _ _(_)_ __  __ _ \ \ \ \
( ( )\___ | '_ | '_| | '_ \/ _` | \ \ \ \
 \\/  ___)| |_)| | | | | || (_| |  ) ) ) )
  '  |____| .__|_| |_|_| |_\__, | / / / /
 =========|_|==============|___/=/_/_/_/
 :: Spring Boot ::                (v3.2.0)

Transport Server started successfully!
```

**Test server:**
```bash
curl http://localhost:8080/api/health
```

Should return: `{"status":"healthy","service":"transport-server"}`

### Step 4: Serve Client

**Open a NEW terminal** (keep server running):

```bash
cd client

# Option 1: Python
python -m http.server 3000

# Option 2: Node.js
npx http-server -p 3000

# Option 3: PHP
php -S localhost:3000
```

### Step 5: Access Dashboard

1. Open browser: http://localhost:3000
2. You should see the dashboard interface
3. Check browser console (F12) for any errors

---

## Troubleshooting Quick Fixes

### Port 8080 Already in Use
```bash
# Windows: Find and kill process
netstat -ano | findstr :8080
taskkill /PID <PID> /F

# Linux/Mac: Find and kill process
lsof -ti:8080 | xargs kill
```

### Maven Build Fails
```bash
# Clear Maven cache and rebuild
mvn clean install -U
```

### Server Won't Start
- Check Java version: `java -version` (must be 17+)
- Check if port 8080 is free
- Look at error messages in console

### Client Can't Connect
- Verify server is running: http://localhost:8080/api/health
- Check browser console (F12) for CORS errors
- Ensure client is served on port 3000

### SPARQL Connection Issues
- Verify Fuseki is running: http://localhost:3030
- Check dataset "transport" exists
- Verify dataset has "Allow update" enabled

### Docker Image Not Found
If you get "repository does not exist" error:
- Use the correct image: `stain/jena-fuseki` (not `apache/jena-fuseki`)
- Or use manual installation (see Option B above)
- Check Docker Hub: https://hub.docker.com/r/stain/jena-fuseki

---

## Development Workflow

### Running in IntelliJ IDEA

1. **Import Project:**
   - File → Open → Select project root
   - Wait for Maven import

2. **Run Server:**
   - Open `server/src/main/java/Application.java`
   - Right-click → Run 'Application.main()'

3. **Run Client:**
   - Right-click `client/index.html` → Open in Browser
   - Or use IntelliJ's built-in server

### Making Changes

1. **Server changes:** Restart the Spring Boot application
2. **Client changes:** Refresh browser (no restart needed)
3. **kg-pipeline changes:** Rebuild with `mvn clean install`

---

## Environment Variables (Optional)

If you have API keys:

**Windows PowerShell:**
```powershell
$env:DB_API_KEY="your-key"
$env:FLIXBUS_API_KEY="your-key"
```

**Windows CMD:**
```cmd
set DB_API_KEY=your-key
set FLIXBUS_API_KEY=your-key
```

**Linux/Mac:**
```bash
export DB_API_KEY="your-key"
export FLIXBUS_API_KEY="your-key"
```

---

## Verification Checklist

- [ ] Java 17+ installed
- [ ] Maven installed
- [ ] Fuseki running on port 3030
- [ ] Server running on port 8080
- [ ] Client accessible on port 3000
- [ ] Health endpoint returns success
- [ ] Dashboard loads in browser
- [ ] No console errors in browser

---

## Next Steps After Setup

1. **Test the API:**
   ```bash
   curl http://localhost:8080/api/health
   ```

2. **Integrate Pipeline:**
   - Connect kg-pipeline components to Controller
   - Implement API polling logic
   - Test RDF conversion

3. **Configure APIs:**
   - Add real API endpoints
   - Test data fetching
   - Verify RDF mapping

4. **Enhance Dashboard:**
   - Add real-time updates
   - Improve visualizations
   - Add more filters

