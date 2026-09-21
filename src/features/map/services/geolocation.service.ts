import { Geolocation } from '@capacitor/geolocation';
import { GeoLocation } from '../../../core/types/forecast';

const FALLBACK_COORDS: GeoLocation = {
  lat: 36.6712,
  lng: 52.6105,
  title: 'آب‌بندان بابلسر',
};

export class GeolocationService {
  public static async getCurrentPosition(): Promise<GeoLocation> {
    try {
      const permission = await Geolocation.checkPermissions();
      if (permission.location !== 'granted') {
        const requested = await Geolocation.requestPermissions();
        if (requested.location !== 'granted') {
          return FALLBACK_COORDS;
        }
      }

      const position = await Geolocation.getCurrentPosition({
        enableHighAccuracy: true,
        timeout: 15000,
      });

      return {
        lat: position.coords.latitude,
        lng: position.coords.longitude,
        title: 'موقعیت فعلی من',
      };
    } catch {
      if (typeof navigator !== 'undefined' && navigator.geolocation) {
        try {
          const position = await new Promise<GeolocationPosition>((resolve, reject) => {
            navigator.geolocation.getCurrentPosition(resolve, reject, {
              enableHighAccuracy: true,
              timeout: 15000,
              maximumAge: 60000,
            });
          });

          return {
            lat: position.coords.latitude,
            lng: position.coords.longitude,
            title: 'موقعیت فعلی من',
          };
        } catch {
          return FALLBACK_COORDS;
        }
      }

      return FALLBACK_COORDS;
    }
  }
}