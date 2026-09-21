export interface IranSpotPreset {
  id: string;
  name: string;
  category: 'آب‌بندان' | 'سد' | 'تالاب' | 'دریا' | 'کویر';
  lat: number;
  lng: number;
}

export const IRAN_NOTABLE_SPOTS: IranSpotPreset[] = [
  { id: 'babolsar_abbandan', name: 'آب‌بندان‌های بابلسر و فریدونکنار', category: 'آب‌بندان', lat: 36.6712, lng: 52.6105 },
  { id: 'latian_dam', name: 'سد لتیان (لواسانات)', category: 'سد', lat: 35.7932, lng: 51.6841 },
  { id: 'karaj_dam', name: 'سد امیرکبیر (کرج)', category: 'سد', lat: 35.9421, lng: 51.0853 },
  { id: 'anzali_wetland', name: 'تالاب انزلی (سرخانکل)', category: 'تالاب', lat: 37.4529, lng: 49.3812 },
  { id: 'caspian_shore', name: 'نوار ساحلی دریای خزر (نوشهر)', category: 'دریا', lat: 36.6575, lng: 51.5034 },
  { id: 'lut_desert', name: 'تست خشکی: قلب کویر لوت (بدون آب)', category: 'کویر', lat: 30.2831, lng: 58.8021 },
];

export const CASPIAN_BOUNDS = { minLat: 36.5, maxLat: 42.0, minLng: 48.0, maxLng: 54.5 };
export const PERSIAN_GULF_BOUNDS = { minLat: 24.0, maxLat: 30.5, minLng: 48.5, maxLng: 57.0 };
export const OMAN_SEA_BOUNDS = { minLat: 24.5, maxLat: 26.5, minLng: 57.0, maxLng: 62.0 };
export const URMIA_LAKE_BOUNDS = { minLat: 37.0, maxLat: 38.3, minLng: 45.0, maxLng: 46.0 };