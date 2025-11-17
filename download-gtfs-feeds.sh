#!/bin/bash
# Download and update GTFS feeds from gtfs.de
# Based on https://gtfs.de/de/feeds/

PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"
GTFS_DIR="$PROJECT_DIR/data/gtfs"
REALTIME_DIR="$PROJECT_DIR/data/realtime"
TEMP_DIR=$(mktemp -d)
trap "rm -rf $TEMP_DIR" EXIT

echo "=========================================="
echo "Downloading GTFS Feeds from gtfs.de"
echo "=========================================="
echo ""

# Create directories
mkdir -p "$GTFS_DIR" "$REALTIME_DIR"

# Free GTFS feeds from https://gtfs.de/de/feeds/
# According to the website, these are updated daily and cover next 30 days
# Based on the HTML structure, the download URL is: https://download.gtfs.de/germany/free/latest.zip

# Function to download a feed
download_feed() {
    local feed_name=$1
    local zip_url=$2
    
    echo "Checking $feed_name..."
    echo "   URL: $zip_url"
    
    # Check if we already have the file and if it's up to date
    local existing_zip="$GTFS_DIR/${feed_name}.zip"
    local needs_download=true
    
    if [ -f "$existing_zip" ]; then
        # Get remote file info (Last-Modified header)
        local remote_date=$(curl -s -I -L "$zip_url" 2>/dev/null | grep -i "last-modified:" | cut -d' ' -f2- | tr -d '\r')
        if [ ! -z "$remote_date" ]; then
            # Convert dates to timestamps for comparison
            local remote_timestamp=$(date -j -f "%a, %d %b %Y %H:%M:%S" "$remote_date" "+%s" 2>/dev/null || \
                                    date -d "$remote_date" "+%s" 2>/dev/null || echo "0")
            local local_timestamp=$(stat -f "%m" "$existing_zip" 2>/dev/null || \
                                   stat -c "%Y" "$existing_zip" 2>/dev/null || echo "0")
            
            if [ "$remote_timestamp" != "0" ] && [ "$local_timestamp" != "0" ]; then
                if [ "$local_timestamp" -ge "$remote_timestamp" ]; then
                    echo "   ✓ File is up to date (no download needed)"
                    needs_download=false
                else
                    echo "   ⚠ Remote file is newer, downloading update..."
                fi
            fi
        fi
        
        # Fallback: Check file size (if remote size differs, download)
        if [ "$needs_download" = true ]; then
            local remote_size=$(curl -s -I -L "$zip_url" 2>/dev/null | grep -i "content-length:" | cut -d' ' -f2 | tr -d '\r')
            local local_size=$(stat -f "%z" "$existing_zip" 2>/dev/null || stat -c "%s" "$existing_zip" 2>/dev/null || echo "0")
            
            if [ ! -z "$remote_size" ] && [ "$remote_size" = "$local_size" ] && [ "$remote_size" != "0" ]; then
                # Same size - check if extracted files exist and are recent
                if [ -f "$GTFS_DIR/stops.txt" ] && [ "$(find "$GTFS_DIR/stops.txt" -mtime -1 2>/dev/null)" ]; then
                    echo "   ✓ File size matches and data is recent (no download needed)"
                    needs_download=false
                fi
            fi
        fi
    fi
    
    if [ "$needs_download" = false ]; then
        return 0
    fi
    
    echo "Downloading $feed_name..."
    
    # Download with curl, following redirects
    if curl -L -f -s -o "$TEMP_DIR/${feed_name}.zip" "$zip_url" 2>/dev/null; then
        
        if [ -f "$TEMP_DIR/${feed_name}.zip" ] && [ -s "$TEMP_DIR/${feed_name}.zip" ]; then
            echo "   ✓ Downloaded $(du -h "$TEMP_DIR/${feed_name}.zip" | cut -f1)"
            
            # Extract to temporary directory
            echo "   Extracting..."
            unzip -q -o "$TEMP_DIR/${feed_name}.zip" -d "$TEMP_DIR/${feed_name}" 2>/dev/null
            
            if [ -d "$TEMP_DIR/${feed_name}" ] && [ "$(ls -A $TEMP_DIR/${feed_name}/*.txt 2>/dev/null)" ]; then
                # Backup existing data
                if [ -f "$GTFS_DIR/stops.txt" ]; then
                    echo "   Backing up existing data..."
                    mkdir -p "$GTFS_DIR/backup"
                    cp -r "$GTFS_DIR"/*.txt "$GTFS_DIR/backup/" 2>/dev/null || true
                fi
                
                # Copy/merge files
                echo "   Merging data..."
                for file in "$TEMP_DIR/${feed_name}"/*.txt; do
                    if [ -f "$file" ]; then
                        filename=$(basename "$file")
                        # Always replace files (GTFS feeds are complete, not incremental)
                        cp "$file" "$GTFS_DIR/$filename"
                    fi
                done
                
                # Save the downloaded zip for future comparison
                cp "$TEMP_DIR/${feed_name}.zip" "$GTFS_DIR/${feed_name}.zip" 2>/dev/null || true
                
                echo "   ✓ Merged $feed_name data"
                return 0
            else
                echo "   ⚠ No GTFS files found in archive"
                return 1
            fi
        else
            echo "   ⚠ Download failed or empty file"
            return 1
        fi
    else
        echo "   ⚠ Could not download (may require manual download)"
        echo "   Visit: $feed_url"
        return 1
    fi
}

# Download main feed (Deutschland gesamt - Complete Germany)
# Based on https://gtfs.de/de/feeds/ - the free feed download URL
download_feed "deutschland-gesamt" "https://download.gtfs.de/germany/free/latest.zip"

# Check if we got data
if [ -f "$GTFS_DIR/stops.txt" ]; then
    STOP_COUNT=$(wc -l < "$GTFS_DIR/stops.txt" 2>/dev/null | tr -d ' ')
    FILE_COUNT=$(ls -1 "$GTFS_DIR"/*.txt 2>/dev/null | wc -l | tr -d ' ')
    echo ""
    echo "✓ GTFS static data downloaded:"
    echo "  - $FILE_COUNT GTFS files"
    echo "  - $STOP_COUNT stops"
else
    echo ""
    echo "⚠ No GTFS static data downloaded"
    echo "  You may need to download manually from: https://gtfs.de/de/feeds/"
fi

# Download real-time feed
echo ""
echo "Downloading GTFS-RT real-time feed..."
REALTIME_URL="https://realtime.gtfs.de/realtime-free.pb"

if curl -L -f -s -o "$REALTIME_DIR/realtime-free.pb" "$REALTIME_URL" 2>/dev/null; then
    REALTIME_SIZE=$(du -h "$REALTIME_DIR/realtime-free.pb" | cut -f1)
    echo "✓ Real-time feed downloaded: $REALTIME_SIZE"
    echo "  Updated every 10 seconds (according to https://gtfs.de/de/realtime/)"
else
    echo "⚠ Could not download real-time feed"
fi

echo ""
echo "=========================================="
echo "Download complete!"
echo "=========================================="
echo ""
echo "Data location: $GTFS_DIR"
echo "Real-time data: $REALTIME_DIR"
echo ""

