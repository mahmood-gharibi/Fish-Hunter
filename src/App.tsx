import React, { useState, useEffect, useRef } from 'react';
import { Activity, MapPinned, Radar, RotateCcw, ScanLine, Settings2, Timer, Waves, X } from 'lucide-react';
import { GeoLocation, WaterDetectionResult, BiteCalculationResult, HourlyForecastItem, TargetFishSpecies, HabitatType } from './core/types/forecast';
import { FullscreenMap } from './features/map/components/FullscreenMap';
import { TileProvider } from './features/map/components/TileLayerSwitch';
import { GeolocationService } from './features/map/services/geolocation.service';
import { SonarOverlay } from './features/radar/components/SonarOverlay';
import { WaterDetectorService } from './features/water-detection/services/water-detector.service';
import { OpenMeteoService } from './features/weather/services/open-meteo.service';
import { BiophysicalBiteService } from './features/bite-engine/services/biophysical-bite.service';
import { BottomSheet } from './features/forecast-ui/components/BottomSheet';

const DEFAULT_WATER_RESULT: WaterDetectionResult = {
  hasWater: true,
  detectionStatus: 'confirmed',
  waterBodyName: 'آب‌بندان بابلسر',
  type: 'reservoir',
  confidence: 0.95,
  distanceMeters: 0,
};

const STORAGE_KEY = 'fish-hunter-app-state-v1';
const SCAN_DISPLAY_SECONDS = 5;
const DEFAULT_SCAN_SETTINGS = {
  scanRadiusMeters: 1000,
  showWaterMarkers: true,
  autoFocusOnWater: true,
  showScanArea: true,
  showNearbyWaterSources: true,
  scanOpacity: 55,
  scanAnimation: true,
};

