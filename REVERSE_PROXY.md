# Deploying Transport Tracker Behind a Reverse Proxy

This guide covers deploying the Transport Tracker application on a fresh Ubuntu server behind a reverse proxy (Nginx, Traefik, etc.) that handles SSL termination.

## Prerequisites

- Ubuntu 25.04 server
- Domain name pointing to your server
- Reverse proxy handling SSL (Let's Encrypt)

---

## Quick Start Deployment

### 1. Install Docker

```bash
# Update system
sudo apt update && sudo apt upgrade -y

# Install Docker and Docker Compose via apt
sudo apt install docker.io docker-compose-v2 -y

# Start and enable Docker service
sudo systemctl start docker
sudo systemctl enable docker

# Add your user to docker group (logout/login required)
sudo usermod -aG docker $USER

# Verify installation
docker --version
docker compose version
```

### 2. Setup GitLab SSH Access

Since the repository is private, you need to add your server's SSH key to GitLab:

```bash
# Generate SSH key (press Enter for all prompts to use defaults)
ssh-keygen -t ed25519 -C "your-server-name"

# Display the public key
cat ~/.ssh/id_ed25519.pub
```

Copy the entire output (starts with `ssh-ed25519`).

**Add to GitLab:**
1. Go to https://gitlab.lrz.de
2. Click your profile picture → **Settings**
3. Navigate to **SSH Keys** in the left sidebar
4. Paste your public key into the "Key" field
5. Give it a title (e.g., "Ubuntu Production Server")
6. Click **Add key**

**Test the connection:**
```bash
ssh -T git@gitlab.lrz.de
```

You should see: `Welcome to GitLab, @username!`

### 3. Clone and Deploy Application

```bash
# Clone repository using SSH
git clone git@gitlab.lrz.de:gerovm/inhn0021.git transport-tracker
cd transport-tracker

# Create environment file
nano .env
```

Add your DB API credentials:
```env
DB_CLIENT_ID=your_client_id
DB_CLIENT_SECRET=your_client_secret
```

```bash
# Deploy with reverse proxy mode
docker compose -f docker-compose.yml -f docker-compose.proxy.yml up -d

# Check status
docker compose ps
```

The application will be available on `http://localhost:80`

---

## Reverse Proxy Configuration

### Nginx Configuration

Create `/etc/nginx/sites-available/transport-tracker`:

```nginx
server {
    listen 80;
    server_name your-domain.com;
    
    # Redirect to HTTPS
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name your-domain.com;
    
    # SSL certificates (managed by Certbot/Let's Encrypt)
    ssl_certificate /etc/letsencrypt/live/your-domain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/your-domain.com/privkey.pem;
    
    # SSL configuration
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;
    
    # Proxy to Docker container
    location / {
        proxy_pass http://localhost:80;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        
        # WebSocket support
        proxy_read_timeout 86400;
    }
}
```

Enable and reload:
```bash
sudo ln -s /etc/nginx/sites-available/transport-tracker /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

---

### Traefik Configuration (docker-compose)

If using Traefik as your reverse proxy, add labels to `docker-compose.proxy.yml`:

```yaml
services:
  client:
    labels:
      - "traefik.enable=true"
      - "traefik.http.routers.transport.rule=Host(`your-domain.com`)"
      - "traefik.http.routers.transport.entrypoints=websecure"
      - "traefik.http.routers.transport.tls.certresolver=letsencrypt"
      - "traefik.http.services.transport.loadbalancer.server.port=80"
```

---

## SSL Setup with Certbot (for Nginx)

```bash
# Install Certbot
sudo apt install certbot python3-certbot-nginx -y

# Obtain certificate
sudo certbot --nginx -d your-domain.com

# Auto-renewal is configured automatically
sudo certbot renew --dry-run
```

---

## Updating Application

```bash
cd transport-tracker
git pull
docker compose -f docker-compose.yml -f docker-compose.proxy.yml up -d --build
```

---

## Troubleshooting

### Check container logs
```bash
docker compose logs -f server
docker compose logs -f client
docker compose logs -f oxigraph
```

### Verify services are running
```bash
docker compose ps
```

### Test internal connectivity
```bash
# Should return JSON status
curl http://localhost:80/api/status
```

### Common Issues

**WebSocket connection fails:**
- Ensure your reverse proxy forwards `Upgrade` and `Connection` headers
- Check `proxy_read_timeout` is set high enough (86400s recommended)

**API requests return 404:**
- Verify the reverse proxy is forwarding paths correctly
- Check Nginx/proxy logs for routing errors

---

## Resource Requirements

- **CPU**: 2 vCPUs recommended (minimum 1 vCPU)
- **RAM**: 4-8GB recommended
- **Disk**: 10GB minimum
- **Swap**: 4GB recommended

---

## Monitoring

### View resource usage
```bash
docker stats
```

### Check application status
Navigate to `https://your-domain.com` - the "System Status" panel should show all services as operational.
