import React from 'react';
import { HourlyForecastItem } from '../../../core/types/forecast';
import { getScoreColor, formatPressureDelta } from '../../../shared/utils/formatters';

interface HourlyTimelineProps {
  items: HourlyForecastItem[];
}

export const HourlyTimeline: React.FC<HourlyTimelineProps> = ({ items }) => {
  return (
    <div className="space-y-2">
      <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider pr-1">
        تایم‌لاین ۲۴ ساعته فعالیت تغذیه‌ای
      </h3>
      <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-none pt-1">
        {items.map((item, idx) => {
          const color = getScoreColor(item.biteScore);
          return (
            <div
              key={idx}
              className="flex-shrink-0 w-20 bg-marine-800/90 border border-marine-700/60 rounded-xl p-2.5 flex flex-col items-center gap-1 shadow-md text-center"
            >
              <span className="text-[11px] text-slate-300 font-semibold">{item.timeLabel}</span>
              <div
                className="w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs my-0.5 border"
                style={{ backgroundColor: `${color}15`, borderColor: `${color}40`, color }}
              >
                {item.biteScore}٪
              </div>
              <span className="text-[11px] text-slate-200">{item.temp}°C</span>
              <span className="text-[9px] text-slate-400 font-mono">
                {formatPressureDelta(item.pressureDelta)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};