import { geojson } from 'flatgeobuf';
import waterDataUrl from '../../../assets/iran_water.fgb?url';
import { GeoLocation, WaterDetectionResult } from '../../../core/types/forecast';

interface WaterFeature {
  geometry: { type: string; coordinates: unknown } | null;
  properties?: Record<string, string | null | undefined>;
}

interface ClosestFeature {
  feature: WaterFeature;
  distanceMeters: number;
}

type Point = [number, number];
interface BoundingBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

interface OverpassElement {
  type: 'node' | 'way' | 'relation';
  lat?: number;
  lon?: number;
  geometry?: Array<{ lat: number; lon: number }>;
  tags?: Record<string, string>;
}

interface OverpassResponse {
  elements?: OverpassElement[];
}

const WATER_TYPES: Record<string, WaterDetectionResult['type']> = {
  reservoir: 'reservoir', water: 'reservoir', pond: 'reservoir',
  wetland: 'wetland', river: 'river', stream: 'river', canal: 'river',
  drain: 'river', marine: 'marine',
};

export class WaterDetectorService {
  private static readonly SEARCH_RADIUS_METERS = 1000;
  private static readonly CACHE_TTL_MS = 120000;
  private static readonly IRAN_BOUNDS = { minLat: 24, maxLat: 40.5, minLng: 44, maxLng: 63.5 };
  private static readonly OVERPASS_ENDPOINTS = [
    'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
    'https://overpass.private.coffee/api/interpreter',
  ];
  private static readonly cache = new Map<string, { expiresAt: number; result: WaterDetectionResult }>();
  private static readonly inFlight = new Map<string, Promise<WaterDetectionResult>>();

  public static async evaluateHydrography(coords: GeoLocation): Promise<WaterDetectionResult> {
    const cacheKey = `${coords.lat.toFixed(4)},${coords.lng.toFixed(4)}`;
    const cached = this.cache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) return cached.result;
    const activeRequest = this.inFlight.get(cacheKey);
    if (activeRequest) return activeRequest;

