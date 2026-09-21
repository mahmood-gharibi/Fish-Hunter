import React from 'react';
import { Sparkles, AlertTriangle } from 'lucide-react';

interface MasterGaugeProps {
  score: number;
  label: string;
  colorHex: string;
  isHardCapped?: boolean;
  hardCapReason?: string;
}

export const MasterGauge: React.FC<MasterGaugeProps> = ({
  score,
  label,
  colorHex,
  isHardCapped,
  hardCapReason,
}) => {
  const radius = 62;
  const strokeWidth = 10;
  const circumference = 2 * Math.PI * radius;
  // نمایش به صورت نیم‌دایره ۲۴۰ درجه
  const arcLength = circumference * (240 / 360);
  const strokeDashoffset = arcLength - (arcLength * score) / 100;

  return (
    <div className="flex flex-col items-center justify-center p-4">
      <div className="relative flex items-center justify-center w-48 h-40">
        <svg className="w-44 h-44 -rotate-[210deg] transform" viewBox="0 0 160 160">
          {/* مسیر پس‌زمینه */}
          <circle
            cx="80"
            cy="80"
            r={radius}
            stroke="#112239"
            strokeWidth={strokeWidth}
            fill="transparent"
            strokeDasharray={`${arcLength} ${circumference}`}
            strokeLinecap="round"
          />
          {/* مسیر پیشرفت با رنگ دینامیک */}
          <circle
            cx="80"
            cy="80"
            r={radius}
            stroke={colorHex}
            strokeWidth={strokeWidth}
            fill="transparent"
            strokeDasharray={`${arcLength} ${circumference}`}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            className="transition-all duration-1000 ease-out"
          />
        </svg>

        {/* مرکز سنجش و نمره کلی */}
        <div className="absolute inset-0 flex flex-col items-center justify-center mt-3">
          <div className="flex items-baseline">
            <span className="text-4xl font-black tracking-tight" style={{ color: colorHex }}>
              {score}
            </span>
          </div>
          <span className="text-xs font-semibold text-slate-200 mt-0.5 text-center px-2">
            شاخص شرایط صید
          </span>
        </div>
      </div>

      {/* هشدار در صورت قفل شدن توسط سدهای بیولوژیک */}
      {isHardCapped && hardCapReason && (
        <div className="mt-1 flex items-center gap-1.5 px-3 py-1 bg-red-500/10 border border-red-500/30 rounded-lg text-red-400 text-xs text-right">
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          <span>{hardCapReason}</span>
        </div>
      )}
    </div>
  );
};