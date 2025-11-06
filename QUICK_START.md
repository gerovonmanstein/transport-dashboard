# Quick Start Guide - Everything is Ready!

## ✅ What's Running

1. **Fuseki (SPARQL Endpoint)** - http://localhost:3030
2. **Spring Boot Server** - http://localhost:8080
3. **Client Dashboard** - http://localhost:3000

## 🚀 Access the Dashboard

**Open your browser and go to:** http://localhost:3000

You should see the Public Transport Dashboard with:
- Interactive map
- Filter controls
- Data table

## 🔍 Verify Everything is Working

### Check Fuseki
```bash
curl http://localhost:3030
```
Should show the Fuseki web interface.

### Check Server
```bash
curl http://localhost:8080/api/health
```
Should return: `{"status":"healthy","service":"transport-server"}`

### Check Client
Open: http://localhost:3000

## 📝 Managing Services

### View Logs
```bash
# Fuseki logs
wsl tail -f ~/fuseki.log

# Server logs
wsl tail -f ~/server.log

# Client logs
wsl tail -f ~/client.log
```

### Stop All Services
```bash
wsl bash -c "pkill -f fuseki-server; pkill -f spring-boot:run; pkill -f 'http.server 3000'"
```

### Restart Everything
```bash
wsl bash /mnt/c/Users/konst/IdeaProjects/inhn0021/start-all.sh
```

## 🎯 Next Steps

1. **Open the dashboard:** http://localhost:3000
2. **Test the API:** 
   - Health: http://localhost:8080/api/health
   - Send filters: `curl -X POST http://localhost:8080/api/filters -H "Content-Type: application/json" -d '{"station":"Berlin"}'`
3. **Explore Fuseki:** http://localhost:3030

## 🐛 Troubleshooting

### Server not responding?
```bash
wsl bash -c "cd /mnt/c/Users/konst/IdeaProjects/inhn0021/server && mvn spring-boot:run"
```

### Client not loading?
```bash
wsl bash -c "cd /mnt/c/Users/konst/IdeaProjects/inhn0021/client && python3 -m http.server 3000"
```

### Fuseki not running?
```bash
wsl bash -c "cd ~/apache-jena-fuseki-4.9.0 && ./fuseki-server --update --mem /transport"
```

## 📚 Project Structure

- `server/` - Spring Boot backend (port 8080)
- `kg-pipeline/` - RDF processing components
- `client/` - Web dashboard (port 3000)
- `start-all.sh` - Script to start everything

Everything is ready to use! 🎉

