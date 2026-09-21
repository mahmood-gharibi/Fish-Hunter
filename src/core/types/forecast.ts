export type TargetFishSpecies = 'carp' | 'trout' | 'pike' | 'zander';
export type HabitatType = 'shallow_reservoir' | 'deep_dam' | 'river' | 'sea_coastal';

export interface GeoLocation {
  lat: number;
  lng: number;
  title?: string;
}

export interface WaterDetectionResult {
  hasWater: boolean;
  detectionStatus?: 'confirmed' | 'unknown';
  waterBodyName?: string;
  type: 'marine' | 'reservoir' | 'river' | 'wetland' | 'manual_override' | 'dry_land';
  confidence: number;
  distanceMeters: number;
}

export interface WeatherMetrics {
  currentTemp: number;
  temp24hAvg: number;
  currentPressure: number;
  pressureDelta6h: number; // delta P over 6 hours (hPa)
  windSpeedKmh: number;
  windDirectionDeg: number;
  cloudCoverPercent: number;
  waterTempEstimated: number;
}

export interface SolunarEvaluation {
  phaseName: string;
  moonIlluminationPercent: number;
  isMajorFeedingPeriod: boolean;
  isGoldenDoublePeak: boolean;
  score: number; // 0 to 100
}

export interface FactorBreakdownItem {
  id: string;
  title: string;
  weight: number;
  score: number;
  displayValue: string;
  scientificInsight: string;
  status: 'optimal' | 'moderate' | 'poor' | 'critical';
}

export interface BiteCalculationResult {
  totalBiteScore: number; // 0 to 100
  ratingLabel: string;
  colorHex: string;
  factors: FactorBreakdownItem[];
  isHardCapped: boolean;
  hardCapReason?: string;
  windwardShoreBearing: number;
  windwardShoreText: string;
  solunar: SolunarEvaluation;
}

export interface HourlyForecastItem {
  timeLabel: string;
  timestamp: string;
  biteScore: number;
  temp: number;
  pressureDelta: number;
}