const readStoredState = () => {
  if (typeof window === 'undefined') {
    return null;
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const App: React.FC = () => {
  const persistedState = readStoredState();
  const [coords, setCoords] = useState<GeoLocation>(persistedState?.coords || { lat: 36.6712, lng: 52.6105, title: 'آب‌بندان بابلسر' });
  const [currentTile, setCurrentTile] = useState<TileProvider>(persistedState?.currentTile || 'base');
  const [isLocating, setIsLocating] = useState<boolean>(false);
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [analysisError, setAnalysisError] = useState<boolean>(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [species, setSpecies] = useState<TargetFishSpecies>(persistedState?.species || 'carp');
  const [habitat, setHabitat] = useState<HabitatType>(persistedState?.habitat || 'shallow_reservoir');
  const [mapZoom, setMapZoom] = useState<number>(persistedState?.mapZoom || 14);
  const [mapFocusRequest, setMapFocusRequest] = useState<{ lat: number; lng: number; zoom: number; fitRadiusMeters?: number } | null>(null);
  const [showNoWaterAlert, setShowNoWaterAlert] = useState<boolean>(false);
  const [lastValidWaterResult, setLastValidWaterResult] = useState<WaterDetectionResult>(DEFAULT_WATER_RESULT);
  const [fallbackWaterCoords, setFallbackWaterCoords] = useState<GeoLocation | null>(null);
  const [nearestWaterSuggestion, setNearestWaterSuggestion] = useState<GeoLocation | null>(null);
  const [scanRadiusMeters, setScanRadiusMeters] = useState<number>(persistedState?.scanRadiusMeters ?? DEFAULT_SCAN_SETTINGS.scanRadiusMeters);
  const [showWaterMarkers, setShowWaterMarkers] = useState<boolean>(persistedState?.showWaterMarkers ?? DEFAULT_SCAN_SETTINGS.showWaterMarkers);
  const [autoFocusOnWater, setAutoFocusOnWater] = useState<boolean>(persistedState?.autoFocusOnWater ?? DEFAULT_SCAN_SETTINGS.autoFocusOnWater);
  const [showScanArea, setShowScanArea] = useState<boolean>(persistedState?.showScanArea ?? DEFAULT_SCAN_SETTINGS.showScanArea);
  const [showNearbyWaterSources, setShowNearbyWaterSources] = useState<boolean>(persistedState?.showNearbyWaterSources ?? DEFAULT_SCAN_SETTINGS.showNearbyWaterSources);
  const [scanOpacity, setScanOpacity] = useState<number>(persistedState?.scanOpacity ?? DEFAULT_SCAN_SETTINGS.scanOpacity);
  const [scanAnimation, setScanAnimation] = useState<boolean>(persistedState?.scanAnimation ?? DEFAULT_SCAN_SETTINGS.scanAnimation);
  const [persistentWaterSources, setPersistentWaterSources] = useState<GeoLocation[]>([]);
  const [hasSelectedPoint, setHasSelectedPoint] = useState<boolean>(false);
  const [lastScannedCoords, setLastScannedCoords] = useState<GeoLocation | null>(null);
  const [hasRevealedWaterSources, setHasRevealedWaterSources] = useState<boolean>(false);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const settingsDialogRef = useRef<HTMLDialogElement>(null);
  const [scanPulse, setScanPulse] = useState<{ coords: GeoLocation; color: 'green' | 'red'; radiusMeters: number; displaySeconds: number; sources?: GeoLocation[]; showWaterMarkers?: boolean } | null>(null);

  const hasCurrentPointBeenScanned = !!lastScannedCoords && Math.abs(lastScannedCoords.lat - coords.lat) < 1e-7 && Math.abs(lastScannedCoords.lng - coords.lng) < 1e-7;

  const [waterResult, setWaterResult] = useState<WaterDetectionResult>(DEFAULT_WATER_RESULT);

  const [biteResult, setBiteResult] = useState<BiteCalculationResult | null>(null);
  const [hourlyItems, setHourlyItems] = useState<HourlyForecastItem[]>([]);
  const futureHourlyItems = hourlyItems.filter(item => {
    const itemTime = new Date(item.timestamp);
    return !Number.isNaN(itemTime.getTime()) && itemTime >= new Date();
  });
  const bestHour = futureHourlyItems.reduce<HourlyForecastItem | null>(
    (best, item) => (!best || item.biteScore > best.biteScore ? item : best),
    null,
  );

  useEffect(() => {
    if (!scanPulse) return;
    const timer = window.setTimeout(() => setScanPulse(null), 5000);
    return () => window.clearTimeout(timer);
  }, [scanPulse]);

  useEffect(() => {
    const dialog = settingsDialogRef.current;
    if (!dialog) return;

    if (settingsOpen && !dialog.open) dialog.showModal();
    if (!settingsOpen && dialog.open) dialog.close();
  }, [settingsOpen]);

  useEffect(() => {
    if (!hasSelectedPoint) {
      setHasRevealedWaterSources(false);
      setPersistentWaterSources([]);
      return;
    }

    if (!hasCurrentPointBeenScanned) {
      setHasRevealedWaterSources(false);
      setPersistentWaterSources([]);
      return;
    }

    let cancelled = false;
    if (!showNearbyWaterSources) {
      setHasRevealedWaterSources(false);
      return () => { cancelled = true; };
    }

    setHasRevealedWaterSources(true);
    WaterDetectorService.findWaterSourcesInRadius(coords, scanRadiusMeters).then(sources => {
      if (!cancelled) setPersistentWaterSources(sources);
    }).catch(() => {
      if (!cancelled) setPersistentWaterSources([]);
    });

    return () => { cancelled = true; };
  }, [coords.lat, coords.lng, scanRadiusMeters, showNearbyWaterSources, hasSelectedPoint, hasCurrentPointBeenScanned]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const snapshot = {
      coords,
      currentTile,
      mapZoom,
      species,
      habitat,
      scanRadiusMeters,
      showWaterMarkers,
      autoFocusOnWater,
      showScanArea,
      showNearbyWaterSources,
      scanOpacity,
      scanAnimation,
    };

    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  }, [coords, currentTile, mapZoom, species, habitat, scanRadiusMeters, showWaterMarkers, autoFocusOnWater, showScanArea, showNearbyWaterSources, scanOpacity, scanAnimation]);

  const resetScanSettings = () => {
    setScanRadiusMeters(DEFAULT_SCAN_SETTINGS.scanRadiusMeters);
    setShowWaterMarkers(DEFAULT_SCAN_SETTINGS.showWaterMarkers);
    setAutoFocusOnWater(DEFAULT_SCAN_SETTINGS.autoFocusOnWater);
    setShowScanArea(DEFAULT_SCAN_SETTINGS.showScanArea);
    setShowNearbyWaterSources(DEFAULT_SCAN_SETTINGS.showNearbyWaterSources);
    setScanOpacity(DEFAULT_SCAN_SETTINGS.scanOpacity);
    setScanAnimation(DEFAULT_SCAN_SETTINGS.scanAnimation);
  };

  const runDeepDiagnostics = async (targetCoords: GeoLocation, waterOverride?: WaterDetectionResult) => {
    setIsScanning(true);
    setAnalysisError(false);

    try {
      const waterStatus = waterOverride || await WaterDetectorService.evaluateHydrography(targetCoords);
      const nearbySources = await WaterDetectorService.findWaterSourcesInRadius(targetCoords, scanRadiusMeters);
      setWaterResult(waterStatus);
      setPersistentWaterSources(nearbySources);
      setLastScannedCoords(targetCoords);
      setHasRevealedWaterSources(true);
      setScanPulse({ coords: targetCoords, color: waterStatus.hasWater ? 'green' : 'red', radiusMeters: scanRadiusMeters, displaySeconds: SCAN_DISPLAY_SECONDS, sources: nearbySources, showWaterMarkers: showWaterMarkers && showNearbyWaterSources });

      if (!waterStatus.hasWater) {
        setShowNoWaterAlert(true);
        setBiteResult(null);
        setHourlyItems([]);
        setIsScanning(false);
        return;
      }

      setLastValidWaterResult(waterStatus);
      setShowNoWaterAlert(false);

      const weatherData = await OpenMeteoService.fetchMetrics(targetCoords);
      const calculation = BiophysicalBiteService.calculate(weatherData.current, species, habitat);
      setBiteResult(calculation);

      const calculatedHourly = weatherData.hourly
        .filter(item => {
          const itemTime = new Date(item.timestamp);
          return !Number.isNaN(itemTime.getTime()) && itemTime >= new Date();
        })
        .map(item => ({
          ...item,
          biteScore: Math.min(100, Math.max(10, Math.round(calculation.totalBiteScore + (item.pressureDelta > 0 ? -12 : 10)))),
        }));
      setHourlyItems(calculatedHourly);
      setLastUpdated(new Date());
    } catch (err) {
      console.error('Error running diagnostics:', err);
      setAnalysisError(true);
      setShowNoWaterAlert(false);
    } finally {
      setTimeout(() => {
        setIsScanning(false);
      }, 1500);
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const orientation = (window as Window & {
      screen?: Screen & { orientation?: { type?: string } };
    }).screen?.orientation;

    if (orientation && typeof (orientation as ScreenOrientation & { lock?: (orientation: string) => Promise<void> }).lock === 'function') {
      (orientation as ScreenOrientation & { lock?: (orientation: string) => Promise<void> }).lock?.('portrait').catch(() => undefined);
    }
  }, []);

  const handleLocateMe = async () => {
    setIsLocating(true);
    try {
      const position = await GeolocationService.getCurrentPosition();
      setCoords(position);
      setHasSelectedPoint(true);
      setLastScannedCoords(null);
      setHasRevealedWaterSources(false);
      setMapFocusRequest({ lat: position.lat, lng: position.lng, zoom: 15 });
    } finally {
      setIsLocating(false);
    }
  };

  const handleCheckPoint = async () => {
    setHasSelectedPoint(true);
    setLastScannedCoords(coords);
    setMapFocusRequest({ lat: coords.lat, lng: coords.lng, zoom: 14, fitRadiusMeters: scanRadiusMeters });
    await runDeepDiagnostics(coords);
  };

  const handleManualOverride = () => {
    const manuallyConfirmedWater: WaterDetectionResult = {
      hasWater: true,
      detectionStatus: 'confirmed',
      waterBodyName: 'محل ماهیگیری تأییدشده توسط کاربر',
      type: 'manual_override',
      confidence: 1.0,
      distanceMeters: 0,
    };
    setLastValidWaterResult(manuallyConfirmedWater);
    setWaterResult(manuallyConfirmedWater);
    setShowNoWaterAlert(false);
    setFallbackWaterCoords(null);
    runDeepDiagnostics(coords, manuallyConfirmedWater);
  };

  const handleDismissNoWater = () => {
    setShowNoWaterAlert(false);
    setFallbackWaterCoords(null);
    setNearestWaterSuggestion(null);
    setWaterResult(lastValidWaterResult);
  };

  const handleFindNearbyWater = async () => {
    const nearest = await WaterDetectorService.findNearestWaterSource(coords);

    if (!nearest) {
      setFallbackWaterCoords(null);
      setNearestWaterSuggestion(null);
      setShowNoWaterAlert(true);
      const noWaterSources = await WaterDetectorService.findWaterSourcesInRadius(coords, scanRadiusMeters);
      setScanPulse({ coords, color: 'red', radiusMeters: scanRadiusMeters, displaySeconds: SCAN_DISPLAY_SECONDS, sources: noWaterSources, showWaterMarkers: showWaterMarkers && showNearbyWaterSources });
      return;
    }

    const suggestedWaterResult: WaterDetectionResult = {
      hasWater: true,
      detectionStatus: 'confirmed',
      waterBodyName: nearest.title || 'منبع آب پیشنهادی برای صید',
      type: 'reservoir',
      confidence: 0.82,
      distanceMeters: Math.round(WaterDetectorService.calculateDistanceMeters(coords, nearest)),
    };

    setFallbackWaterCoords(nearest);
    setNearestWaterSuggestion(nearest);
    setLastValidWaterResult(suggestedWaterResult);
    setWaterResult(suggestedWaterResult);
    setShowNoWaterAlert(false);
    if (autoFocusOnWater) {
      setMapFocusRequest({ lat: nearest.lat, lng: nearest.lng, zoom: 14 });
    }
    const nearbySources = await WaterDetectorService.findWaterSourcesInRadius(nearest, scanRadiusMeters);
    setPersistentWaterSources(nearbySources);
    setHasRevealedWaterSources(true);
    setScanPulse({ coords: nearest, color: 'green', radiusMeters: scanRadiusMeters, displaySeconds: SCAN_DISPLAY_SECONDS, sources: nearbySources, showWaterMarkers: showWaterMarkers && showNearbyWaterSources });
  };

  const handleAnalyzeSuggestedWater = async () => {
    if (!nearestWaterSuggestion) return;

    const suggestedWaterResult: WaterDetectionResult = {
      hasWater: true,
      detectionStatus: 'confirmed',
      waterBodyName: nearestWaterSuggestion.title || 'منبع آب پیشنهادی برای صید',
      type: 'reservoir',
      confidence: 0.82,
      distanceMeters: Math.round(WaterDetectorService.calculateDistanceMeters(coords, nearestWaterSuggestion)),
    };

    setWaterResult(suggestedWaterResult);
    setLastValidWaterResult(suggestedWaterResult);
    await runDeepDiagnostics(nearestWaterSuggestion, suggestedWaterResult);
  };

  return (
    <div className="app-shell relative h-screen min-h-screen w-screen max-w-full overflow-hidden bg-marine-950 font-vazir">
      <FullscreenMap
        selectedCoords={coords}
        suggestedCoords={fallbackWaterCoords}
        onSelectCoords={c => {
          setCoords(c);
          setHasSelectedPoint(true);
          setLastScannedCoords(null);
          setHasRevealedWaterSources(false);
        }}
        onLocateMe={handleLocateMe}
        isLocating={isLocating}
        currentTile={currentTile}
        onChangeTile={t => setCurrentTile(t)}
        onMapZoomChange={setMapZoom}
        mapFocusRequest={mapFocusRequest}
        onMapFocusHandled={() => setMapFocusRequest(null)}
        scanPulse={scanPulse}
        scanOverlay={{
          coords,
          radiusMeters: scanRadiusMeters,
          sources: hasSelectedPoint && hasCurrentPointBeenScanned && hasRevealedWaterSources && showNearbyWaterSources ? persistentWaterSources : [],
          showWaterMarkers: hasSelectedPoint && hasCurrentPointBeenScanned && showNearbyWaterSources && showWaterMarkers,
          opacity: scanOpacity / 100,
          animate: scanAnimation,
          visible: showScanArea && hasSelectedPoint,
        }}
        onSettingsToggle={() => setSettingsOpen(value => !value)}
      />

      <header className="field-hud" aria-label="اطلاعات نقطه صید">
        <div className="field-hud__brand">
          <span className="field-hud__mark"><Waves aria-hidden="true" /></span>
          <span className="field-hud__wordmark">FISHCAST<small>FIELD NOTES / IRAN</small></span>
          <span className="field-hud__live"><i aria-hidden="true" />ACTIVE</span>
        </div>
        <div className="field-hud__place">
          <div>
            <p>نقطه فعال</p>
            <h1>{coords.title || 'موقعیت انتخابی'}</h1>
          </div>
          <span className="field-hud__coordinates" dir="ltr">
            {Math.abs(coords.lat).toFixed(4)}° {coords.lat >= 0 ? 'N' : 'S'}<br />
            {Math.abs(coords.lng).toFixed(4)}° {coords.lng >= 0 ? 'E' : 'W'}
          </span>
        </div>
        <div className="field-hud__footer">
          <span><MapPinned aria-hidden="true" />{waterResult.hasWater ? waterResult.waterBodyName : 'آب هنوز بررسی نشده'}</span>
          <span>ZOOM {mapZoom}</span>
        </div>
      </header>

      <SonarOverlay isScanning={isScanning} statusText="در حال واکشی و آنالیز..." />

      <dialog
        ref={settingsDialogRef}
        className="settings-dialog"
        aria-labelledby="settings-title"
        onClose={() => setSettingsOpen(false)}
        onClick={event => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
      >
          <div className="settings-dialog__panel">
            <div className="settings-dialog__header">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-cyan-brand">FISHCAST / SETTINGS</p>
                  <h3 id="settings-title" className="mt-2 text-2xl font-black text-slate-50">تنظیمات نقشه</h3>
                  <p className="mt-1 text-xs text-slate-400">تغییرات به‌صورت خودکار ذخیره می‌شوند</p>
                </div>
                <form method="dialog">
                  <button type="submit" className="settings-dialog__close" aria-label="بستن تنظیمات"><X className="h-4 w-4" /></button>
                </form>
              </div>
            </div>

            <div className="settings-dialog__content">
              <section className="rounded-2xl border border-cyan-brand/30 bg-cyan-brand/[.08] p-4 shadow-lg shadow-cyan-brand/5" aria-labelledby="search-settings-title">
                <div className="flex items-center gap-3">
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-cyan-neon/40 bg-marine-950/50 text-cyan-neon"><Radar className="h-5 w-5" /></div>
                  <div><span className="text-[10px] font-black tracking-[0.16em] text-cyan-neon/70">SEARCH & ANALYSIS</span><h4 id="search-settings-title" className="mt-1 text-base font-black text-slate-50">جست‌وجو و تحلیل</h4></div>
                </div>
                <label className="block text-[11px] text-slate-300">
                  <div className="mb-2 mt-5 flex items-center justify-between gap-3">
                    <span>شعاع اسکن</span>
                    <strong className="text-cyan-neon">{scanRadiusMeters} متر</strong>
                  </div>
                  <input type="range" min={500} max={3000} step={100} value={scanRadiusMeters} onChange={event => setScanRadiusMeters(Number(event.target.value))} className="h-2 w-full cursor-pointer accent-cyan-brand" />
                </label>
                <div className="mt-4 space-y-2">
                  <label className="group grid min-h-[3.55rem] grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-white/10 bg-marine-950/30 px-3 py-2.5 text-slate-200 transition-colors hover:border-cyan-brand/40 hover:bg-cyan-brand/[.08]"><span className="grid h-7 w-7 place-items-center rounded-lg bg-white/[.06] text-slate-400 group-hover:text-cyan-neon"><Timer className="h-4 w-4" /></span><span><b className="block text-xs">تمرکز خودکار روی منبع پیشنهادی</b><small className="mt-1 block text-[10px] text-slate-500">پس از یافتن منبع، نقشه جابه‌جا شود</small></span><input className="h-5 w-5 accent-cyan-brand" type="checkbox" checked={autoFocusOnWater} onChange={() => setAutoFocusOnWater(value => !value)} /></label>
                </div>
              </section>

              <section className="rounded-2xl border border-amber-gold/30 bg-amber-gold/[.08] p-4 shadow-lg shadow-amber-gold/5" aria-labelledby="water-settings-title">
                <div className="flex items-center gap-3">
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-amber-gold/40 bg-marine-950/50 text-amber-gold"><Waves className="h-5 w-5" /></div>
                  <div><span className="text-[10px] font-black tracking-[0.16em] text-amber-gold/70">WATER SOURCES</span><h4 id="water-settings-title" className="mt-1 text-base font-black text-slate-50">نمایش منابع آب</h4></div>
                </div>
                <div className="mt-4 space-y-2">
                  <label className="group grid min-h-[3.55rem] grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-amber-gold/20 bg-amber-gold/[.06] px-3 py-2.5 text-slate-200 transition-colors hover:border-amber-gold/40"><span className="grid h-7 w-7 place-items-center rounded-lg bg-white/[.06] text-amber-gold"><MapPinned className="h-4 w-4" /></span><span><b className="block text-xs">نمایش منابع آب نزدیک</b><small className="mt-1 block text-[10px] text-slate-500">منابع آب اطراف روی نقشه قابل مشاهده باشند</small></span><input aria-label="نمایش منابع آب نزدیک" data-testid="nearby-water-toggle" className="h-5 w-5 accent-amber-gold" type="checkbox" checked={showNearbyWaterSources} onChange={() => setShowNearbyWaterSources(value => !value)} /></label>
                  <label className={`group grid min-h-[3.55rem] grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border px-3 py-2.5 text-slate-200 transition-colors ${showNearbyWaterSources && hasSelectedPoint ? 'border-amber-gold/20 bg-amber-gold/[.06] hover:border-amber-gold/40' : 'cursor-not-allowed border-white/5 bg-white/[.02] opacity-45'}`}><span className="grid h-7 w-7 place-items-center rounded-lg bg-white/[.06] text-amber-gold"><MapPinned className="h-4 w-4" /></span><span><b className="block text-xs">نمایش شکل واقعی منابع آب</b><small className="mt-1 block text-[10px] text-slate-500">رودخانه، دریاچه و آب‌بندان به‌صورت مرز واقعی</small></span><input aria-label="نمایش شکل واقعی منابع آب" data-testid="water-boundary-toggle" className="h-5 w-5 accent-amber-gold" type="checkbox" checked={showWaterMarkers && showNearbyWaterSources && hasSelectedPoint} disabled={!showNearbyWaterSources || !hasSelectedPoint} onChange={() => {
                    if (!showNearbyWaterSources || !hasSelectedPoint) return;
                    setShowWaterMarkers(value => !value);
                  }} /></label>
                </div>
              </section>

              <section className="rounded-2xl border border-violet-400/25 bg-violet-500/[.06] p-4" aria-labelledby="map-settings-title">
                <div className="flex items-center gap-3">
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-violet-300/30 bg-marine-950/50 text-violet-200"><Settings2 className="h-5 w-5" /></div>
                  <div><span className="text-[10px] font-black tracking-[0.16em] text-violet-200/70">MAP DISPLAY</span><h4 id="map-settings-title" className="mt-1 text-base font-black text-slate-50">ظاهر نقشه</h4></div>
                </div>
                <div className="mt-4 space-y-2">
                  <label className="group grid min-h-[3.55rem] grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-white/10 bg-marine-950/30 px-3 py-2.5 text-slate-200 transition-colors hover:border-violet-300/40"><span className="grid h-7 w-7 place-items-center rounded-lg bg-white/[.06] text-violet-200"><ScanLine className="h-4 w-4" /></span><span><b className="block text-xs">نمایش محدوده جست‌وجو</b><small className="mt-1 block text-[10px] text-slate-500">حلقه محدوده روی نقشه باقی بماند</small></span><input className="h-5 w-5 accent-violet-300" type="checkbox" checked={showScanArea} onChange={() => setShowScanArea(value => !value)} /></label>
                  <label className="group grid min-h-[3.55rem] grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-white/10 bg-marine-950/30 px-3 py-2.5 text-slate-200 transition-colors hover:border-violet-300/40"><span className="grid h-7 w-7 place-items-center rounded-lg bg-white/[.06] text-violet-200"><Activity className="h-4 w-4" /></span><span><b className="block text-xs">انیمیشن رادار</b><small className="mt-1 block text-[10px] text-slate-500">پرتو چرخان و موج‌های اسکن</small></span><input className="h-5 w-5 accent-violet-300" type="checkbox" checked={scanAnimation} onChange={() => setScanAnimation(value => !value)} /></label>
                </div>
                <label className={`mt-4 block text-[11px] text-slate-300 ${showScanArea ? '' : 'pointer-events-none opacity-45'}`}><div className="mb-2 flex items-center justify-between gap-3"><span>شفافیت محدوده جست‌وجو</span><strong className="text-violet-200">{scanOpacity}%</strong></div><input type="range" min={15} max={90} step={5} value={scanOpacity} disabled={!showScanArea} onChange={event => setScanOpacity(Number(event.target.value))} className="h-2 w-full cursor-pointer accent-violet-300" /></label>
              </section>

              <button type="button" onClick={resetScanSettings} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[.03] text-xs font-bold text-slate-300 transition-colors hover:border-cyan-brand/40 hover:text-cyan-neon focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-neon"><RotateCcw className="h-4 w-4" /> بازنشانی تنظیمات</button>
            </div>
          </div>
      </dialog>

      <BottomSheet
        waterResult={waterResult}
        biteResult={biteResult}
        hourlyItems={hourlyItems}
        species={species}
        onSelectSpecies={s => setSpecies(s)}
        habitat={habitat}
        onSelectHabitat={h => setHabitat(h)}
        onManualOverrideWater={handleManualOverride}
        onRetry={() => runDeepDiagnostics(coords)}
        onCheckPoint={handleCheckPoint}
        isScanning={isScanning}
        analysisError={analysisError}
        lastUpdated={lastUpdated}
        selectedCoords={coords}
        bestHour={bestHour}
        showNoWaterAlert={showNoWaterAlert}
        onDismissNoWater={handleDismissNoWater}
        onFindNearbyWater={handleFindNearbyWater}
        suggestedWaterCoords={nearestWaterSuggestion}
        onAnalyzeSuggestedWater={handleAnalyzeSuggestedWater}
      />
    </div>
  );
};