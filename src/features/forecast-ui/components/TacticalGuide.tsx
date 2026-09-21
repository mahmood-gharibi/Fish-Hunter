import React from 'react';
import { TargetFishSpecies } from '../../../core/types/forecast';
import { GlassCard } from '../../../shared/components/GlassCard';
import { Compass, Anchor, Disc, Wind } from 'lucide-react';

interface TacticalGuideProps {
  species: TargetFishSpecies;
  windwardShoreText: string;
  waterTemp: number;
}

export const TacticalGuide: React.FC<TacticalGuideProps> = ({
  species,
  windwardShoreText,
  waterTemp,
}) => {
  const getTacticalTips = () => {
    switch (species) {
      case 'carp':
        return {
          column: waterTemp > 18 ? 'بستر عمیق در مجاورت نیزارها (عمق ۱.۵ تا ۲.۵ متر)' : 'لکه‌های آفتاب‌گیر با عمق کمتر از ۱ متر',
          bait: waterTemp > 15 ? 'بویله‌های پروتئینی طعم‌دار با پاپ‌آپ ذرت تخمیری' : 'کرم خاکی و ماگوت (تله‌طعمه‌های سبک و متحرک)',
          rig: 'ریسه لیدر مونو با قلاب پپت شماره ۶ و فیدر متد ۳۰ گرمی',
        };
      case 'trout':
        return {
          column: 'لایه بالایی تا میانی در مجاورت جریان‌های هوادهی شده',
          bait: 'اسپون نقره‌ای ۳ تا ۵ گرمی، لبه نارنجی یا پاوربیت فسفری',
          rig: 'ریسه شناور با نخ نازک فلوروکربن شماره ۰.۱۶',
        };
      default:
        return {
          column: 'شیب‌های عمقی و لبه گیاهان آبزی',
          bait: 'طعمه ژله‌ای شبیه ماهی یا بچه ماهی زنده',
          rig: 'ریسه دراپ‌شات یا جیگ‌هد ۵ گرمی',
        };
    }
  };

  const tips = getTacticalTips();

  return (
    <div className="space-y-2">
      <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider pr-1">
        راهنمای تاکتیکی و استراتژی پرتاب
      </h3>
      <GlassCard className="p-3.5 space-y-3">
        <div className="flex items-start gap-2.5">
          <Wind className="w-4 h-4 text-cyan-brand flex-shrink-0 mt-0.5" />
          <div className="text-xs">
            <span className="font-bold text-slate-200">ساحل هدف پرتاب (بادگیر): </span>
            <span className="text-cyan-neon font-medium">{windwardShoreText}</span>
          </div>
        </div>

        <div className="flex items-start gap-2.5">
          <Anchor className="w-4 h-4 text-amber-gold flex-shrink-0 mt-0.5" />
          <div className="text-xs">
            <span className="font-bold text-slate-200">ستون و عمق پیشنهادی: </span>
            <span className="text-slate-300">{tips.column}</span>
          </div>
        </div>

        <div className="flex items-start gap-2.5">
          <Disc className="w-4 h-4 text-cyan-neon flex-shrink-0 mt-0.5" />
          <div className="text-xs">
            <span className="font-bold text-slate-200">طعمه بهینه و کارساز: </span>
            <span className="text-slate-300">{tips.bait}</span>
          </div>
        </div>
      </GlassCard>
    </div>
  );
};