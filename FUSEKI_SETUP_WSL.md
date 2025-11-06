# Setting Up Fuseki in WSL (Manual Installation)

Since you're on WSL with ARM64 architecture, manual installation is more reliable than Docker.

## Step-by-Step Setup

### 1. Download Fuseki

```bash
cd ~
curl -L -o fuseki.tar.gz https://dlcdn.apache.org/jena/binaries/apache-jena-fuseki-4.10.0.tar.gz
```

**Alternative:** If the above doesn't work, try:
```bash
wget https://dlcdn.apache.org/jena/binaries/apache-jena-fuseki-4.10.0.tar.gz -O fuseki.tar.gz
```

### 2. Extract the Archive

```bash
tar -xzf fuseki.tar.gz
cd apache-jena-fuseki-4.10.0
```

### 3. Make the Script Executable

```bash
chmod +x fuseki-server
```

### 4. Start Fuseki

```bash
./fuseki-server --update --mem /transport
```

This will:
- Start Fuseki on port 3030
- Create the `/transport` dataset automatically
- Enable updates

### 5. Verify It's Running

Open your browser and go to: **http://localhost:3030**

You should see the Fuseki web interface.

### 6. Keep It Running

The server will run in the foreground. To run it in the background:

```bash
nohup ./fuseki-server --update --mem /transport > fuseki.log 2>&1 &
```

To stop it later:
```bash
pkill -f fuseki-server
```

## Quick Start Script

You can also create a simple script to start/stop Fuseki:

```bash
# Create start script
cat > ~/start-fuseki.sh << 'EOF'
#!/bin/bash
cd ~/apache-jena-fuseki-4.10.0
./fuseki-server --update --mem /transport
EOF

chmod +x ~/start-fuseki.sh
```

Then run: `~/start-fuseki.sh`

## Troubleshooting

### Port 3030 Already in Use
```bash
# Find what's using the port
sudo lsof -i :3030
# Or
sudo netstat -tulpn | grep 3030
```

### Permission Denied
```bash
chmod +x fuseki-server
```

### Java Not Found
```bash
# Install Java if needed
sudo apt update
sudo apt install openjdk-17-jdk
```

## Next Steps

Once Fuseki is running:
1. Verify it's accessible at http://localhost:3030
2. The `/transport` dataset should be available
3. Continue with building and running your server (Step 2 in SETUP.md)

