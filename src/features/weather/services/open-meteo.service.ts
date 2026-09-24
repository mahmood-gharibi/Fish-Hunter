import { GeoLocation, WeatherMetrics, HourlyForecastItem } from '../../../core/types/forecast';

export class OpenMeteoService {
  private static readonly CACHE_KEY_PREFIX = 'fishcast-opentmeto-cache';
  private static readonly CACHE_TTL_MS = 12 * 60 * 60 * 1000;

  /**
   * واکشی داده‌های دقیق ساعتی همراه با تحلیل گذشته‌نگر ۲۴ ساعته
   */
  public static async fetchMetrics(coords: GeoLocation): Promise<{
    current: WeatherMetrics;
    hourly: HourlyForecastItem[];
  }> {
    const cacheKey = `${this.CACHE_KEY_PREFIX}:${coords.lat.toFixed(4)}:${coords.lng.toFixed(4)}`;
    const cached = this.readCache(cacheKey);
    if (cached) {
      return cached;
    }

    const url = `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat}&longitude=${coords.lng}&hourly=temperature_2m,surface_pressure,wind_speed_10m,wind_direction_10m,cloud_cover&past_days=1&forecast_days=2&timezone=auto`;

    try {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error('ناتوانی در برقراری ارتباط با ماهواره Open-Meteo');
      }

      const data = await response.json();
      const times: string[] = Array.isArray(data?.hourly?.time) ? data.hourly.time : [];
      const pressures: number[] = Array.isArray(data?.hourly?.surface_pressure) ? data.hourly.surface_pressure : [];
      const temps: number[] = Array.isArray(data?.hourly?.temperature_2m) ? data.hourly.temperature_2m : [];
      const windSpeeds: number[] = Array.isArray(data?.hourly?.wind_speed_10m) ? data.hourly.wind_speed_10m : [];
      const windDirs: number[] = Array.isArray(data?.hourly?.wind_direction_10m) ? data.hourly.wind_direction_10m : [];
      const clouds: number[] = Array.isArray(data?.hourly?.cloud_cover) ? data.hourly.cloud_cover : [];

      if (!times.length || !pressures.length || !temps.length || !windSpeeds.length || !windDirs.length || !clouds.length) {
        throw new Error('داده‌های Open-Meteo نامعتبر است');
      }

      const now = new Date();
      let currentIndex = times.findIndex(t => {
        const parsed = new Date(t);
        return !Number.isNaN(parsed.getTime()) && parsed >= now;
      });
      if (currentIndex === -1) currentIndex = Math.max(0, times.length - 1);

      const sixHoursBeforeIndex = Math.max(0, currentIndex - 6);
      const pCurrent = Number.isFinite(pressures[currentIndex]) ? pressures[currentIndex] : 1013;
      const p6hBefore = Number.isFinite(pressures[sixHoursBeforeIndex]) ? pressures[sixHoursBeforeIndex] : pCurrent;
      const pressureDelta6h = pCurrent - p6hBefore;

      const past24hTemps = temps.slice(Math.max(0, currentIndex - 24), currentIndex + 1);
      const temp24hAvg = past24hTemps.length
        ? past24hTemps.reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0) / past24hTemps.length
        : (Number.isFinite(temps[currentIndex]) ? temps[currentIndex] : 20);

      const current: WeatherMetrics = {
        currentTemp: Number.isFinite(temps[currentIndex]) ? temps[currentIndex] : 20,
        temp24hAvg,
        currentPressure: pCurrent,
        pressureDelta6h,
        windSpeedKmh: Number.isFinite(windSpeeds[currentIndex]) ? windSpeeds[currentIndex] : 0,
        windDirectionDeg: Number.isFinite(windDirs[currentIndex]) ? windDirs[currentIndex] : 0,
        cloudCoverPercent: Number.isFinite(clouds[currentIndex]) ? clouds[currentIndex] : 0,
        waterTempEstimated: Number((temp24hAvg * 0.75 + (Number.isFinite(temps[currentIndex]) ? temps[currentIndex] : temp24hAvg) * 0.25).toFixed(1)),
      };

      const hourly: HourlyForecastItem[] = [];
      for (let i = currentIndex; i < Math.min(currentIndex + 24, times.length); i++) {
        const itemDate = new Date(times[i]);
        if (Number.isNaN(itemDate.getTime()) || itemDate < now) continue;

        const pPrev = Number.isFinite(pressures[Math.max(0, i - 6)]) ? pressures[Math.max(0, i - 6)] : pressures[i];
        const delta = Number.isFinite(pressures[i]) ? pressures[i] - pPrev : 0;
        const hourStr = times[i]?.slice(11, 16) || '00:00';

        hourly.push({
          timeLabel: hourStr,
          timestamp: times[i],
          temp: Math.round(Number.isFinite(temps[i]) ? temps[i] : current.currentTemp),
          pressureDelta: Number(delta.toFixed(1)),
          biteScore: 50,
        });
      }

      const result = { current, hourly };
      this.writeCache(cacheKey, result);
      return result;
    } catch (error) {
      const fallback = this.readCache(cacheKey);
      if (fallback) {
        return fallback;
      }

      const fallbackCurrent: WeatherMetrics = {
        currentTemp: 22,
        temp24hAvg: 22,
        currentPressure: 1013,
        pressureDelta6h: 0,
        windSpeedKmh: 0,
        windDirectionDeg: 90,
        cloudCoverPercent: 50,
        waterTempEstimated: 22,
      };

      return {
        current: fallbackCurrent,
        hourly: Array.from({ length: 12 }, (_, index) => ({
          timeLabel: `${String((index + 1) % 24).padStart(2, '0')}:00`,
          timestamp: new Date(Date.now() + index * 60 * 60 * 1000).toISOString(),
          temp: 22,
          pressureDelta: 0,
          biteScore: 50,
        })),
      };
    }
  }

  private static readCache(cacheKey: string): { current: WeatherMetrics; hourly: HourlyForecastItem[] } | null {
    if (typeof window === 'undefined') return null;

    try {
      const raw = window.localStorage.getItem(cacheKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { expiresAt: number; value: { current: WeatherMetrics; hourly: HourlyForecastItem[] } };
      if (!parsed || !parsed.expiresAt || !parsed.value || parsed.expiresAt <= Date.now()) {
        window.localStorage.removeItem(cacheKey);
        return null;
      }
      return parsed.value;
    } catch {
      return null;
    }
  }

  private static writeCache(cacheKey: string, value: { current: WeatherMetrics; hourly: HourlyForecastItem[] }): void {
    if (typeof window === 'undefined') return;

    try {
      window.localStorage.setItem(cacheKey, JSON.stringify({
        expiresAt: Date.now() + this.CACHE_TTL_MS,
        value,
      }));
    } catch {
      // Ignore storage quota issues and keep in-memory dynamic fallbacks.
    }
  }
}