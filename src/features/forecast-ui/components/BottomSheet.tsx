import React, { useEffect, useRef, useState } from 'react';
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
}) => {
  const [isDetailsOpen, setIsDetailsOpen] = useState<boolean>(false);
  const detailsPanelRef = useRef<HTMLDivElement>(null);
  const detailsTriggerRef = useRef<HTMLButtonElement>(null);
  const updatedLabel = lastUpdated ? lastUpdated.toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }) : 'هنوز ثبت نشده';

  useEffect(() => {
    if (!isDetailsOpen) return;

    detailsPanelRef.current?.focus();
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsDetailsOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      window.removeEventListener('keydown', closeOnEscape);
      detailsTriggerRef.current?.focus();
    };
  }, [isDetailsOpen]);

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
      ref={detailsPanelRef}
      role={isDetailsOpen ? 'dialog' : undefined}
      aria-modal={isDetailsOpen ? true : undefined}
      aria-labelledby={isDetailsOpen ? 'forecast-details-title' : undefined}
      tabIndex={isDetailsOpen ? -1 : undefined}
      onKeyDown={event => {
        if (!isDetailsOpen || event.key !== 'Tab') return;
        const focusable = event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), [tabindex="0"]');
        const first = focusable.item(0);
        const last = focusable.item(focusable.length - 1);
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }}
      className={`forecast-sheet fixed ${isDetailsOpen ? 'forecast-sheet-expanded inset-0' : 'bottom-0 inset-x-0'} z-[500] bg-marine-900/95 backdrop-blur-xl border-t border-marine-700/80 ${isDetailsOpen ? '' : 'rounded-t-3xl'} shadow-2xl transition-all duration-300 flex flex-col pb-[env(safe-area-inset-bottom)]`}
    >
      {!isDetailsOpen && <div className="w-12 h-1.5 bg-marine-700 rounded-full mt-3 mb-1 mx-auto touch-action-none" />}
      <div className={`flex items-center justify-between gap-3 px-4 ${isDetailsOpen ? 'pt-5 pb-3' : 'pt-3 pb-2'}`}>
        <div className="forecast-sheet__heading">
          {isDetailsOpen && <p>FISHCAST / FORECAST</p>}
          <h2 id="forecast-details-title">{isDetailsOpen ? 'جزئیات پیش‌بینی' : waterResult.waterBodyName || 'منبع آب ثبت‌شده در فایل ایران'}</h2>
          {isDetailsOpen && <span>{updatedLabel}</span>}
        </div>
        {isDetailsOpen && <button type="button" onClick={() => setIsDetailsOpen(false)} className="forecast-details-close" aria-label="بستن اطلاعات بیشتر"><ChevronDown aria-hidden="true" /></button>}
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

      {!isScanning && biteResult && <div className="bottom-summary-grid grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-2 px-3 pb-3" dir="rtl">
        <div className="bottom-summary-score bottom-summary-item flex min-h-[5.25rem] flex-col justify-center gap-1 overflow-hidden rounded-xl bg-cyan-brand/[.18] px-3 py-2">
          <span className="text-[10px] text-slate-300 sm:text-[11px]">شاخص شرایط صید</span>
          <strong className="text-[clamp(2.2rem,7vw,4.2rem)] font-black leading-[1.08]" style={{ color: biteResult.colorHex }}>{biteResult.totalBiteScore.toLocaleString('fa-IR')}٪</strong>
          <small className="text-[10px] text-slate-200 sm:text-[11px]">{biteResult.ratingLabel}</small>
        </div>
        <div className="bottom-summary-time bottom-summary-item flex min-h-[5.25rem] flex-col justify-center gap-1 overflow-hidden rounded-xl bg-amber-gold/[.15] px-3 py-2">
          <span className="text-[10px] text-slate-300 sm:text-[11px]"><Clock3 className="ml-1 inline h-4 w-4" />بهترین ساعت</span>
          <strong className="whitespace-nowrap text-[clamp(1.1rem,4vw,1.9rem)] font-black leading-[1.08] text-slate-50">{bestHour?.timeLabel || 'نامشخص'}</strong>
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
        <button ref={detailsTriggerRef} type="button" aria-haspopup="dialog" aria-expanded={isDetailsOpen} onClick={() => setIsDetailsOpen(true)} className="forecast-details-trigger"><Info aria-hidden="true" />اطلاعات بیشتر<ChevronDown aria-hidden="true" /></button>
      </>}

      {/* ناحیه محتوا و اسکرول عمودی */}
      {isDetailsOpen && <div id="forecast-details" className="forecast-details-content">
        {!isScanning && !analysisError && biteResult && (
          <>
            <section className="forecast-detail-overview" aria-label="شاخص‌های اصلی">
              <div className="forecast-detail-score">
                <span>شاخص شرایط صید</span>
                <strong style={{ color: biteResult.colorHex }}>{biteResult.totalBiteScore.toLocaleString('fa-IR')}٪</strong>
                <small>{biteResult.ratingLabel}</small>
              </div>
              <div className="forecast-detail-metric">
                <span><Clock3 aria-hidden="true" />بهترین ساعت</span>
                <strong>{bestHour?.timeLabel || 'نامشخص'}</strong>
              </div>
              <div className="forecast-detail-metric">
                <span><Thermometer aria-hidden="true" />دمای تخمینی آب</span>
                <strong>{biteResult.factors.find(factor => factor.id === 'water_temp')?.displayValue || '--'}</strong>
              </div>
            </section>

            <section className="forecast-detail-shore" aria-label="پیشنهاد برای محل پرتاب">
              <MapPin aria-hidden="true" />
              <div><h3>محل پرتاب پیشنهادی</h3><p>{biteResult.windwardShoreText}</p></div>
            </section>

            <div className="forecast-detail-meta">
              <span>آخرین به‌روزرسانی: {updatedLabel}</span>
              <span>داده‌ها آماده‌اند</span>
            </div>

            <TouchButton variant="accent" size="lg" className="w-full min-h-12" onClick={onCheckPoint} disabled={isScanning}>
              <MapPin className="w-5 h-5 ml-2" />{isScanning ? 'در حال بررسی...' : 'بررسی این نقطه'}
            </TouchButton>

            <fieldset className="forecast-choice-group">
              <legend>گونه هدف</legend>
              <div className="forecast-segmented-control">
                {(['carp', 'trout', 'pike', 'zander'] as TargetFishSpecies[]).map(sp => <button key={sp} type="button" aria-pressed={species === sp} onClick={() => onSelectSpecies(sp)}>{sp === 'carp' ? 'کپور' : sp === 'trout' ? 'قزل‌آلا' : sp === 'pike' ? 'اردک‌ماهی' : 'سوف'}</button>)}
              </div>
            </fieldset>
            <fieldset className="forecast-choice-group">
              <legend>نوع زیستگاه</legend>
              <div className="forecast-segmented-control">
                {(['shallow_reservoir', 'deep_dam', 'river', 'sea_coastal'] as HabitatType[]).map(type => <button key={type} type="button" aria-pressed={habitat === type} onClick={() => onSelectHabitat(type)}>{type === 'shallow_reservoir' ? 'آب‌بندان' : type === 'deep_dam' ? 'سد عمیق' : type === 'river' ? 'رودخانه' : 'ساحلی'}</button>)}
              </div>
            </fieldset>

            {biteResult.isHardCapped && biteResult.hardCapReason && <div className="forecast-hard-cap">{biteResult.hardCapReason}</div>}
            <section className="forecast-detail-section" aria-labelledby="hourly-forecast-title">
              <h3 id="hourly-forecast-title">پیش‌بینی ساعتی</h3>
              <HourlyTimeline items={hourlyItems} />
            </section>
            <section className="forecast-detail-section" aria-labelledby="factor-breakdown-title">
              <h3 id="factor-breakdown-title">عوامل مؤثر</h3>
              <FactorBreakdown factors={biteResult.factors} />
            </section>
            <section className="forecast-detail-section" aria-labelledby="tactical-guide-title">
              <h3 id="tactical-guide-title">راهنمای تاکتیکی</h3>
              <TacticalGuide
                species={species}
                windwardShoreText={biteResult.windwardShoreText}
                waterTemp={biteResult.factors.find(factor => factor.id === 'water_temp')?.score || 18}
              />
            </section>
          </>
        )}
      </div>}
    </div>
  );
};