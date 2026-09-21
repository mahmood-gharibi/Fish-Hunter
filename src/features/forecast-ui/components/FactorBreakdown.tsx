import React from 'react';
import { FactorBreakdownItem } from '../../../core/types/forecast';
import { StatusBadge } from '../../../shared/components/StatusBadge';
import { GlassCard } from '../../../shared/components/GlassCard';

interface FactorBreakdownProps {
  factors: FactorBreakdownItem[];
}

export const FactorBreakdown: React.FC<FactorBreakdownProps> = ({ factors }) => {
  return (
    <div className="space-y-2.5">
      <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider pr-1">
        ماتریس ۵ فاکتور زیست‌فیزیکی صید
      </h3>
      <div className="grid grid-cols-1 gap-2">
        {factors.map(f => (
          <GlassCard key={f.id} className="p-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-100">{f.title}</span>
                <span className="text-[10px] text-cyan-brand font-mono">({f.weight}٪)</span>
              </div>
              <StatusBadge status={f.status} text={f.displayValue} />
            </div>
            <p className="mt-1.5 text-[11px] text-slate-300 leading-relaxed font-normal">
              {f.scientificInsight}
            </p>
          </GlassCard>
        ))}
      </div>
    </div>
  );
};