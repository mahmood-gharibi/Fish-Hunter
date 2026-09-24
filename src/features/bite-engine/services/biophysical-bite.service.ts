import {
  WeatherMetrics,
  TargetFishSpecies,
  HabitatType,
  BiteCalculationResult,
  FactorBreakdownItem,
  SolunarEvaluation,
} from '../../../core/types/forecast';
import { formatCompassDirection } from '../../../shared/utils/formatters';

export class BiophysicalBiteService {
  /**
   * هسته مرکزی محاسبات غیرخطی ۵ عامله فیزیولوژی ماهی
   */
  public static calculate(
    weather: WeatherMetrics,
    species: TargetFishSpecies = 'carp',
    habitat: HabitatType = 'shallow_reservoir'
  ): BiteCalculationResult {
    // ۱. فاکتور دیفرانسیلی فشار (وزن ۳۵٪)
    const baroFactor = this.evaluateBarometricPressure(weather.pressureDelta6h);

    // ۲. فاکتور دمای مؤثر آب و سدهای گونه‌ای (وزن ۲۵٪)
    const tempFactor = this.evaluateWaterTemperature(weather, species, habitat);

    // ۳. فاکتور گرانش ماه و چرخه‌های سولونار (وزن ۲۰٪)
    const solunar = this.evaluateSolunarGravity();

    // ۴. دینامیک باد و ساحل بادگیر (وزن ۱۰٪)
    const windFactor = this.evaluateWindDynamics(weather.windSpeedKmh);

    // ۵. نفوذ نور و ابرناکی (وزن ۱۰٪)
    const cloudFactor = this.evaluateCloudCover(weather.cloudCoverPercent);

    // محاسبه وزنی نمره پایه
    let rawScore =
      baroFactor.score * 0.35 +
      tempFactor.score * 0.25 +
      solunar.score * 0.20 +
      windFactor.score * 0.10 +
      cloudFactor.score * 0.10;

    let isHardCapped = false;
    let hardCapReason: string | undefined;

    // اعمال سد فیزیولوژیک کپور: خواب زمستانی (Torpor) در آب زیر ۱۰ درجه
    if (species === 'carp' && weather.waterTempEstimated < 10) {
      isHardCapped = true;
      hardCapReason = 'دمای آب زیر ۱۰ درجه: توقف متابولیسم کپور (خواب زمستانه)';
      rawScore = Math.min(rawScore, 18);
    }

    // اعمال سد فیزیولوژیک قزل‌آلا: استرس تنفسی و افت شدید اکسیژن در آب بالای ۲۰ درجه
    if (species === 'trout' && weather.waterTempEstimated > 20) {
      isHardCapped = true;
      hardCapReason = 'دمای آب بالای ۲۰ درجه: افت بحرانی اکسیژن محلول و قفل دهان قزل‌آلا';
      rawScore = Math.min(rawScore, 15);
    }

    // صعود ناگهانی فشار بارومتریک (> 2.5 hPa)
    if (weather.pressureDelta6h > 2.5) {
      isHardCapped = true;
      hardCapReason = 'صعود ناگهانی فشار بعد از عبور جبهه هوا (فشردگی کیسه شنا)';
      rawScore = Math.min(rawScore, 28);
    }

    const finalScore = Math.round(Math.min(100, Math.max(5, rawScore)));

    // محاسبه ساحل بادگیر (Windward Shore) جهت تجمع لاروها و پلانکتون‌ها
    const windwardShoreBearing = (weather.windDirectionDeg + 180) % 360;
    const windwardShoreText = `دیواره یا کرانه ${formatCompassDirection(windwardShoreBearing)} آب‌بندان (جهت وزش مستقیم باد)`;

    const factors: FactorBreakdownItem[] = [
      {
        id: 'barometer',
        title: 'روند دیفرانسیلی فشار (ΔP ۶ ساعته)',
        weight: 35,
        score: baroFactor.score,
        displayValue: `${weather.pressureDelta6h > 0 ? '+' : ''}${weather.pressureDelta6h.toFixed(1)} hPa`,
        scientificInsight: baroFactor.insight,
        status: baroFactor.status,
      },
      {
        id: 'water_temp',
        title: `دمای آب و متابولیسم (${this.getSpeciesLabel(species)})`,
        weight: 25,
        score: tempFactor.score,
        displayValue: `${weather.waterTempEstimated}°C (هوا: ${weather.currentTemp}°C)`,
        scientificInsight: tempFactor.insight,
        status: tempFactor.status,
      },
      {
        id: 'solunar',
        title: 'چرخه سولونار و گرانش قمری',
        weight: 20,
        score: solunar.score,
        displayValue: solunar.phaseName,
        scientificInsight: solunar.isGoldenDoublePeak
          ? 'اوج طلایی دوگانه: تقاطع جزرومد سولونار با غروب/سپیده‌دم!'
          : 'تاثیر جزرومد گرانشی بر تحریک عصب جانبی ماهی',
        status: solunar.score >= 75 ? 'optimal' : solunar.score >= 50 ? 'moderate' : 'poor',
      },
      {
        id: 'wind',
        title: 'باد و اکسیژن‌رسانی سطحی',
        weight: 10,
        score: windFactor.score,
        displayValue: `${weather.windSpeedKmh} km/h (${formatCompassDirection(weather.windDirectionDeg)})`,
        scientificInsight: windFactor.insight,
        status: windFactor.status,
      },
      {
        id: 'clouds',
        title: 'پوشش ابر و شکست نور در آب',
        weight: 10,
        score: cloudFactor.score,
        displayValue: `${weather.cloudCoverPercent}%`,
        scientificInsight: cloudFactor.insight,
        status: cloudFactor.status,
      },
    ];

    let ratingLabel = 'بسیار ضعیف';
    let colorHex = '#ef4444';

    if (finalScore >= 85) {
      ratingLabel = 'فوق‌العاده (گزش انفجاری)';
      colorHex = '#00fff5';
    } else if (finalScore >= 70) {
      ratingLabel = 'بسیار عالی و مساعد';
      colorHex = '#00adb5';
    } else if (finalScore >= 50) {
      ratingLabel = 'متوسط و نیازمند طعمه‌پاشی دقیق';
      colorHex = '#f5a623';
    }

    return {
      totalBiteScore: finalScore,
      ratingLabel,
      colorHex,
      factors,
      isHardCapped,
      hardCapReason,
      windwardShoreBearing,
      windwardShoreText,
      solunar,
    };
  }

