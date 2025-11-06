# 🚀 PLUG AND PLAY - Everything is Ready!

## ✅ All Services Are Running

Your complete setup is ready to use:

1. ✅ **Fuseki (SPARQL)** - Running on port 3030
2. ✅ **Spring Boot Server** - Running on port 8080  
3. ✅ **Client Dashboard** - Running on port 3000

## 🎯 OPEN THE DASHBOARD NOW

**👉 http://localhost:3000**

## 🔍 Quick Verification

### Test Server Health
```bash
curl http://localhost:8080/api/health
```
Expected: `{"status":"healthy","service":"transport-server"}`

### Test Fuseki
Open: http://localhost:3030

### Test Dashboard
Open: http://localhost:3000

## 📋 What You Have

- **Server** (`server/`) - Java Spring Boot backend
- **KG Pipeline** (`kg-pipeline/`) - RDF processing with Apache Jena
- **Client** (`client/`) - Interactive web dashboard
- **Fuseki** - SPARQL endpoint for knowledge graph

## 🛠️ Managing Services

### View Logs
```bash
# In WSL terminal:
tail -f ~/fuseki.log      # Fuseki logs
tail -f ~/server.log      # Server logs  
tail -f ~/client.log      # Client logs
```

### Stop Everything
```bash
wsl bash -c "pkill -f fuseki-server; pkill -f spring-boot:run; pkill -f 'http.server 3000'"
```

### Restart Server Only
```bash
wsl bash -c "cd /mnt/c/Users/konst/IdeaProjects/inhn0021/server && mvn spring-boot:run > ~/server.log 2>&1 &"
```

### Restart Client Only
```bash
wsl bash -c "cd /mnt/c/Users/konst/IdeaProjects/inhn0021/client && python3 -m http.server 3000 > ~/client.log 2>&1 &"
```

## 🎨 Using the Dashboard

1. Open http://localhost:3000
2. Enter a station name (e.g., "Berlin")
3. Select transport type
4. Choose time range
5. Click "Apply Filters"
6. View results on map and table

## 📡 API Endpoints

- `GET /api/health` - Health check
- `POST /api/filters` - Send filter criteria
- `GET /api/data` - Get filtered data

Example:
```bash
curl -X POST http://localhost:8080/api/filters \
  -H "Content-Type: application/json" \
  -d '{"station":"Berlin","transportType":"train"}'
```

## 🐛 If Something's Not Working

### Server won't start?
```bash
wsl bash -c "cd /mnt/c/Users/konst/IdeaProjects/inhn0021/server && mvn spring-boot:run"
```

### Client shows directory listing?
The client server is running. Make sure you're accessing http://localhost:3000/index.html or the server needs to be configured to serve index.html by default.

### Port already in use?
```bash
# Find what's using the port
wsl bash -c "sudo lsof -i :8080"  # Server
wsl bash -c "sudo lsof -i :3000"  # Client
wsl bash -c "sudo lsof -i :3030"  # Fuseki
```

## 🎉 You're All Set!

Everything is built, configured, and running. Just open http://localhost:3000 and start using the dashboard!

---

**Need help?** Check the logs or see README.md for detailed documentation.

