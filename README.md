# FishCast Pro

FishCast Pro is a field tool for scoring fishing conditions at a map point in Iran. The interface is Persian and right-to-left. You pick a location, scan it, and get a bite score plus an hourly outlook. The app does not scan until you tap **بررسی این نقطه** (check this point).

The npm package name is `fishcast-pro`. The Android application id is `com.fishcast.pro`.

## How a scan works

1. **Water.** [WaterDetectorService](src/features/water-detection/services/water-detector.service.ts) looks for water inside the scan radius. Inside Iran it reads a local FlatGeobuf file (`src/assets/iran_water.fgb`). If that is not enough, it queries public Overpass endpoints. The default radius is 1 km. You can set it from 500 m to 3 km in settings.
2. **Weather.** [OpenMeteoService](src/features/weather/services/open-meteo.service.ts) loads hourly temperature, pressure, wind, and cloud cover from `api.open-meteo.com`. Results are cached for 12 hours.
3. **Bite score.** [BiophysicalBiteService](src/features/bite-engine/services/biophysical-bite.service.ts) combines five factors:

   | Factor | Weight |
   | --- | --- |
   | Barometric pressure change (6 hours) | 35% |
   | Estimated water temperature | 25% |
   | Solunar cycle | 20% |
   | Wind | 10% |
   | Cloud cover | 10% |

   The score is capped when carp water is below 10°C, trout water is above 20°C, or pressure rises sharply (more than 2.5 hPa in 6 hours).

If the point has no water, you can search for a nearby source or confirm the spot yourself. A manual confirmation still runs the weather and bite calculation.

## Species and habitats

Species: carp, trout, pike, and zander.

Habitats: shallow reservoir, deep dam, river, and coastal sea.

The map opens on Babolsar, Iran (36.6712° N, 52.6105° E).

## What you see

- A full-screen Leaflet map with GPS locate and switchable base tiles.
- A radar overlay for the scan radius, nearby water markers, and real water outlines.
- A settings dialog. Choices are saved in `localStorage` under `fish-hunter-app-state-v1`.
- A bottom sheet with the bite score, factor breakdown, hourly timeline, species and habitat selectors, and the manual water override.

## Stack

- React 18 and TypeScript
- Vite 5 (dev and preview on port 4173)
- Tailwind CSS
- Leaflet
- Capacitor 6 for Android (`webDir` is `dist`)

Live weather and remote water queries need a network connection. The project has no API keys.

## Run the web app

You need Node.js and npm.

```bash
npm install
npm run dev
```

Open `http://localhost:4173`.

| Script | What it does |
| --- | --- |
| `npm run dev` | Start the Vite dev server |
| `npm run build` | Type-check and build into `dist/` |
| `npm run preview` | Serve the production build |
| `npm run cap:sync` | Copy the web build into the Android project |
| `npm run cap:open` | Open the Android project |

## Tests

Playwright tests live in [tests/ui.spec.ts](tests/ui.spec.ts). They use the Chrome channel and expect the app at `http://localhost:4173`. The Playwright config starts `npm run preview` for you.

```bash
npx playwright test
```

## Android

Build the web app, sync it into the Capacitor project, then assemble a debug APK:

```bash
npm run build
npx cap sync android
cd android
./gradlew assembleDebug
```

On Windows, use `gradlew.bat` instead of `./gradlew`. The debug APK is written to `android/app/build/outputs/apk/debug/`.

The Persian build guide is [ANDROID_APK_BUILD_GUIDE.md](ANDROID_APK_BUILD_GUIDE.md). You need a JDK and the Android SDK. GitHub Actions ([.github/workflows/build-apk.yml](.github/workflows/build-apk.yml)) builds a debug APK on pushes to `main` and `master`, and when the workflow is started by hand.

## Project layout

```
src/
  core/            shared types and Iran geography constants
  features/
    map/           Leaflet map, tiles, and geolocation
    water-detection/  local FlatGeobuf and Overpass water search
    weather/       Open-Meteo client
    bite-engine/   bite score
    forecast-ui/   bottom sheet, gauge, timeline, and factor list
    radar/         scan overlay
  shared/          buttons, cards, and formatters
android/           Capacitor Android project
tests/             Playwright UI tests
```