  private static evaluateBarometricPressure(delta: number): { score: number; insight: string; status: 'optimal' | 'moderate' | 'poor' | 'critical' } {
    if (delta <= -1.0 && delta >= -3.5) {
      return {
        score: 98,
        insight: 'افت تدریجی فشار قبل از ورود سامانه؛ انبساط کیسه شنا و تغذیه حریصانه قبل از طوفان.',
        status: 'optimal',
      };
    }
    if (delta > -1.0 && delta <= 0.5) {
      return {
        score: 75,
        insight: 'فشار پایدار و خنثی؛ رفتار طبیعی و گشت‌زنی روتین در بستر.',
        status: 'moderate',
      };
    }
    if (delta > 2.5) {
      return {
        score: 18,
        insight: 'صعود شدید فشار پس از جبهه؛ فشرده‌شدن کیسه شنا، انفعال و فرورفتن ماهی به گل ولای.',
        status: 'critical',
      };
    }
    return {
      score: 45,
      insight: 'نوسان ناپایدار؛ دهان زدن محتاطانه با نیاز به ریسه‌های بسیار ظریف.',
      status: 'poor',
    };
  }

  private static evaluateWaterTemperature(weather: WeatherMetrics, species: TargetFishSpecies, habitat: HabitatType) {
    const temp = weather.waterTempEstimated;
    let score = 50;
    let insight = '';
    let status: 'optimal' | 'moderate' | 'poor' | 'critical' = 'moderate';

    if (species === 'carp') {
      if (temp >= 18 && temp <= 25) {
        score = 95;
        insight = 'محدوده دمایی زرین کپورماهیان؛ ترشح کامل آنزیم‌های گوارشی و تغذیه شدید بستر.';
        status = 'optimal';
      } else if (temp < 10) {
        score = 15;
        insight = 'آب سرد بحرانی؛ متابولیسم تقریباً متوقف شده است.';
        status = 'critical';
      } else {
        score = 65;
        insight = 'متابولیسم کند؛ مصرف طعمه‌های با پروتئین سبک و سایز کوچک توصیه می‌شود.';
        status = 'moderate';
      }
    } else if (species === 'trout') {
      if (temp >= 12 && temp <= 16) {
        score = 95;
        insight = 'دمای ایده آل سالمونیدها با غلظت بالای اکسیژن محلول.';
        status = 'optimal';
      } else if (temp > 20) {
        score = 15;
        insight = 'خطر تلفات و استرس دمایی؛ دهان ماهی قفل است.';
        status = 'critical';
      } else {
        score = 65;
        insight = 'فعالیت معتدل در لایه‌های جریان‌دار آب.';
        status = 'moderate';
      }
    } else {
      score = 70;
      insight = 'شرایط پایداری آب در زیستگاه انتخابی برقرار است.';
    }

    return { score, insight, status };
  }

