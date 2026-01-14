# 🚀 Quick Start Commands

## First Time Setup

```powershell
# 1. Navigate to mobile folder
cd "c:\Users\gero\vManstein Cloud\TUM\BPC\mobile"

# 2. Install dependencies (takes 3-5 minutes)
npm install

# 3. Start backend (in separate terminal)
cd ..
docker compose up

# 4. Start mobile app
cd mobile
npm start
```

## Daily Development

```powershell
# Start everything
docker compose up        # Terminal 1: Backend
npm start               # Terminal 2: Mobile app

# Run on devices
# Press 'a' for Android
# Press 'i' for iOS simulator
# Scan QR with phone
```

## Useful Commands

```powershell
# Clear cache and restart
npx expo start -c

# Type checking
npm run type-check

# Reinstall dependencies
rm -rf node_modules
npm install

# View backend logs
docker compose logs -f server

# Stop backend
docker compose down
```

## Testing Checklist

- [ ] Backend running at http://localhost:8080
- [ ] Mobile app started with `npm start`
- [ ] App loads on device/simulator
- [ ] Can connect to server
- [ ] Map shows stations
- [ ] Departures load correctly

## Common URLs

- **Backend API**: http://localhost:8080
- **Backend Status**: http://localhost:8080/api/status
- **Frontend Web**: http://localhost:3000

## File to Edit

- **Server URL**: `mobile/src/config/servers.ts` (line 10)
- **App Colors**: `mobile/src/theme/index.ts`
- **App Name**: `mobile/app.json`

---

**For full instructions, see `SETUP_GUIDE.md`**
