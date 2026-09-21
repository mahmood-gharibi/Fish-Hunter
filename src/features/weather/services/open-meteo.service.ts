import { GeoLocation, WeatherMetrics, HourlyForecastItem } from '../../../core/types/forecast';

export class OpenMeteoService {
  /**
   * واکشی داده‌های دقیق ساعتی همراه با تحلیل گذشته‌نگر ۲۴ ساعته
   */
  public static async fetchMetrics(coords: GeoLocation): Promise<{
    current: WeatherMetrics;
    hourly: HourlyForecastItem[];
  }> {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat}&longitude=${coords.lng}&hourly=temperature_2m,surface_pressure,wind_speed_10m,wind_direction_10m,cloud_cover&past_days=1&forecast_days=2&timezone=auto`;
    
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error('ناتوانی در برقراری ارتباط با ماهواره Open-Meteo');
    }

    const data = await response.json();
    const times: string[] = data.hourly.time;
    const pressures: number[] = data.hourly.surface_pressure;
    const temps: number[] = data.hourly.temperature_2m;
    const windSpeeds: number[] = data.hourly.wind_speed_10m;
    const windDirs: number[] = data.hourly.wind_direction_10m;
    const clouds: number[] = data.hourly.cloud_cover;

    // پیدا کردن ایندکس ساعت جاری بر اساس زمان واقعی محلی، نه رشته‌ی ISO خام
    const now = new Date();
    let currentIndex = times.findIndex(t => {
      const parsed = new Date(t);
      return !Number.isNaN(parsed.getTime()) && parsed >= now;
    });
    if (currentIndex === -1) currentIndex = Math.max(0, times.length - 1);

    // محاسبه مشتق فشار بارومتریک در بازه ۶ ساعته گذشته
    const sixHoursBeforeIndex = Math.max(0, currentIndex - 6);
    const pCurrent = pressures[currentIndex];
    const p6hBefore = pressures[sixHoursBeforeIndex];
    const pressureDelta6h = pCurrent - p6hBefore;

    // میانگین متحرک ۲۴ ساعته دما برای پایداری حرارتی توده آب
    const past24hTemps = temps.slice(Math.max(0, currentIndex - 24), currentIndex + 1);
    const temp24hAvg = past24hTemps.reduce((a, b) => a + b, 0) / (past24hTemps.length || 1);

    const current: WeatherMetrics = {
      currentTemp: temps[currentIndex],
      temp24hAvg,
      currentPressure: pCurrent,
      pressureDelta6h,
      windSpeedKmh: windSpeeds[currentIndex],
      windDirectionDeg: windDirs[currentIndex],
      cloudCoverPercent: clouds[currentIndex],
      waterTempEstimated: Number((temp24hAvg * 0.75 + temps[currentIndex] * 0.25).toFixed(1)),
    };

    // آماده‌سازی بازه ۲۴ ساعته پیش‌رو برای تایم‌لاین موبایل و حذف ساعت‌های گذشته
    const hourly: HourlyForecastItem[] = [];
    for (let i = currentIndex; i < Math.min(currentIndex + 24, times.length); i++) {
      const itemDate = new Date(times[i]);
      if (Number.isNaN(itemDate.getTime()) || itemDate < now) continue;

      const pPrev = pressures[Math.max(0, i - 6)];
      const delta = pressures[i] - pPrev;
      const hourStr = times[i].slice(11, 16);

      hourly.push({
        timeLabel: hourStr,
        timestamp: times[i],
        temp: Math.round(temps[i]),
        pressureDelta: Number(delta.toFixed(1)),
        biteScore: 50, // در موتور بیوفیزیک مقدار دقیق تزریق خواهد شد
      });
    }

    return { current, hourly };
  }
}