  private static evaluateSolunarGravity(): SolunarEvaluation {
    const now = new Date();
    const localHour = now.getHours();
    const localMinutes = now.getMinutes();
    const localFraction = (localHour + localMinutes / 60) / 24;
    const solarAdjustedDay = new Date(now.getTime() - now.getTimezoneOffset() * 60 * 1000);
    const cycleDay = (solarAdjustedDay.getDate() + solarAdjustedDay.getMonth() * 30) % 29.53;
    const isFullOrNewMoon = cycleDay < 2 || (cycleDay > 13.5 && cycleDay < 16) || cycleDay > 28;

    const isDawnOrDusk = (localHour >= 5 && localHour <= 7) || (localHour >= 18 && localHour <= 20);
    const isLocalFeedingWindow = (localHour >= 5 && localHour <= 9) || (localHour >= 17 && localHour <= 21);

    const isGoldenDoublePeak = isFullOrNewMoon && isDawnOrDusk;
    const score = isGoldenDoublePeak ? 98 : isFullOrNewMoon && isLocalFeedingWindow ? 88 : isDawnOrDusk ? 75 : 50 + Math.round(localFraction * 8);

    return {
      phaseName: isFullOrNewMoon ? 'ماه کامل / نو (اوج کشند گرانشی)' : 'تربیع ماه (گرانش نرمال)',
      moonIlluminationPercent: Math.round((Math.sin((cycleDay / 29.53) * Math.PI) ** 2) * 100),
      isMajorFeedingPeriod: isFullOrNewMoon && isLocalFeedingWindow,
      isGoldenDoublePeak,
      score: Math.min(100, Math.max(20, score)),
    };
  }

  private static evaluateWindDynamics(speed: number) {
    if (speed >= 8 && speed <= 18) {
      return {
        score: 95,
        insight: 'ایجاد امواج منظم (Chop)، شکستن انعکاس نور سطحی و پوشش استتار فوق‌العاده برای نزدیک شدن ماهی به ساحل.',
        status: 'optimal' as const,
      };
    }
    if (speed < 5) {
      return {
        score: 40,
        insight: 'آب کاملاً آینه‌ای و زلال؛ هوشیاری فوق‌العاده ماهی در برابر نخ و پرتاب.',
        status: 'poor' as const,
      };
    }
    if (speed > 30) {
      return {
        score: 30,
        insight: 'امواج خشن و گل‌آلودگی شدید دهانه‌های ورودی؛ دشواری حفظ استقرار ریسه در آب.',
        status: 'critical' as const,
      };
    }
    return {
      score: 70,
      insight: 'جریان هوای ملایم؛ پرتاب لانسه و ریسه‌کشی بدون چالش.',
      status: 'moderate' as const,
    };
  }

  private static evaluateCloudCover(cloud: number) {
    if (cloud >= 40 && cloud <= 85) {
      return {
        score: 92,
        insight: 'نور پراکنده و نرم (Diffused Light)؛ خروج ماهی‌های شکاری از لانه‌ها و عمق به سمت آب‌های کم‌عمق.',
        status: 'optimal' as const,
      };
    }
    if (cloud < 20) {
      return {
        score: 50,
        insight: 'آفتاب تند مستقیم؛ فرار ماهی‌ها به زیر خزه و اعماق تاریک‌تر آب.',
        status: 'moderate' as const,
      };
    }
    return {
      score: 65,
      insight: 'آسمان پوشیده؛ ثبات نور در طول روز.',
      status: 'moderate' as const,
    };
  }

  private static getSpeciesLabel(species: TargetFishSpecies): string {
    const map: Record<TargetFishSpecies, string> = {
      carp: 'کپور معمولی/آمور',
      trout: 'قزل‌آلای رنگین‌کمان',
      pike: 'اردک‌ماهی',
      zander: 'سوف آب شیرین',
    };
    return map[species];
  }
}