import { geojson } from 'flatgeobuf';
import waterDataUrl from '../../../assets/iran_water.fgb?url';
import { GeoGeometry, GeoLocation, WaterDetectionResult } from '../../../core/types/forecast';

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
  private static readonly bboxCache = new Map<string, { expiresAt: number; features: WaterFeature[] }>();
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

  public static async findNearestWaterSource(coords: GeoLocation): Promise<GeoLocation | null> {
    const sources = await this.findWaterSourcesInRadius(coords, this.SEARCH_RADIUS_METERS);
    if (!sources.length) {
      const searchSteps = [6000, 18000, 45000, 100000];
      for (const radius of searchSteps) {
        const widerSources = await this.findWaterSourcesInRadius(coords, radius);
        if (widerSources.length) return this.getClosestGeoLocation(coords, widerSources);
      }
      return null;
    }

    return this.getClosestGeoLocation(coords, sources);
  }

  public static async findWaterSourcesInRadius(coords: GeoLocation, radiusMeters: number): Promise<GeoLocation[]> {
    const bbox = this.getBoundingBox(coords.lat, coords.lng, radiusMeters);
    const features = await this.queryWaterFeatures(bbox);

    const matches = features
      .map(feature => ({
        feature,
        distanceMeters: this.featureDistance(feature, coords.lat, coords.lng),
        point: this.getFeaturePoint(feature, coords),
      }))
      .filter(entry => entry.distanceMeters <= radiusMeters)
      .map(entry => ({
        lat: entry.point?.lat ?? coords.lat,
        lng: entry.point?.lon ?? coords.lng,
        title: 'منبع آب موجود در محدوده',
        geometry: (entry.feature.geometry as GeoGeometry | null | undefined) ?? undefined,
        properties: entry.feature.properties ?? undefined,
      }));

    return matches.filter((entry, index, array) => array.findIndex(item => item.lat === entry.lat && item.lng === entry.lng) === index);
  }

  public static calculateDistanceMeters(a: GeoLocation, b: GeoLocation): number {
    return this.haversineMeters(a.lat, a.lng, b.lat, b.lng);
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
    const cacheKey = `${bbox.minX.toFixed(5)}:${bbox.minY.toFixed(5)}:${bbox.maxX.toFixed(5)}:${bbox.maxY.toFixed(5)}`;
    const cached = this.bboxCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.features;
    }

    const features: WaterFeature[] = [];

    try {
      const iterator = geojson.deserialize(waterDataUrl, bbox) as AsyncGenerator<WaterFeature>;
      for await (const feature of iterator) {
        features.push(feature as WaterFeature);
      }
      this.bboxCache.set(cacheKey, { expiresAt: Date.now() + 600000, features });
      return features;
    } catch {
      try {
        const response = await fetch(waterDataUrl);
        if (!response.ok) return [];
        const buffer = await response.arrayBuffer();
        const collection = geojson.deserialize(new Uint8Array(buffer), bbox as never) as { features?: WaterFeature[] };
        const results = collection.features ?? [];
        this.bboxCache.set(cacheKey, { expiresAt: Date.now() + 600000, features: results });
        return results;
      } catch {
        return [];
      }
    }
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

  private static getClosestGeoLocation(origin: GeoLocation, candidates: GeoLocation[]): GeoLocation {
    return candidates.reduce((closest, current) => {
      const closestDistance = this.calculateDistanceMeters(origin, closest);
      const currentDistance = this.calculateDistanceMeters(origin, current);
      return currentDistance < closestDistance ? current : closest;
    }, candidates[0]);
  }

  private static getCentroid(geometry: { coordinates?: unknown }): [number, number] | null {
    const coords = geometry.coordinates as unknown;
    if (!Array.isArray(coords) || !coords.length) return null;

    const first = coords[0];
    if (!Array.isArray(first)) return null;

    const ring = first as unknown[];
    const points: Point[] = ring
      .filter((entry): entry is Point => Array.isArray(entry) && entry.length >= 2 && typeof entry[0] === 'number' && typeof entry[1] === 'number')
      .map((entry: number[]) => [entry[0], entry[1]] as Point);

    if (!points.length) return null;

    const sum = points.reduce((acc, point) => {
      acc[0] += point[0];
      acc[1] += point[1];
      return acc;
    }, [0, 0] as [number, number]);

    return [sum[0] / points.length, sum[1] / points.length];
  }

  private static getFeaturePoint(feature: WaterFeature, origin: GeoLocation): { lat: number; lon: number } | null {
    const geometry = feature.geometry;
    if (!geometry) return null;

    if (geometry.type === 'Point') {
      const [lon, lat] = geometry.coordinates as Point;
      return { lat, lon };
    }

    if (geometry.type === 'Polygon') {
      const centroid = this.getCentroid(geometry);
      if (centroid) return { lat: centroid[1], lon: centroid[0] };
    }

    if (geometry.type === 'LineString') {
      const result = this.getFeatureDistanceAndClosestPoint(feature, origin.lat, origin.lng);
      return result.closestPoint;
    }

    if (geometry.type === 'MultiLineString') {
      const result = this.getFeatureDistanceAndClosestPoint(feature, origin.lat, origin.lng);
      return result.closestPoint;
    }

    return null;
  }

  private static getFeatureDistanceAndClosestPoint(feature: WaterFeature, lat: number, lon: number): { distanceMeters: number; closestPoint: { lat: number; lon: number } | null } {
    const geometry = feature.geometry;
    if (!geometry) return { distanceMeters: Number.POSITIVE_INFINITY, closestPoint: null };

    if (geometry.type === 'Polygon') {
      return this.getPolygonClosestPoint(lat, lon, geometry.coordinates as Point[][]);
    }

    if (geometry.type === 'MultiPolygon') {
      const polygonResults = (geometry.coordinates as Point[][][]).map(polygon => this.getPolygonClosestPoint(lat, lon, polygon));
      const best = polygonResults.reduce((bestResult, current) => current.distanceMeters < bestResult.distanceMeters ? current : bestResult, polygonResults[0] ?? { distanceMeters: Number.POSITIVE_INFINITY, closestPoint: null });
      return best;
    }

    if (geometry.type === 'LineString') {
      const distance = this.lineDistance(lat, lon, geometry.coordinates as Point[]);
      return { distanceMeters: distance, closestPoint: this.closestPointOnLine(lat, lon, geometry.coordinates as Point[]) };
    }

    if (geometry.type === 'MultiLineString') {
      const lines = (geometry.coordinates as Point[][]).map(line => ({
        distanceMeters: this.lineDistance(lat, lon, line),
        closestPoint: this.closestPointOnLine(lat, lon, line),
      }));
      const best = lines.reduce((bestResult, current) => current.distanceMeters < bestResult.distanceMeters ? current : bestResult, lines[0] ?? { distanceMeters: Number.POSITIVE_INFINITY, closestPoint: null });
      return best;
    }

    if (geometry.type === 'Point') {
      const [pointLon, pointLat] = geometry.coordinates as Point;
      return { distanceMeters: this.haversineMeters(lat, lon, pointLat, pointLon), closestPoint: { lat: pointLat, lon: pointLon } };
    }

    return { distanceMeters: Number.POSITIVE_INFINITY, closestPoint: null };
  }

  private static getPolygonClosestPoint(lat: number, lon: number, rings: Point[][]): { distanceMeters: number; closestPoint: { lat: number; lon: number } | null } {
    if (rings.length > 0 && this.isPointInPolygon(lat, lon, rings)) return { distanceMeters: 0, closestPoint: { lat, lon } };

    let bestDistance = Number.POSITIVE_INFINITY;
    let bestPoint: { lat: number; lon: number } | null = null;

    for (const ring of rings) {
      for (let index = 0; index < ring.length - 1; index += 1) {
        const current = ring[index];
        const next = ring[index + 1];
        const segmentClosest = this.closestOnSegment(lat, lon, current, next);
        if (segmentClosest.distanceMeters < bestDistance) {
          bestDistance = segmentClosest.distanceMeters;
          bestPoint = segmentClosest.closestPoint;
        }
      }
    }

    return { distanceMeters: bestDistance, closestPoint: bestPoint };
  }

  private static closestOnSegment(lat: number, lon: number, start: Point, end: Point): { distanceMeters: number; closestPoint: { lat: number; lon: number } } {
    const cosLat = Math.cos((lat * Math.PI) / 180);
    const px = lon * cosLat * 111320;
    const py = lat * 111320;
    const ax = start[0] * cosLat * 111320;
    const ay = start[1] * 111320;
    const bx = end[0] * cosLat * 111320;
    const by = end[1] * 111320;

    const dx = bx - ax;
    const dy = by - ay;
    const lengthSquared = dx * dx + dy * dy;
    let ratio = 0;

    if (lengthSquared !== 0) {
      ratio = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSquared));
    }

    const projectedX = ax + ratio * dx;
    const projectedY = ay + ratio * dy;
    const nearestLon = projectedX / (cosLat * 111320);
    const nearestLat = projectedY / 111320;
    const distanceMeters = Math.hypot(px - projectedX, py - projectedY);

    return { distanceMeters, closestPoint: { lat: nearestLat, lon: nearestLon } };
  }

  private static closestPointOnLine(lat: number, lon: number, points: Point[]): { lat: number; lon: number } | null {
    let bestDistance = Number.POSITIVE_INFINITY;
    let bestPoint: { lat: number; lon: number } | null = null;

    for (let index = 0; index < points.length - 1; index += 1) {
      const candidate = this.closestOnSegment(lat, lon, points[index], points[index + 1]);
      if (candidate.distanceMeters < bestDistance) {
        bestDistance = candidate.distanceMeters;
        bestPoint = candidate.closestPoint;
      }
    }

    return bestPoint;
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