# 📱 Transport Tracker Mobile App

Beautiful iOS and Android mobile app for tracking German ICE/IC/EC train departures in real-time.

<p align="center">
  <img src="https://img.shields.io/badge/React_Native-0.76-61DAFB?logo=react" />
  <img src="https://img.shields.io/badge/Expo-~52.0-000020?logo=expo" />
  <img src="https://img.shields.io/badge/TypeScript-5.3-3178C6?logo=typescript" />
  <img src="https://img.shields.io/badge/iOS-14+-000000?logo=apple" />
  <img src="https://img.shields.io/badge/Android-8+-3DDC84?logo=android" />
</p>

---

## ✨ Features

- 🗺️ **Interactive Map** - View all ICE/IC/EC stations across Germany
- 🚂 **Live Departures** - Real-time departure information with automatic refresh
- ☁️ **Server Selection** - Connect to hosted or self-hosted servers
- 💾 **Offline Support** - Intelligent caching for instant loading
- 🎨 **iOS Glassmorphism** - Modern Apple-inspired design with blur effects
- 🌙 **Dark Mode** - Automatic light/dark theme switching
- 📱 **Native Feel** - Smooth animations and haptic feedback
- 🔍 **Smart Search** - Quick station lookup with autocomplete

---

## 🚀 Quick Start

### Prerequisites

