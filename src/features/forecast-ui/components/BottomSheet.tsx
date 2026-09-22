import React, { useState } from 'react';
import {
  WaterDetectionResult,
  BiteCalculationResult,
  HourlyForecastItem,
  TargetFishSpecies,
  HabitatType,
  GeoLocation,
} from '../../../core/types/forecast';
import { FactorBreakdown } from './FactorBreakdown';
import { HourlyTimeline } from './HourlyTimeline';
import { TacticalGuide } from './TacticalGuide';
import { TouchButton } from '../../../shared/components/TouchButton';
import { ChevronDown, AlertOctagon, CheckCircle2, ShieldAlert, RotateCw, MapPin, Thermometer, Clock3, Info } from 'lucide-react';

interface BottomSheetProps {
  waterResult: WaterDetectionResult;
  biteResult: BiteCalculationResult | null;
  hourlyItems: HourlyForecastItem[];
  species: TargetFishSpecies;
  onSelectSpecies: (s: TargetFishSpecies) => void;
  habitat: HabitatType;
  onSelectHabitat: (h: HabitatType) => void;
  onManualOverrideWater: () => void;
  onRetry: () => void;
  onCheckPoint: () => void;
  isScanning: boolean;
  analysisError: boolean;
  lastUpdated: Date | null;
  selectedCoords: GeoLocation;
  bestHour: HourlyForecastItem | null;
  showNoWaterAlert?: boolean;
  onDismissNoWater?: () => void;
  onFindNearbyWater?: () => void;
  suggestedWaterCoords?: GeoLocation | null;
  onAnalyzeSuggestedWater?: () => void;
  scanRadiusMeters: number;
  onScanRadiusChange: (value: number) => void;
  waterDisplaySeconds: number;
  onWaterDisplaySecondsChange: (value: number) => void;
  showWaterMarkers: boolean;
  onToggleShowWaterMarkers: () => void;
  autoFocusOnWater: boolean;
  onToggleAutoFocusOnWater: () => void;
  fishMarkerColor: 'red' | 'green' | 'blue' | 'amber' | 'purple' | 'navy' | 'crimson' | 'slate';
  onFishMarkerColorChange: (color: 'red' | 'green' | 'blue' | 'amber' | 'purple' | 'navy' | 'crimson' | 'slate') => void;
}

