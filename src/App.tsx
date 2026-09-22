import React, { useState, useEffect } from 'react';
import markerSvgRaw from './assets/marker.svg?raw';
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

type FishMarkerColor = 'red' | 'green' | 'blue' | 'amber' | 'purple' | 'navy' | 'crimson' | 'slate';

const colorMap: Record<FishMarkerColor, string> = {
  red: '#ef4444',
  green: '#22c55e',
  blue: '#2563eb',
  amber: '#f59e0b',
  purple: '#8b5cf6',
  navy: '#0f172a',
  crimson: '#dc2626',
  slate: '#475569',
};

const renderMarkerPreview = (color: FishMarkerColor) => {
  const svgMarkup = markerSvgRaw
    .replace(/fill="#000000"/gi, `fill="${colorMap[color]}"`)
    .replace(/fill-rule="evenodd"/gi, 'fill-rule="evenodd"');

  return <span dangerouslySetInnerHTML={{ __html: svgMarkup }} />;
};

const FISH_MARKER_COLORS: Array<{ key: FishMarkerColor; label: string; dark?: boolean }> = [
  { key: 'red', label: 'قرمز' },
  { key: 'green', label: 'سبز' },
  { key: 'blue', label: 'آبی' },
  { key: 'amber', label: 'طلایی' },
  { key: 'purple', label: 'بنفش' },
  { key: 'navy', label: 'مشکی', dark: true },
  { key: 'crimson', label: 'قرمز تیره' },
  { key: 'slate', label: 'خاکستری', dark: true },
];

