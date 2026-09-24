import React, { useEffect, useState } from 'react';
import { Radio, Compass, Fish } from 'lucide-react';

interface SonarOverlayProps {
  isScanning: boolean;
  statusText: string;
}

export const SonarOverlay: React.FC<SonarOverlayProps> = ({ isScanning, statusText }) => {
  const [internalStatus, setInternalStatus] = useState<string>(statusText);

  useEffect(() => {
    if (isScanning) {
      setInternalStatus('اسکن هیدروگرافی و رادار ۸۰۰ متری آب‌بندان...');
      const t1 = setTimeout(() => {
        setInternalStatus('واکشی دیتای بارومتریک و اتمسفر Open-Meteo...');
      }, 700);
      const t2 = setTimeout(() => {
        setInternalStatus('آنالیز بیوفیزیک، کیسه شنا و متابولیسم ماهیان...');
      }, 1400);

      return () => {
        clearTimeout(t1);
        clearTimeout(t2);
      };
    }
  }, [isScanning]);

  if (!isScanning) return null;

  return (
    <div className="fixed inset-0 z-[600] flex flex-col items-center justify-center bg-marine-950/85 backdrop-blur-md transition-all duration-500 pointer-events-auto">
      {/* صفحه دایره‌ای رادار تاکتیکال */}
      <div className="relative w-72 h-72 rounded-full border border-cyan-brand/40 flex items-center justify-center shadow-2xl shadow-cyan-brand/20 overflow-hidden bg-marine-900/60">
        {/* رینگ‌های فواصل ۲۰۰، ۵۰۰ و ۸۰۰ متری */}
        <div className="absolute w-52 h-52 rounded-full border border-dashed border-cyan-brand/30" />
        <div className="absolute w-32 h-32 rounded-full border border-cyan-brand/20" />
        <div className="absolute w-14 h-14 rounded-full border border-cyan-neon/30" />

        {/* خطوط متقاطع مختصات و قطب‌نما */}
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="w-full h-[1px] bg-cyan-brand/20" />
          <div className="h-full w-[1px] bg-cyan-brand/20 absolute" />
        </div>

        {/* امواج پالس نوری سونار */}
        <div className="absolute w-24 h-24 rounded-full border-2 border-cyan-neon animate-sonar-ping will-change-transform will-change-opacity" style={{ willChange: 'transform, opacity' }} />

        {/* پرتو چرخان ۳۶۰ درجه سونار */}
        <div
          className="absolute inset-0 origin-center animate-radar-sweep pointer-events-none will-change-transform will-change-opacity"
          style={{
            background: 'conic-gradient(from 0deg, rgba(0,255,245,0.35) 0deg, rgba(0,173,181,0.08) 45deg, transparent 90deg, transparent 360deg)',
            willChange: 'transform, opacity',
          }}
        />

        {/* آیکون لنگرگاهی هسته رادار */}
        <div className="z-10 bg-marine-950 p-2.5 rounded-full border border-cyan-neon shadow-lg">
          <Radio className="w-5 h-5 text-cyan-neon animate-pulse" />
        </div>

        {/* تگ‌های فاصله متراژ */}
        <span className="absolute top-2 right-2 text-[9px] text-cyan-brand/60 font-mono">800M RADAR</span>
        <span className="absolute bottom-2 left-2 text-[9px] text-cyan-brand/60 font-mono">SONAR ACTIVE</span>
      </div>

      {/* وضعیت پویا و درحال پردازش */}
      <div className="mt-8 flex flex-col items-center gap-2 max-w-xs text-center px-4">
        <div className="flex items-center gap-2 text-cyan-neon text-sm font-semibold tracking-wide">
          <Fish className="w-4 h-4 animate-bounce" />
          <span>هوش زیست‌محیطی FishCast</span>
        </div>
        <p className="text-xs text-slate-300 font-medium animate-pulse leading-relaxed">
          {internalStatus}
        </p>
      </div>
    </div>
  );
};