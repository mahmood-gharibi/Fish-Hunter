import React, { useState, useEffect } from 'react';
import { Activity, Check, Eye, MapPinned, Palette, Radar, ScanLine, Timer, Waves, X } from 'lucide-react';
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
  const [mapFocusRequest, setMapFocusRequest] = useState<{ lat: number; lng: number; zoom: number; fitRadiusMeters?: number } | null>(null);
  const [showNoWaterAlert, setShowNoWaterAlert] = useState<boolean>(false);
  const [lastValidWaterResult, setLastValidWaterResult] = useState<WaterDetectionResult>(DEFAULT_WATER_RESULT);
  const [fallbackWaterCoords, setFallbackWaterCoords] = useState<GeoLocation | null>(null);
  const [nearestWaterSuggestion, setNearestWaterSuggestion] = useState<GeoLocation | null>(null);
  const [scanRadiusMeters, setScanRadiusMeters] = useState<number>(persistedState?.scanRadiusMeters ?? 1000);
  const [waterDisplaySeconds, setWaterDisplaySeconds] = useState<number>(persistedState?.waterDisplaySeconds ?? 5);
  const [showWaterMarkers, setShowWaterMarkers] = useState<boolean>(persistedState?.showWaterMarkers ?? true);
  const [autoFocusOnWater, setAutoFocusOnWater] = useState<boolean>(persistedState?.autoFocusOnWater ?? true);
  const [showScanArea, setShowScanArea] = useState<boolean>(persistedState?.showScanArea ?? true);
  const [showNearbyWaterSources, setShowNearbyWaterSources] = useState<boolean>(persistedState?.showNearbyWaterSources ?? true);
  const [scanOpacity, setScanOpacity] = useState<number>(persistedState?.scanOpacity ?? 55);
  const [scanAnimation, setScanAnimation] = useState<boolean>(persistedState?.scanAnimation ?? true);
  const [persistentWaterSources, setPersistentWaterSources] = useState<GeoLocation[]>([]);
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
    let cancelled = false;
    if (!showNearbyWaterSources) {
      setPersistentWaterSources([]);
      return () => { cancelled = true; };
    }

    WaterDetectorService.findWaterSourcesInRadius(coords, scanRadiusMeters).then(sources => {
      if (!cancelled) setPersistentWaterSources(sources);
    }).catch(() => {
      if (!cancelled) setPersistentWaterSources([]);
    });

    return () => { cancelled = true; };
  }, [coords.lat, coords.lng, scanRadiusMeters, showNearbyWaterSources]);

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
      showScanArea,
      showNearbyWaterSources,
      scanOpacity,
      scanAnimation,
    };

    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  }, [coords, currentTile, mapZoom, species, habitat, scanRadiusMeters, waterDisplaySeconds, showWaterMarkers, autoFocusOnWater, fishMarkerColor, showScanArea, showNearbyWaterSources, scanOpacity, scanAnimation]);

  const runDeepDiagnostics = async (targetCoords: GeoLocation, waterOverride?: WaterDetectionResult) => {
    setIsScanning(true);
    setAnalysisError(false);

    try {
      const waterStatus = waterOverride || await WaterDetectorService.evaluateHydrography(targetCoords);
      const nearbySources = await WaterDetectorService.findWaterSourcesInRadius(targetCoords, scanRadiusMeters);
      setWaterResult(waterStatus);
      setScanPulse({ coords: targetCoords, color: waterStatus.hasWater ? 'green' : 'red', radiusMeters: scanRadiusMeters, displaySeconds: waterDisplaySeconds, sources: nearbySources, showWaterMarkers: showWaterMarkers && showNearbyWaterSources });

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
      setScanPulse({ coords, color: 'red', radiusMeters: scanRadiusMeters, displaySeconds: waterDisplaySeconds, sources: noWaterSources, showWaterMarkers: showWaterMarkers && showNearbyWaterSources });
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
    setScanPulse({ coords: nearest, color: 'green', radiusMeters: scanRadiusMeters, displaySeconds: waterDisplaySeconds, sources: nearbySources, showWaterMarkers: showWaterMarkers && showNearbyWaterSources });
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
        scanOverlay={{ coords, radiusMeters: scanRadiusMeters, sources: persistentWaterSources, showWaterMarkers: showNearbyWaterSources, opacity: scanOpacity / 100, animate: scanAnimation, visible: showScanArea }}
        onSettingsToggle={() => setSettingsOpen(value => !value)}
        fishMarkerColor={fishMarkerColor}
      />

      <SonarOverlay isScanning={isScanning} statusText="در حال واکشی و آنالیز..." />

      {settingsOpen && (
        <div className="fixed inset-0 z-[700] bg-[#02080d]/75 backdrop-blur-sm" onClick={() => setSettingsOpen(false)}>
          <aside className="absolute inset-y-0 right-0 w-[min(35rem,94vw)] overflow-y-auto border-l border-cyan-brand/20 bg-[#06131b] shadow-2xl shadow-black/60" onClick={event => event.stopPropagation()}>
            <div className="sticky top-0 z-10 border-b border-cyan-brand/15 bg-[#06131b]/95 px-5 py-5 backdrop-blur-xl md:px-7">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[10px] font-bold tracking-[0.22em] text-cyan-brand uppercase">FISHCAST / CONTROL</p>
                  <h3 className="mt-2 text-2xl font-black text-slate-50">مرکز کنترل نقشه</h3>
                  <p className="mt-1 text-xs text-slate-400">نمایش و رفتار محدوده‌ی جست‌وجو را تنظیم کنید</p>
                </div>
                <button type="button" onClick={() => setSettingsOpen(false)} className="settings-close" aria-label="بستن تنظیمات"><X className="h-4 w-4" /></button>
              </div>
            </div>

            <div className="space-y-5 p-5 md:p-7">
              <div className="settings-panel settings-panel--cyan">
                <div className="settings-panel-heading">
                  <div className="settings-heading-icon"><Radar className="h-5 w-5" /></div>
                  <div><span className="settings-kicker">SCAN FIELD</span><h4 className="settings-title">محدوده‌ی اسکن</h4></div>
                  <span className="settings-live"><i /> فعال</span>
                </div>
                <label className="block text-[11px] text-slate-300">
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <span>شعاع اسکن</span>
                    <strong className="text-cyan-neon">{scanRadiusMeters} متر</strong>
                  </div>
                  <input type="range" min={500} max={3000} step={100} value={scanRadiusMeters} onChange={event => setScanRadiusMeters(Number(event.target.value))} className="w-full accent-cyan-brand" />
                </label>
                <div className="mt-4 space-y-2">
                  <label className="settings-toggle"><span className="settings-toggle-icon"><ScanLine /></span><span><b>نمایش دائمی محدوده</b><small>حلقه‌ی اسکن روی نقشه باقی بماند</small></span><input type="checkbox" checked={showScanArea} onChange={() => setShowScanArea(value => !value)} /></label>
                  <label className="settings-toggle"><span className="settings-toggle-icon"><Activity /></span><span><b>انیمیشن رادار</b><small>پرتو چرخان و موج‌های اسکن</small></span><input type="checkbox" checked={scanAnimation} onChange={() => setScanAnimation(value => !value)} /></label>
                </div>
                <label className="settings-range mt-4 block"><div className="mb-2 flex items-center justify-between gap-3"><span>شفافیت لایه</span><strong className="text-cyan-neon">{scanOpacity}%</strong></div><input type="range" min={15} max={90} step={5} value={scanOpacity} onChange={event => setScanOpacity(Number(event.target.value))} className="w-full accent-cyan-brand" /></label>
              </div>

              <div className="settings-panel settings-panel--amber">
                <div className="settings-panel-heading">
                  <div className="settings-heading-icon"><Waves className="h-5 w-5" /></div>
                  <div><span className="settings-kicker">WATER SOURCES</span><h4 className="settings-title">منابع آبی نزدیک</h4></div>
                  <span className={`settings-state ${showNearbyWaterSources ? 'settings-state--on' : ''}`}>{showNearbyWaterSources ? 'روشن' : 'خاموش'}</span>
                </div>
                <label className="block text-[11px] text-slate-300">
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <span>مدت نمایش منابع</span>
                    <strong className="text-amber-gold">{waterDisplaySeconds} ثانیه</strong>
                  </div>
                  <input type="range" min={2} max={12} step={1} value={waterDisplaySeconds} onChange={event => setWaterDisplaySeconds(Number(event.target.value))} className="w-full accent-amber-gold" />
                </label>
                <label className="settings-toggle settings-toggle--featured mt-4"><span className="settings-toggle-icon"><MapPinned /></span><span><b>نمایش منابع در محدوده</b><small>منابع آب روی نقشه قابل مشاهده باشند</small></span><input type="checkbox" checked={showNearbyWaterSources} onChange={() => setShowNearbyWaterSources(value => !value)} /></label>
                <label className="settings-toggle settings-toggle--featured mt-2"><span className="settings-toggle-icon"><MapPinned /></span><span><b>نمایش مرز دقیق منابع آبی</b><small>پلی‌گون و خط‌های آب به‌جای نقطه‌های سبز نمایش داده شوند</small></span><input aria-label="نمایش مرز دقیق منابع آبی" type="checkbox" checked={showWaterMarkers} onChange={() => setShowWaterMarkers(value => !value)} /></label>
              </div>

              <div className="settings-panel settings-panel--violet">
                <div className="settings-panel-heading">
                  <div className="settings-heading-icon"><Palette className="h-5 w-5" /></div>
                  <div><span className="settings-kicker">MAP MARKER</span><h4 className="settings-title">رنگ نمای صیادی</h4></div>
                  <strong className="settings-state settings-state--on">{FISH_MARKER_COLORS.find(item => item.key === fishMarkerColor)?.label}</strong>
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

              <div className="settings-panel settings-panel--neutral space-y-2">
                <label className="settings-toggle"><span className="settings-toggle-icon"><Timer /></span><span><b>تمرکز خودکار روی آب پیشنهادی</b><small>پس از یافتن منبع، نقشه جابه‌جا شود</small></span><input type="checkbox" checked={autoFocusOnWater} onChange={() => setAutoFocusOnWater(value => !value)} /></label>
                <div className="settings-footnote"><Eye className="h-3.5 w-3.5" /> منابع فقط با اجازه‌ی شما روی نقشه نمایش داده می‌شوند <Check className="mr-auto h-3.5 w-3.5 text-cyan-neon" /></div>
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