    const request = this.scanWaterFeatures(coords, cacheKey);
    this.inFlight.set(cacheKey, request);
    try {
      return await request;
    } finally {
      this.inFlight.delete(cacheKey);
    }
  }

  private static async scanWaterFeatures(coords: GeoLocation, cacheKey: string): Promise<WaterDetectionResult> {
    let candidates: WaterFeature[];
    let externalApiUnavailable = false;
    if (this.isWithinIran(coords)) {
      candidates = await this.queryWaterFeatures(this.getBoundingBox(coords.lat, coords.lng, this.SEARCH_RADIUS_METERS));
    } else {
      const response = await this.queryExternalWaterFeatures(coords);
      candidates = response.features;
      externalApiUnavailable = !response.available;
    }
    const closest = candidates
      .map(feature => ({ feature, distanceMeters: this.featureDistance(feature, coords.lat, coords.lng) }))
      .filter(candidate => candidate.distanceMeters <= this.SEARCH_RADIUS_METERS)
      .sort((a, b) => a.distanceMeters - b.distanceMeters)[0];

    const result = externalApiUnavailable ? {
      hasWater: false,
      detectionStatus: 'unknown' as const,
      type: 'dry_land' as const,
      confidence: 0,
      distanceMeters: -1,
    } : closest ? this.resultFromFeature(closest) : {
      hasWater: false,
      detectionStatus: 'confirmed' as const,
      type: 'dry_land' as const,
      confidence: 0.96,
      distanceMeters: 999,
    };
    this.cache.set(cacheKey, { expiresAt: Date.now() + this.CACHE_TTL_MS, result });
    return result;
  }

  private static isWithinIran(coords: GeoLocation): boolean {
    const bounds = this.IRAN_BOUNDS;
    return coords.lat >= bounds.minLat && coords.lat <= bounds.maxLat && coords.lng >= bounds.minLng && coords.lng <= bounds.maxLng;
  }

  private static async queryExternalWaterFeatures(coords: GeoLocation): Promise<{ features: WaterFeature[]; available: boolean }> {
    const query = `[out:json][timeout:8];(nwr(around:${this.SEARCH_RADIUS_METERS},${coords.lat},${coords.lng})["natural"~"^(water|coastline|bay|wetland|spring|hot_spring|geyser)$"];nwr(around:${this.SEARCH_RADIUS_METERS},${coords.lat},${coords.lng})["water"];nwr(around:${this.SEARCH_RADIUS_METERS},${coords.lat},${coords.lng})["landuse"~"^(reservoir|basin)$"];nwr(around:${this.SEARCH_RADIUS_METERS},${coords.lat},${coords.lng})["waterway"~"^(river|stream|canal|ditch|drain|tidal_channel|flowline|dam|weir|waterfall|rapids)$"];);out tags geom;`;

    for (const endpoint of this.OVERPASS_ENDPOINTS) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 9000);
      try {
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
          body: `data=${encodeURIComponent(query)}`,
          signal: controller.signal,
        });
        if (!response.ok) continue;
        const data = (await response.json()) as OverpassResponse;
        return {
          features: (data.elements || [])
            .map(element => this.overpassElementToFeature(element))
            .filter((feature): feature is WaterFeature => feature !== null),
          available: true,
        };
      } catch {
        // Try the next public Overpass endpoint.
      } finally {
        clearTimeout(timeoutId);
      }
    }

    return { features: [], available: false };
  }

  private static overpassElementToFeature(element: OverpassElement): WaterFeature | null {
    const properties = element.tags || {};
    if (element.type === 'node' && element.lat !== undefined && element.lon !== undefined) {
      return { geometry: { type: 'Point', coordinates: [element.lon, element.lat] }, properties };
    }
    if (!element.geometry || element.geometry.length < 2) return null;

    const coordinates = element.geometry.map(point => [point.lon, point.lat] as Point);
    const isArea = Boolean(properties.water || properties.natural === 'water' || properties.natural === 'wetland' || properties.natural === 'bay' || properties.landuse === 'reservoir' || properties.landuse === 'basin');
    return {
      geometry: isArea && coordinates.length > 3 ? { type: 'Polygon', coordinates: [coordinates] } : { type: 'LineString', coordinates },
      properties,
    };
  }

  private static async queryWaterFeatures(bbox: BoundingBox): Promise<WaterFeature[]> {
    const features: WaterFeature[] = [];
    for await (const feature of geojson.deserialize(waterDataUrl, bbox)) features.push(feature as WaterFeature);
    return features;
  }

  private static resultFromFeature(candidate: ClosestFeature): WaterDetectionResult {
    const properties = candidate.feature.properties || {};
    const rawType = String(properties.fclass || properties.type || properties.natural || properties.waterway || 'water').toLowerCase();
    const name = properties.name && properties.name !== 'None' && properties.name !== 'NULL'
      ? properties.name
      : 'منبع آب ثبت‌شده در فایل ایران';
    return {
      hasWater: true,
      detectionStatus: 'confirmed',
      waterBodyName: name,
      type: WATER_TYPES[rawType] || 'reservoir',
      confidence: candidate.distanceMeters === 0 ? 0.98 : 0.94,
      distanceMeters: Math.round(candidate.distanceMeters),
    };
  }

  private static getBoundingBox(lat: number, lon: number, radiusMeters: number): BoundingBox {
    const latDelta = radiusMeters / 111320;
    const lonDelta = radiusMeters / (111320 * Math.cos((lat * Math.PI) / 180));
    return { minX: lon - lonDelta, minY: lat - latDelta, maxX: lon + lonDelta, maxY: lat + latDelta };
  }

  private static featureDistance(feature: WaterFeature, lat: number, lon: number): number {
    const geometry = feature.geometry;
    if (!geometry) return Number.POSITIVE_INFINITY;
    if (geometry.type === 'Polygon') return this.polygonDistance(lat, lon, geometry.coordinates as Point[][]);
    if (geometry.type === 'MultiPolygon') return Math.min(...(geometry.coordinates as Point[][][]).map(polygon => this.polygonDistance(lat, lon, polygon)));
    if (geometry.type === 'LineString') return this.lineDistance(lat, lon, geometry.coordinates as Point[]);
    if (geometry.type === 'MultiLineString') return Math.min(...(geometry.coordinates as Point[][]).map(line => this.lineDistance(lat, lon, line)));
    if (geometry.type === 'Point') {
      const [pointLon, pointLat] = geometry.coordinates as Point;
      return this.haversineMeters(lat, lon, pointLat, pointLon);
    }
    return Number.POSITIVE_INFINITY;
  }

  private static polygonDistance(lat: number, lon: number, rings: Point[][]): number {
    if (rings.length > 0 && this.isPointInPolygon(lat, lon, rings)) return 0;
    return Math.min(...rings.map(ring => this.lineDistance(lat, lon, ring)));
  }

  private static lineDistance(lat: number, lon: number, points: Point[]): number {
    let closest = Number.POSITIVE_INFINITY;
    for (let index = 1; index < points.length; index += 1) {
      closest = Math.min(closest, this.distanceToSegment(lat, lon, points[index - 1], points[index]));
    }
    return closest;
  }

  private static isPointInPolygon(lat: number, lon: number, rings: Point[][]): boolean {
    if (!this.pointInRing(lat, lon, rings[0])) return false;
    return rings.slice(1).every(ring => !this.pointInRing(lat, lon, ring));
  }

  private static pointInRing(lat: number, lon: number, ring: Point[]): boolean {
    let inside = false;
    for (let index = 0, previous = ring.length - 1; index < ring.length; previous = index++) {
      const [currentLon, currentLat] = ring[index];
      const [previousLon, previousLat] = ring[previous];
      const crosses = (currentLat > lat) !== (previousLat > lat);
      if (crosses && lon < ((previousLon - currentLon) * (lat - currentLat)) / (previousLat - currentLat) + currentLon) inside = !inside;
    }
    return inside;
  }

  private static distanceToSegment(lat: number, lon: number, start: Point, end: Point): number {
    const scale = Math.cos((lat * Math.PI) / 180);
    const px = lon * scale;
    const py = lat;
    const ax = start[0] * scale;
    const ay = start[1];
    const bx = end[0] * scale;
    const by = end[1];
    const dx = bx - ax;
    const dy = by - ay;
    const lengthSquared = dx * dx + dy * dy;
    const ratio = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSquared));
    return this.haversineMeters(lat, lon, ay + ratio * dy, (ax + ratio * dx) / scale);
  }

  private static haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const earthRadius = 6371000;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
    return earthRadius * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }
}