- **Node.js** 18+ ([Download](https://nodejs.org/))
- **npm** or **yarn**
- **iOS**: macOS with Xcode 14+ (for iOS simulator)
- **Android**: Android Studio with SDK (for Android emulator)

### 1. Install Dependencies

```bash
cd mobile
npm install
```

### 2. Start the Backend Server

The mobile app needs your FastAPI backend running:

```bash
# In another terminal, from the project root
cd ..
docker compose up
```

The server will be available at `http://localhost:8080`

### 3. Configure Server URL

Update the default server URL in `src/config/servers.ts`:

```typescript
hosted: {
  name: 'Official Server',
  url: 'http://localhost:8080', // ← Change this for production
  // ...
}
```

**For testing on physical devices**, use your computer's local IP:
- Find your IP: `ipconfig` (Windows) or `ifconfig` (Mac/Linux)
- Example: `http://192.168.1.100:8080`

### 4. Start the App

```bash
npm start
```

This will open the Expo development tools. You can then:

#### Option A: Use Expo Go (Recommended for Testing)

1. Install **Expo Go** on your phone:
   - [iOS App Store](https://apps.apple.com/app/expo-go/id982107779)
   - [Google Play Store](https://play.google.com/store/apps/details?id=host.exp.exponent)

2. Scan the QR code shown in the terminal

#### Option B: Use iOS Simulator (macOS only)

```bash
npm run ios
```

#### Option C: Use Android Emulator

```bash
npm run android
```

---

## 📁 Project Structure

```
mobile/
├── App.tsx                      # Main app entry point
├── app.json                     # Expo configuration
├── package.json                 # Dependencies
├── tsconfig.json                # TypeScript config
│
├── src/
│   ├── screens/                 # App screens
│   │   ├── WelcomeScreen.tsx    # Server configuration
│   │   ├── MainScreen.tsx       # Bottom tab navigation
│   │   ├── MapScreen.tsx        # Station map view
│   │   └── DeparturesScreen.tsx # Departure list
│   │
│   ├── components/              # Reusable components
│   │   ├── GlassPanel.tsx       # iOS glassmorphism panel
│   │   ├── DepartureItem.tsx    # Departure list item
│   │   └── States.tsx           # Loading/error/empty states
│   │
│   ├── services/                # Business logic
│   │   ├── api.ts               # FastAPI client
│   │   └── cache.ts             # Offline caching
│   │
│   ├── config/                  # Configuration
│   │   └── servers.ts           # Server URLs
│   │
│   ├── theme/                   # Design system
│   │   └── index.ts             # Colors, typography, spacing
│   │
│   └── navigation/              # Navigation setup
│       └── AppNavigator.tsx
│
└── assets/                      # Images and fonts
```

---

## 🎨 Design System

### Colors

- **Primary**: iOS Blue (#007AFF)
- **Success**: iOS Green (#34C759)
- **Warning**: iOS Orange (#FF9500)
- **Danger**: iOS Red (#FF3B30)

### Typography

Following iOS design guidelines with SF Pro font metrics:
- Large Title: 34pt/Bold
- Title 1: 28pt/Bold
- Headline: 17pt/Semibold
- Body: 17pt/Regular

### Glassmorphism

The app features modern iOS glassmorphism with:
- Translucent backgrounds (80% blur intensity)
- Subtle shadows and depth layering
- Automatic light/dark mode adaptation

---

## 🔧 Configuration

### Server Options

#### Option 1: Hosted Server (Default)

Edit `src/config/servers.ts`:

```typescript
hosted: {
  url: 'https://api.yourdomain.com', // Your production server
}
```

#### Option 2: Self-Hosted

Users can enter their own server URL in the app. The URL must:
- Be a valid HTTP/HTTPS URL
- In production builds, HTTPS is required
- In development, HTTP is allowed for local testing

### API Endpoints

The app expects these endpoints on your server:

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/` | GET | Health check |
| `/api/stations` | GET | All stations |
| `/api/autocomplete` | GET | Station search |
| `/api/departures` | GET | Station departures |
| `/api/status` | GET | Server status |
| `/api/gtfs-stats` | GET | GTFS statistics |

---

## 📦 Caching Strategy

### Tier 1: Static Data (24h cache)
- ✅ Station list and coordinates
- ✅ Station metadata

### Tier 2: Semi-Static Data (Persistent)
- ✅ Favorite stations
- ✅ Server configuration

### Tier 3: Real-Time Data (No cache)
- 🔄 Live departures (auto-refresh every 60s)
- 🔄 Real-time delays

**Cache Storage**: AsyncStorage (~5 MB max)

---

## 🛠️ Development

### Run Type Checking

```bash
npm run type-check
```

### Clear Cache and Restart

```bash
npx expo start -c
```

### Debug on Device

1. Enable **Developer Mode** on your device
2. Shake device to open developer menu
3. Enable **Remote JS Debugging** or **Fast Refresh**

### Common Issues

#### "Unable to connect to server"

- ✅ Check that backend is running: `docker compose ps`
- ✅ Verify server URL in `servers.ts`
- ✅ For physical devices, use local IP not `localhost`
- ✅ Check firewall allows port 8080

#### "Module not found" errors

```bash
# Clear node_modules and reinstall
rm -rf node_modules
npm install
```

#### iOS build fails

```bash
# Clean iOS build
cd ios
pod install
cd ..
```

---

## 📱 Building for Production

### iOS (requires macOS + Apple Developer Account)

```bash
# Install EAS CLI
npm install -g eas-cli

# Login to Expo
eas login

# Configure build
eas build:configure

# Build for App Store
eas build --platform ios
```

### Android

```bash
# Build APK for testing
eas build --platform android --profile preview

# Build for Google Play Store
eas build --platform android --profile production
```

---

## 🚢 Deployment Checklist

Before deploying to production:

- [ ] Update `app.json` with correct bundle identifiers
- [ ] Set production server URL in `servers.ts`
- [ ] Add app icon and splash screen to `assets/`
- [ ] Configure privacy policy URL (required by App Store)
- [ ] Test on physical iOS and Android devices
- [ ] Enable error tracking (e.g., Sentry)
- [ ] Set up CI/CD for automated builds
- [ ] Submit to App Store Connect / Google Play Console

---

## 📊 Performance

- **App Size**: ~15-20 MB (compressed)
- **Cold Start**: <2s on modern devices
- **Cached Data**: ~5 MB max
- **Memory Usage**: <100 MB average

---

## 🔐 Security

- ✅ HTTPS enforced in production builds
- ✅ No sensitive data stored locally
- ✅ Server URL validation
- ✅ Secure AsyncStorage for preferences

---

## 🤝 Contributing

1. Create a new branch: `git checkout -b feature/my-feature`
2. Make changes and test thoroughly
3. Run type checking: `npm run type-check`
4. Commit: `git commit -m "Add feature"`
5. Push: `git push origin feature/my-feature`
6. Open a Pull Request

---

## 📄 License

This project is part of the Transport Knowledge Graph Dashboard.

---

## 🆘 Support

### Documentation

- [Expo Docs](https://docs.expo.dev/)
- [React Native Docs](https://reactnative.dev/)
- [React Navigation](https://reactnavigation.org/)

### Need Help?

- Check the troubleshooting section above
- Review server logs: `docker compose logs -f server`
- Open an issue with:
  - Device info (iOS/Android version)
  - Error messages or screenshots
  - Steps to reproduce

---

## 🎯 Roadmap

- [x] Basic map and departure views
- [x] Server configuration
- [x] Offline caching
- [x] iOS glassmorphism design
- [ ] Push notifications for delays
- [ ] Route visualization on map
- [ ] Favorite stations widget
- [ ] Trip planning
- [ ] Regional train support

---

**Built with ❤️ using React Native & Expo**
