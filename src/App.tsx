import React, { useState, useEffect } from 'react';
import { GeoLocation, WaterDetectionResult, BiteCalculationResult, HourlyForecastItem, TargetFishSpecies, HabitatType } from './core/types/forecast';
import { FullscreenMap } from './features/map/components/FullscreenMap';
import { TileProvider } from './features/map/components/TileLayerSwitch';
import { GeolocationService } from './features/map/services/geolocation.service';
import { SonarOverlay } from './features/radar/components/SonarOverlay';
import { WaterDetectorService } from './features/water-detection/services/water-detector.service';
import { OpenMeteoService } from './features/weather/services/open-meteo.service';
import { BiophysicalBiteService } from './features/bite-engine/services/biophysical-bite.service';
import { BottomSheet } from './features/forecast-ui/components/BottomSheet';

export const App: React.FC = () => {
  const [coords, setCoords] = useState<GeoLocation>({ lat: 36.6712, lng: 52.6105, title: 'آب‌بندان بابلسر' });
  const [currentTile, setCurrentTile] = useState<TileProvider>('base');
  const [isLocating, setIsLocating] = useState<boolean>(false);
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [analysisError, setAnalysisError] = useState<boolean>(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [species, setSpecies] = useState<TargetFishSpecies>('carp');
  const [habitat, setHabitat] = useState<HabitatType>('shallow_reservoir');

  const [waterResult, setWaterResult] = useState<WaterDetectionResult>({
    hasWater: true,
    detectionStatus: 'confirmed',
    waterBodyName: 'آب‌بندان بابلسر',
    type: 'reservoir',
    confidence: 0.95,
    distanceMeters: 0,
  });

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

  const runDeepDiagnostics = async (targetCoords: GeoLocation, waterOverride?: WaterDetectionResult) => {
    setIsScanning(true);
    setAnalysisError(false);

    try {
      const waterStatus = waterOverride || await WaterDetectorService.evaluateHydrography(targetCoords);
      setWaterResult(waterStatus);

      if (!waterStatus.hasWater) {
        setBiteResult(null);
        setHourlyItems([]);
        setIsScanning(false);
        return;
      }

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
    } finally {
      setIsLocating(false);
    }
  };

  const handleCheckPoint = async () => {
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
    setWaterResult(manuallyConfirmedWater);
    runDeepDiagnostics(coords, manuallyConfirmedWater);
  };

  return (
    <div className="app-shell relative w-screen h-screen overflow-hidden font-vazir">
      {/* نقشه Leaflet لایه تمام صفحه */}
      <FullscreenMap
        selectedCoords={coords}
        onSelectCoords={c => setCoords(c)}
        onLocateMe={handleLocateMe}
        isLocating={isLocating}
        currentTile={currentTile}
        onChangeTile={t => setCurrentTile(t)}
      />

      {/* انیمیشن لایه سونار تمام‌صفحه */}
      <SonarOverlay isScanning={isScanning} statusText="در حال واکشی و آنالیز..." />

      {/* باتم‌شیت اطلاعات پیش‌بینی صید */}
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
      />
    </div>
  );
};