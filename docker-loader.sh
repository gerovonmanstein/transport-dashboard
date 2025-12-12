#!/bin/sh
set -e

# Data directories
GTFS_DIR="/data/gtfs"
REALTIME_DIR="/data/realtime"

mkdir -p "$GTFS_DIR" "$REALTIME_DIR"

# Install dependencies if missing (alpine)
if ! command -v curl > /dev/null; then
    apk add --no-cache curl unzip
fi

echo "=== Data Loader Started ==="

# Download GTFS Static Feed
# Deustchland Gesamt (Free)
FEED_URL="https://download.gtfs.de/germany/free/latest.zip"
ZIP_FILE="$GTFS_DIR/latest.zip"

echo "Downloading GTFS static feed..."
if [ -f "$GTFS_DIR/stops.txt" ]; then
    echo "stops.txt already exists. Skipping download for efficiency."
    # In a real production setup, we would check for updates (Last-Modified)
else
    curl -L -o "$ZIP_FILE" "$FEED_URL"
    echo "Extracting GTFS feed..."
    unzip -o "$ZIP_FILE" -d "$GTFS_DIR"
    rm "$ZIP_FILE"
    echo "GTFS static data ready."
fi

# Download GTFS Realtime (Initial)
REALTIME_URL="https://realtime.gtfs.de/realtime-free.pb"
REALTIME_FILE="$REALTIME_DIR/realtime-free.pb"

echo "Downloading initial real-time feed..."
curl -L -o "$REALTIME_FILE" "$REALTIME_URL" || echo "Warning: Could not download real-time feed."

echo "=== Data Loader Finished ==="
