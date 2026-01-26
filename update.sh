#!/bin/bash

# Navigate to the directory where this script is located
cd "$(dirname "$0")"

echo "=========================================="
echo "Starting Update: $(date)"
echo "=========================================="

# 1. Pull the latest code
echo "⬇️  Pulling latest changes from Git..."
git pull

# 2. Rebuild and restart containers
# --build: Rebuilds images if Dockerfile changed
# --remove-orphans: Removes containers for services not in the compose file anymore
echo "🚀 Rebuilding and restarting containers..."

# Check if --proxy flag is passed for reverse proxy deployment
if [[ "$1" == "--proxy" ]]; then
    echo "📦 Deploying in REVERSE PROXY mode (Caddy disabled)..."
    docker compose -f docker-compose.yml -f docker-compose.proxy.yml up -d --build --remove-orphans
else
    echo "📦 Deploying in STANDALONE mode (with Caddy SSL)..."
    docker compose up -d --build --remove-orphans
fi

# 3. Clean up unused images to save disk space (Critical for Free Tier)
echo "🧹 Cleaning up old Docker images..."
docker image prune -f

echo "✅ Update Complete: $(date)"
echo "=========================================="
