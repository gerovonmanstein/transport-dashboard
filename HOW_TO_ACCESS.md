# 🚀 How to Access the Frontend

## ✅ Your Server is Running!

Your Spring Boot server is successfully running on **port 8080**.

## 🌐 Access the Frontend

### Option 1: Using Python HTTP Server (Recommended)

**The client server should now be running. Open your browser and go to:**

👉 **http://localhost:3000**

### Option 2: Start Client Server Manually

If the client isn't accessible, start it manually:

**In WSL terminal:**
```bash
cd /mnt/c/Users/konst/IdeaProjects/inhn0021/client
python3 -m http.server 3000
```

**Or in Windows PowerShell:**
```powershell
cd C:\Users\konst\IdeaProjects\inhn0021\client
python -m http.server 3000
```

Then open: **http://localhost:3000**

### Option 3: Using IntelliJ Built-in Server

1. In IntelliJ, right-click on `client/index.html`
2. Select **"Open in Browser"**
3. Or use **"Open in Browser → Default"**

## 📋 All Access Points

| Service | URL | Status |
|---------|-----|--------|
| **Frontend Dashboard** | http://localhost:3000 | ⚠️ Start client server |
| **Backend API** | http://localhost:8080/api/health | ✅ Running |
| **Fuseki (SPARQL)** | http://localhost:3030 | ⚠️ Check if running |

## 🎯 Quick Test

1. **Open:** http://localhost:3000
2. You should see the "Public Transport Live Dashboard"
3. The dashboard will try to connect to the backend at http://localhost:8080

## 🐛 Troubleshooting

### Frontend shows "Cannot connect to server"
- Make sure the Spring Boot server is running (it is!)
- Check browser console (F12) for errors
- Verify: http://localhost:8080/api/health returns `{"status":"healthy"}`

### Port 3000 already in use
```bash
# Find what's using port 3000
wsl bash -c "sudo lsof -i :3000"
# Or use a different port:
python3 -m http.server 3001
# Then access: http://localhost:3001
```

### Client files not found
Make sure you're in the `client` directory when starting the server:
```bash
cd /mnt/c/Users/konst/IdeaProjects/inhn0021/client
python3 -m http.server 3000
```

## ✅ Everything Working?

Once the frontend loads at http://localhost:3000, you should see:
- Interactive map (Leaflet)
- Filter sidebar
- Data table
- Status indicators

The dashboard will automatically connect to your backend server at http://localhost:8080!