const STORAGE_KEY = 'fish-hunter-app-state-v1';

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
  const [mapFocusRequest, setMapFocusRequest] = useState<{ lat: number; lng: number; zoom: number } | null>(null);
  const [showNoWaterAlert, setShowNoWaterAlert] = useState<boolean>(false);
  const [lastValidWaterResult, setLastValidWaterResult] = useState<WaterDetectionResult>(DEFAULT_WATER_RESULT);
  const [fallbackWaterCoords, setFallbackWaterCoords] = useState<GeoLocation | null>(null);
  const [nearestWaterSuggestion, setNearestWaterSuggestion] = useState<GeoLocation | null>(null);
  const [scanRadiusMeters, setScanRadiusMeters] = useState<number>(persistedState?.scanRadiusMeters ?? 1000);
  const [waterDisplaySeconds, setWaterDisplaySeconds] = useState<number>(persistedState?.waterDisplaySeconds ?? 5);
  const [showWaterMarkers, setShowWaterMarkers] = useState<boolean>(persistedState?.showWaterMarkers ?? true);
  const [autoFocusOnWater, setAutoFocusOnWater] = useState<boolean>(persistedState?.autoFocusOnWater ?? true);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [fishMarkerColor, setFishMarkerColor] = useState<FishMarkerColor>(persistedState?.fishMarkerColor || 'red');
  const [scanPulse, setScanPulse] = useState<{ coords: GeoLocation; color: 'green' | 'red'; radiusMeters: number; displaySeconds: number; sources?: GeoLocation[]; showWaterMarkers?: boolean } | null>(null);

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
    if (typeof window === 'undefined') return;

    const snapshot = {
      coords,
      currentTile,
      mapZoom,
      species,
      habitat,
      scanRadiusMeters,
      waterDisplaySeconds,
      showWaterMarkers,
      autoFocusOnWater,
      fishMarkerColor,
    };

    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  }, [coords, currentTile, mapZoom, species, habitat, scanRadiusMeters, waterDisplaySeconds, showWaterMarkers, autoFocusOnWater, fishMarkerColor]);

  const runDeepDiagnostics = async (targetCoords: GeoLocation, waterOverride?: WaterDetectionResult) => {
    setIsScanning(true);
    setAnalysisError(false);

    try {
      const waterStatus = waterOverride || await WaterDetectorService.evaluateHydrography(targetCoords);
      const nearbySources = await WaterDetectorService.findWaterSourcesInRadius(targetCoords, scanRadiusMeters);
      setWaterResult(waterStatus);
      setScanPulse({ coords: targetCoords, color: waterStatus.hasWater ? 'green' : 'red', radiusMeters: scanRadiusMeters, displaySeconds: waterDisplaySeconds, sources: nearbySources, showWaterMarkers });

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
      setMapFocusRequest({ lat: position.lat, lng: position.lng, zoom: 15 });
    } finally {
      setIsLocating(false);
    }
  };

  const handleCheckPoint = async () => {
    if (mapZoom < 13.5) {
      setMapFocusRequest({ lat: coords.lat, lng: coords.lng, zoom: 14 });
    }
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
      setScanPulse({ coords, color: 'red', radiusMeters: scanRadiusMeters, displaySeconds: waterDisplaySeconds, sources: noWaterSources, showWaterMarkers });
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
    setScanPulse({ coords: nearest, color: 'green', radiusMeters: scanRadiusMeters, displaySeconds: waterDisplaySeconds, sources: nearbySources, showWaterMarkers });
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
    <div className="app-shell relative w-screen h-screen overflow-hidden font-vazir">
      <FullscreenMap
        selectedCoords={coords}
        suggestedCoords={fallbackWaterCoords}
        onSelectCoords={c => setCoords(c)}
        onLocateMe={handleLocateMe}
        isLocating={isLocating}
        currentTile={currentTile}
        onChangeTile={t => setCurrentTile(t)}
        onMapZoomChange={setMapZoom}
        mapFocusRequest={mapFocusRequest}
        onMapFocusHandled={() => setMapFocusRequest(null)}
        scanPulse={scanPulse}
        onSettingsToggle={() => setSettingsOpen(value => !value)}
        fishMarkerColor={fishMarkerColor}
      />

      <SonarOverlay isScanning={isScanning} statusText="در حال واکشی و آنالیز..." />

      {settingsOpen && (
        <div className="fixed inset-0 z-[700] bg-slate-950/70 backdrop-blur-[2px]" onClick={() => setSettingsOpen(false)}>
          <aside className="absolute inset-y-0 right-0 w-[min(32rem,92vw)] bg-[#07141c] border-l border-white/10 shadow-2xl shadow-black/40 overflow-y-auto" onClick={event => event.stopPropagation()}>
            <div className="sticky top-0 z-10 border-b border-white/10 bg-[#07141c]/90 px-4 py-4 backdrop-blur-md md:px-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[10px] tracking-[0.18em] text-slate-400 uppercase">Preferences</p>
                  <h3 className="mt-1 text-xl font-black text-slate-100">تنظیمات صید</h3>
                </div>
                <button type="button" onClick={() => setSettingsOpen(false)} className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-lg text-slate-200 transition hover:bg-white/10">×</button>
              </div>
            </div>

            <div className="space-y-4 p-4 md:p-5">
              <div className="rounded-2xl border border-cyan-500/20 bg-cyan-500/5 p-3.5">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-cyan-200">اسکن</span>
                  <span className="text-[10px] text-slate-400">تنظیمات فعال</span>
                </div>
                <label className="block text-[11px] text-slate-300">
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <span>شعاع اسکن</span>
                    <strong className="text-cyan-neon">{scanRadiusMeters} متر</strong>
                  </div>
                  <input type="range" min={500} max={3000} step={100} value={scanRadiusMeters} onChange={event => setScanRadiusMeters(Number(event.target.value))} className="w-full accent-cyan-brand" />
                </label>
              </div>

              <div className="rounded-2xl border border-amber-500/20 bg-amber-500/5 p-3.5">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-amber-200">نمایش منابع</span>
                  <span className="text-[10px] text-slate-400">{waterDisplaySeconds} ثانیه</span>
                </div>
                <label className="block text-[11px] text-slate-300">
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <span>مدت نمایش منابع</span>
                    <strong className="text-amber-gold">{waterDisplaySeconds} ثانیه</strong>
                  </div>
                  <input type="range" min={2} max={12} step={1} value={waterDisplaySeconds} onChange={event => setWaterDisplaySeconds(Number(event.target.value))} className="w-full accent-amber-gold" />
                </label>
              </div>

              <div className="rounded-2xl border border-violet-500/20 bg-violet-500/5 p-3.5">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-violet-200">رنگ نمای صیادی</span>
                  <strong className="text-[11px] text-violet-200">{FISH_MARKER_COLORS.find(item => item.key === fishMarkerColor)?.label}</strong>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {FISH_MARKER_COLORS.map(color => (
                    <button
                      key={color.key}
                      type="button"
                      aria-label={`انتخاب رنگ ${color.key}`}
                      aria-pressed={fishMarkerColor === color.key}
                      onClick={() => setFishMarkerColor(color.key)}
                      className={`flex h-12 items-center justify-center rounded-xl border transition-all ${fishMarkerColor === color.key ? 'border-white/80 bg-violet-500/15 ring-2 ring-white/20 scale-[1.02]' : 'border-white/10 bg-white/5'}`}
                    >
                      <div className="h-8 w-8 [&>svg]:h-8 [&>svg]:w-8 [&>svg]:drop-shadow-[0_0_12px_rgba(255,255,255,0.3)]" style={{ color: colorMap[color.key] }}>
                        {renderMarkerPreview(color.key)}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/5 px-3 py-3 text-sm text-slate-200">
                  <span>نمایش نشانگرهای آب</span>
                  <input type="checkbox" checked={showWaterMarkers} onChange={() => setShowWaterMarkers(value => !value)} className="h-4 w-4 accent-cyan-brand" />
                </label>

                <label className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/5 px-3 py-3 text-sm text-slate-200">
                  <span>تمرکز خودکار روی آب پیشنهادی</span>
                  <input type="checkbox" checked={autoFocusOnWater} onChange={() => setAutoFocusOnWater(value => !value)} className="h-4 w-4 accent-cyan-brand" />
                </label>
              </div>
            </div>
          </aside>
        </div>
      )}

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
        scanRadiusMeters={scanRadiusMeters}
        onScanRadiusChange={setScanRadiusMeters}
        waterDisplaySeconds={waterDisplaySeconds}
        onWaterDisplaySecondsChange={setWaterDisplaySeconds}
        showWaterMarkers={showWaterMarkers}
        onToggleShowWaterMarkers={() => setShowWaterMarkers(value => !value)}
        autoFocusOnWater={autoFocusOnWater}
        onToggleAutoFocusOnWater={() => setAutoFocusOnWater(value => !value)}
        fishMarkerColor={fishMarkerColor}
        onFishMarkerColorChange={setFishMarkerColor}
      />
    </div>
  );
};