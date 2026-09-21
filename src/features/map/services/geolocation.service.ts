import { Geolocation } from '@capacitor/geolocation';
import { GeoLocation } from '../../../core/types/forecast';

export class GeolocationService {
  public static async getCurrentPosition(): Promise<GeoLocation> {
    try {
      const position = await Geolocation.getCurrentPosition({
        enableHighAccuracy: true,
        timeout: 10000,
      });

      return {
        lat: position.coords.latitude,
        lng: position.coords.longitude,
      };
    } catch {
      // فال‌بک امن برای وب و در صورت رد دسترسی: موقعیت آب‌بندان‌های بابلسر
      return {
        lat: 36.6712,
        lng: 52.6105,
      };
    }
  }
}