export const BottomSheet: React.FC<BottomSheetProps> = ({
  waterResult,
  biteResult,
  hourlyItems,
  species,
  onSelectSpecies,
  habitat,
  onSelectHabitat,
  onManualOverrideWater,
  onRetry,
  onCheckPoint,
  isScanning,
  analysisError,
  lastUpdated,
  selectedCoords,
  bestHour,
  showNoWaterAlert = false,
  onDismissNoWater,
  onFindNearbyWater,
  suggestedWaterCoords,
  onAnalyzeSuggestedWater,
  scanRadiusMeters,
  onScanRadiusChange,
  waterDisplaySeconds,
  onWaterDisplaySecondsChange,
  showWaterMarkers,
  onToggleShowWaterMarkers,
  autoFocusOnWater,
  onToggleAutoFocusOnWater,
  fishMarkerColor,
  onFishMarkerColorChange,
}) => {
  const [isDetailsOpen, setIsDetailsOpen] = useState<boolean>(false);
  const updatedLabel = lastUpdated ? lastUpdated.toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }) : 'هنوز ثبت نشده';

  if (waterResult.detectionStatus === 'unknown') {
    return (
      <div className="forecast-sheet fixed bottom-0 inset-x-0 z-[500] bg-marine-900 border-t border-amber-500/40 rounded-t-3xl shadow-2xl p-5 transition-transform duration-300">
        <div className="w-12 h-1.5 bg-slate-700 rounded-full mx-auto mb-4" />
        <div className="flex items-center gap-3 text-amber-400 mb-2">
          <ShieldAlert className="w-6 h-6 flex-shrink-0" />
          <h2 className="text-base font-black">دسترسی به اطلاعات آب ممکن نیست</h2>
        </div>
        <p className="text-xs text-slate-300 leading-relaxed">
          API منابع آب پاسخ نداد. خشکی این نقطه تأیید نشده است. اگر شخصاً به این محل برای ماهیگیری دسترسی دارید، آن را دستی تأیید کنید تا پیش‌بینی صید ادامه پیدا کند.
        </p>

        <div className="mt-4 pt-3 border-t border-marine-800 flex items-center justify-between gap-3">
          <div className="text-[11px] text-slate-400">به محل ماهیگیری دسترسی دارید؟</div>
          <TouchButton variant="secondary" size="sm" onClick={onManualOverrideWater}>
            <CheckCircle2 className="w-3.5 h-3.5 ml-1 text-cyan-brand" />
            بله، تأیید می‌کنم
          </TouchButton>
        </div>
      </div>
    );
  }

  // حالت ۱: خشکی قطعی (تست کویر لوت و مناطق فاقد آب)
  if (!waterResult.hasWater && showNoWaterAlert) {
    return (
      <div className="forecast-sheet fixed bottom-0 inset-x-0 z-[500] bg-marine-900 border-t border-red-500/40 rounded-t-3xl shadow-2xl p-5 transition-transform duration-300">
        <div className="w-12 h-1.5 bg-slate-700 rounded-full mx-auto mb-4" />
        <div className="flex items-center gap-3 text-red-400 mb-2">
          <AlertOctagon className="w-6 h-6 flex-shrink-0" />
          <h2 className="text-base font-black">منبع آبی در شعاع ۱۰۰۰ متری کشف نشد!</h2>
        </div>
        <p className="text-xs text-slate-300 leading-relaxed">
          مختصات انتخابی روی خشکی یا اراضی کویری قرار دارد. شانس صید ماهی دقیقاً <b className="text-red-400">۰٪</b> بوده و محاسبات سنسورها غیرفعال شده است.
        </p>

        <div className="mt-4 pt-3 border-t border-marine-800 space-y-3">
          <div className="flex flex-col gap-2">
            <TouchButton variant="secondary" size="sm" onClick={onManualOverrideWater}>
              <CheckCircle2 className="w-3.5 h-3.5 ml-1 text-cyan-brand" />
              تأیید دستی آب‌بندان
            </TouchButton>
            <TouchButton variant="accent" size="sm" onClick={onFindNearbyWater}>
              <MapPin className="w-3.5 h-3.5 ml-1" />
              صید یاب
            </TouchButton>
            <TouchButton variant="danger" size="sm" onClick={onDismissNoWater}>
              <RotateCw className="w-3.5 h-3.5 ml-1" />
              برگشت
            </TouchButton>
          </div>
        </div>
      </div>
    );
  }

  // حالت ۲: کشف آب و رندر نتایج کامل هوشمند
  return (
    <div
      className={`forecast-sheet fixed ${isDetailsOpen ? 'forecast-sheet-expanded inset-0' : 'bottom-0 inset-x-0'} z-[500] bg-marine-900/95 backdrop-blur-xl border-t border-marine-700/80 ${isDetailsOpen ? '' : 'rounded-t-3xl'} shadow-2xl transition-all duration-300 flex flex-col`}
    >
      {!isDetailsOpen && <div className="w-12 h-1.5 bg-marine-700 rounded-full mt-3 mb-1 mx-auto" />}
      <div className={`flex items-center justify-between gap-3 px-4 ${isDetailsOpen ? 'pt-5 pb-3' : 'pt-3 pb-2'}`}>
        <div className="text-[11px] font-medium text-slate-400 truncate">منبع آب ثبت‌شده در فایل ایران</div>
        {isDetailsOpen && <button type="button" onClick={() => setIsDetailsOpen(false)} className="min-h-12 min-w-12 rounded-xl border border-marine-700 bg-marine-850 text-slate-100" aria-label="بستن اطلاعات بیشتر"><ChevronDown className="w-5 h-5 mx-auto" /></button>}
      </div>

      {analysisError && !isScanning && (
        <div role="alert" className="mx-3 mb-3 rounded-2xl border border-red-400/50 bg-red-500/10 p-3 flex flex-wrap items-center gap-3">
          <AlertOctagon className="w-5 h-5 text-red-400 shrink-0" />
          <p className="flex-1 min-w-[160px] text-sm text-slate-200">دریافت اطلاعات انجام نشد. اتصال اینترنت را بررسی کنید.</p>
          <TouchButton variant="danger" size="sm" onClick={onRetry}><RotateCw className="w-4 h-4 ml-1" />تلاش مجدد</TouchButton>
        </div>
      )}
      {isScanning && <p role="status" className="px-4 pb-3 text-sm text-cyan-neon">در حال بررسی نقطه انتخابی...</p>}
      {!isScanning && !biteResult && <p className="px-4 pb-3 text-sm text-slate-300">هنوز پیش‌بینی‌ای برای این نقطه آماده نیست.</p>}

      {!isScanning && biteResult && <div className="bottom-summary-grid px-3 pb-3" dir="rtl">
        <div className="bottom-summary-item bottom-summary-score">
          <span>شاخص شرایط صید</span>
          <strong style={{ color: biteResult.colorHex }}>{biteResult.totalBiteScore.toLocaleString('fa-IR')}٪</strong>
          <small>{biteResult.ratingLabel}</small>
        </div>
        <div className="bottom-summary-item bottom-summary-time">
          <span><Clock3 className="inline w-4 h-4 ml-1" />بهترین ساعت</span>
          <strong>{bestHour?.timeLabel || 'نامشخص'}</strong>
        </div>
      </div>}

      {!isDetailsOpen && <>
        <TouchButton variant="accent" size="lg" className="mx-3 mb-2 min-h-12" onClick={onCheckPoint} disabled={isScanning}>
          <MapPin className="w-5 h-5 ml-2" />{isScanning ? 'در حال بررسی...' : 'بررسی این نقطه'}
        </TouchButton>
        {suggestedWaterCoords && onAnalyzeSuggestedWater && (
          <TouchButton variant="secondary" size="sm" className="mx-3 mb-2 min-h-10" onClick={onAnalyzeSuggestedWater} disabled={isScanning}>
            <MapPin className="w-4 h-4 ml-1" />بررسی نقطه‌ی پیشنهادی
          </TouchButton>
        )}
        <button type="button" onClick={() => setIsDetailsOpen(true)} className="mx-3 mb-3 min-h-10 rounded-xl border border-marine-700/70 text-sm font-bold text-slate-200 flex items-center justify-center gap-2"><Info className="w-4 h-4 text-cyan-neon" />اطلاعات بیشتر</button>
      </>}

      {/* ناحیه محتوا و اسکرول عمودی */}
      {isDetailsOpen && <div id="forecast-details" className="flex-1 min-h-0 overflow-y-auto px-4 pb-8 space-y-4">
        {!isScanning && !analysisError && biteResult && (
          <>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-marine-850 border border-marine-700/60 p-3"><div className="flex items-center gap-1.5 text-xs text-slate-400"><Thermometer className="w-4 h-4 text-amber-gold" />دمای تخمینی آب</div><p className="mt-2 font-bold text-slate-100">{biteResult.factors.find(f => f.id === 'water_temp')?.displayValue || '--'}</p></div>
            </div>
            <div className="rounded-xl bg-cyan-brand/10 border border-cyan-brand/30 p-3 flex items-start gap-2"><MapPin className="w-5 h-5 text-cyan-neon shrink-0 mt-0.5" /><p className="text-sm leading-6 text-slate-100 m-0">{biteResult.windwardShoreText}</p></div>
            <div className="flex items-center justify-between text-[11px] text-slate-400"><span>آخرین به‌روزرسانی: {updatedLabel}</span><span>{isScanning ? 'در حال تحلیل...' : 'داده‌ها آماده‌اند'}</span></div>
            <TouchButton variant="accent" size="lg" className="w-full min-h-12" onClick={onCheckPoint} disabled={isScanning}><MapPin className="w-5 h-5 ml-2" />{isScanning ? 'در حال بررسی...' : 'بررسی این نقطه'}</TouchButton>
            {isDetailsOpen && <div className="flex items-center gap-2 bg-marine-850 p-1 rounded-xl border border-marine-700/60 overflow-x-auto">
              {(['carp', 'trout', 'pike', 'zander'] as TargetFishSpecies[]).map(sp => <button key={sp} type="button" aria-pressed={species === sp} onClick={() => onSelectSpecies(sp)} className={`min-h-12 min-w-[76px] px-3 rounded-lg text-xs font-bold transition-all ${species === sp ? 'bg-cyan-brand text-marine-950 shadow-md' : 'text-slate-400'}`}>{sp === 'carp' ? 'کپور' : sp === 'trout' ? 'قزل‌آلا' : sp === 'pike' ? 'اردک‌ماهی' : 'سوف'}</button>)}
            </div>}
            {isDetailsOpen && <>
            <div className="flex items-center gap-2 bg-marine-850 p-1 rounded-xl border border-marine-700/60 overflow-x-auto">
              {(['shallow_reservoir', 'deep_dam', 'river', 'sea_coastal'] as HabitatType[]).map(type => <button key={type} type="button" aria-pressed={habitat === type} onClick={() => onSelectHabitat(type)} className={`min-h-12 min-w-[92px] px-2 rounded-lg text-xs font-bold ${habitat === type ? 'bg-amber-gold text-marine-950' : 'text-slate-400'}`}>{type === 'shallow_reservoir' ? 'آب‌بندان' : type === 'deep_dam' ? 'سد عمیق' : type === 'river' ? 'رودخانه' : 'ساحلی'}</button>)}
            </div>
            {biteResult.isHardCapped && biteResult.hardCapReason && <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">{biteResult.hardCapReason}</div>}
            {/* تایم‌لاین ۲۴ ساعته */}
            <HourlyTimeline items={hourlyItems} />

            {/* ماتریس ۵ فاکتور اصلی */}
            <FactorBreakdown factors={biteResult.factors} />

            {/* راهنمای تاکتیکی پرتاب */}
            <TacticalGuide
              species={species}
              windwardShoreText={biteResult.windwardShoreText}
              waterTemp={biteResult.factors.find(f => f.id === 'water_temp')?.score || 18}
            />
            </>}
          </>
        )}
      </div>}
    </div>
  );
};