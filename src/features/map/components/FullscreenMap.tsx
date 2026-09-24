import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import markerSvgRaw from '../../../assets/marker.svg?raw';
import { GeoLocation } from '../../../core/types/forecast';
import { TileProvider, TileLayerSwitch } from './TileLayerSwitch';
import { Navigation, Settings } from 'lucide-react';

interface FullscreenMapProps {
  selectedCoords: GeoLocation;
  suggestedCoords?: GeoLocation | null;
  onSelectCoords: (coords: GeoLocation) => void;
  onLocateMe: () => void;
  isLocating: boolean;
  currentTile: TileProvider;
  onChangeTile: (tile: TileProvider) => void;
  onMapZoomChange?: (zoom: number) => void;
  mapFocusRequest?: { lat: number; lng: number; zoom: number; fitRadiusMeters?: number } | null;
  onMapFocusHandled?: () => void;
  scanPulse?: { coords: GeoLocation; color: 'green' | 'red'; radiusMeters: number; displaySeconds?: number; sources?: GeoLocation[]; showWaterMarkers?: boolean } | null;
  scanOverlay?: { coords: GeoLocation; radiusMeters: number; sources?: GeoLocation[]; showWaterMarkers?: boolean; opacity?: number; animate?: boolean; visible?: boolean };
  onSettingsToggle?: () => void;
}

const TILE_URLS: Record<TileProvider, { url: string; sub?: string[]; attribution?: string }> = {
  base: {
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    sub: ['a', 'b', 'c'],
    attribution: '&copy; OpenStreetMap contributors',
  },
  topo: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
  },
  satellite: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
  },
  voyager: {
    url: 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png',
    sub: ['a', 'b', 'c', 'd'],
  },
};

export const FullscreenMap: React.FC<FullscreenMapProps> = ({
  selectedCoords,
  suggestedCoords,
  onSelectCoords,
  onLocateMe,
  isLocating,
  currentTile,
  onChangeTile,
  onMapZoomChange,
  mapFocusRequest,
  onMapFocusHandled,
  scanPulse,
  scanOverlay,
  onSettingsToggle,
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const suggestedMarkerRef = useRef<L.Marker | null>(null);
  const scanCircleRef = useRef<L.Circle | null>(null);
  const radarMarkerRef = useRef<L.Marker | null>(null);
  const scanLayerGroupRef = useRef<L.LayerGroup | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const resizeRafRef = useRef<number | null>(null);
  const geolocationWatchIdRef = useRef<number | null>(null);
  const [isLayerMenuOpen, setIsLayerMenuOpen] = useState(false);

  const getFishIcon = (zoom: number = 14) => {
    const scale = Math.min(1.35, Math.max(0.72, 0.82 + (zoom - 12) * 0.11));
    const baseSize = Math.round(52 * scale);
    const svgMarkup = markerSvgRaw
      .replace(/fill="#000000"/gi, 'fill="#ef4444"')
      .replace(/stroke-width="1"/gi, 'stroke-width="0"')
      .replace(/width="48"/gi, `width="${baseSize}"`)
      .replace(/height="48"/gi, `height="${baseSize}"`)
      .replace(/viewBox="0 0 48 48"/gi, `viewBox="0 0 48 48"`);

    return L.divIcon({
      className: 'map-fish-marker',
      html: `<div style="display:flex;align-items:center;justify-content:center;width:${baseSize}px;height:${baseSize}px;transform:scale(${scale});transform-origin:center;filter:drop-shadow(0 10px 18px rgba(15,23,42,0.5));">${svgMarkup}</div>`,
      iconSize: [baseSize, baseSize],
      iconAnchor: [baseSize / 2, baseSize / 2],
    });
  };

  const getWaterBoundaryStyle = (source: { geometry?: { type?: string }; properties?: Record<string, string | null | undefined> } = {}) => {
    const geometryType = source.geometry?.type;

    if (geometryType === 'LineString' || geometryType === 'MultiLineString') {
      return { color: '#ef4444', fillColor: '#f97316', fillOpacity: 0.24, weight: 3 };
    }

    if (geometryType === 'Polygon' || geometryType === 'MultiPolygon') {
      return { color: '#dc2626', fillColor: '#f97316', fillOpacity: 0.26, weight: 2.4 };
    }

    const rawType = String(
      source.properties?.fclass ||
      source.properties?.type ||
      source.properties?.natural ||
      source.properties?.waterway ||
      source.properties?.water ||
      source.properties?.landuse ||
      '',
    ).toLowerCase();

    if (rawType.includes('river') || rawType.includes('stream') || rawType.includes('canal') || rawType.includes('drain')) {
      return { color: '#ef4444', fillColor: '#f97316', fillOpacity: 0.24, weight: 3 };
    }

    if (rawType.includes('reservoir') || rawType.includes('lake') || rawType.includes('pond') || rawType.includes('basin') || rawType.includes('wetland')) {
      return { color: '#dc2626', fillColor: '#f97316', fillOpacity: 0.26, weight: 2.4 };
    }

    if (rawType.includes('marine') || rawType.includes('coast') || rawType.includes('bay') || rawType.includes('sea')) {
      return { color: '#b91c1c', fillColor: '#f97316', fillOpacity: 0.26, weight: 2.4 };
    }

    return { color: '#ef4444', fillColor: '#f97316', fillOpacity: 0.26, weight: 2.2 };
  };

  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [selectedCoords.lat, selectedCoords.lng],
      zoom: 14,
      zoomControl: false,
      attributionControl: false,
      fadeAnimation: true,
      touchZoom: true,
      scrollWheelZoom: true,
      doubleClickZoom: true,
      boxZoom: false,
      keyboard: false,
    });

    const tileInfo = TILE_URLS[currentTile];
    const initialTileLayer = L.tileLayer(tileInfo.url, {
      maxZoom: 19,
      subdomains: tileInfo.sub || ['a', 'b', 'c'],
      attribution: tileInfo.attribution,
      crossOrigin: true,
    }).addTo(map);

    tileLayerRef.current = initialTileLayer;

    const fishIcon = getFishIcon(map.getZoom());

    const targetIcon = L.divIcon({
      className: 'map-target-marker',
      html: '<div class="map-target-marker__core"></div>',
      iconSize: [24, 24],
      iconAnchor: [12, 12],
    });

    const marker = L.marker([selectedCoords.lat, selectedCoords.lng], { icon: fishIcon }).addTo(map);
    markerRef.current = marker;

    const suggestedMarker = L.marker([selectedCoords.lat, selectedCoords.lng], { icon: targetIcon }).addTo(map);
    suggestedMarkerRef.current = suggestedMarker;
    suggestedMarkerRef.current.setOpacity(0);

    const scanLayerGroup = L.layerGroup().addTo(map);
    scanLayerGroupRef.current = scanLayerGroup;

    map.on('zoomend', () => {
      onMapZoomChange?.(map.getZoom());
    });

    map.on('click', (e: L.LeafletMouseEvent) => {
      onSelectCoords({ lat: e.latlng.lat, lng: e.latlng.lng });
    });

    mapInstanceRef.current = map;

    resizeRafRef.current = requestAnimationFrame(() => {
      if (mapInstanceRef.current === map) {
        map.invalidateSize();
      }
    });

    const resizeObserver = new ResizeObserver(() => {
      if (mapInstanceRef.current === map) {
        map.invalidateSize();
      }
    });
    resizeObserver.observe(mapContainerRef.current);

    if (typeof navigator !== 'undefined' && 'geolocation' in navigator) {
      geolocationWatchIdRef.current = navigator.geolocation.watchPosition(() => undefined, () => undefined, {
        enableHighAccuracy: true,
        maximumAge: 60000,
        timeout: 15000,
      });
    }

    return () => {
      resizeObserver.disconnect();
      if (resizeRafRef.current !== null) {
        cancelAnimationFrame(resizeRafRef.current);
        resizeRafRef.current = null;
      }
      if (geolocationWatchIdRef.current !== null && typeof navigator !== 'undefined' && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(geolocationWatchIdRef.current);
        geolocationWatchIdRef.current = null;
      }
      if (scanCircleRef.current) {
        scanCircleRef.current.remove();
        scanCircleRef.current = null;
      }
      if (radarMarkerRef.current) {
        radarMarkerRef.current.remove();
        radarMarkerRef.current = null;
      }
      if (scanLayerGroupRef.current) {
        scanLayerGroupRef.current.clearLayers();
        scanLayerGroupRef.current = null;
      }
      if (tileLayerRef.current) {
        tileLayerRef.current.remove();
        tileLayerRef.current = null;
      }
      if (markerRef.current) {
        markerRef.current.remove();
        markerRef.current = null;
      }
      if (suggestedMarkerRef.current) {
        suggestedMarkerRef.current.remove();
        suggestedMarkerRef.current = null;
      }
      map.remove();
      if (mapInstanceRef.current === map) {
        mapInstanceRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!mapInstanceRef.current || !markerRef.current) return;
    markerRef.current.setLatLng([selectedCoords.lat, selectedCoords.lng]);
    mapInstanceRef.current.panTo([selectedCoords.lat, selectedCoords.lng], { animate: true, duration: 0.8 });
  }, [selectedCoords]);

  useEffect(() => {
    if (!mapInstanceRef.current || !markerRef.current) return;

    const handleZoomChange = () => {
      const nextIcon = getFishIcon(mapInstanceRef.current!.getZoom());
      markerRef.current?.setIcon(nextIcon);
    };

    mapInstanceRef.current.on('zoomend', handleZoomChange);
    return () => {
      mapInstanceRef.current?.off('zoomend', handleZoomChange);
    };
  }, []);

  useEffect(() => {
    if (!mapInstanceRef.current) return;
    if (!suggestedMarkerRef.current) return;
    if (suggestedCoords) {
      suggestedMarkerRef.current.setLatLng([suggestedCoords.lat, suggestedCoords.lng]);
      suggestedMarkerRef.current.setOpacity(1);
      return;
    }
    suggestedMarkerRef.current.setOpacity(0);
  }, [suggestedCoords]);

  useEffect(() => {
    if (!mapInstanceRef.current) return;
    if (tileLayerRef.current) {
      mapInstanceRef.current.removeLayer(tileLayerRef.current);
    }
    const tileInfo = TILE_URLS[currentTile];
    const newLayer = L.tileLayer(tileInfo.url, {
      maxZoom: 19,
      subdomains: tileInfo.sub || ['a', 'b', 'c'],
      attribution: tileInfo.attribution,
      crossOrigin: true,
    }).addTo(mapInstanceRef.current);

    requestAnimationFrame(() => {
      mapInstanceRef.current?.invalidateSize();
    });

    tileLayerRef.current = newLayer;
  }, [currentTile]);

  useEffect(() => {
    if (!mapInstanceRef.current || !mapFocusRequest) return;
    const { lat, lng, zoom, fitRadiusMeters } = mapFocusRequest;
    if (fitRadiusMeters) {
      const latDelta = fitRadiusMeters / 111320;
      const longitudeScale = Math.max(0.1, Math.cos((lat * Math.PI) / 180));
      const lngDelta = fitRadiusMeters / (111320 * longitudeScale);
      const bounds = L.latLngBounds(
        [lat - latDelta, lng - lngDelta],
        [lat + latDelta, lng + lngDelta],
      );
      mapInstanceRef.current.flyToBounds(bounds, { padding: [32, 32], maxZoom: zoom, animate: true, duration: 0.9 });
    } else {
      mapInstanceRef.current.flyTo([lat, lng], zoom, { animate: true, duration: 0.9 });
    }
    onMapFocusHandled?.();
  }, [mapFocusRequest, onMapFocusHandled]);

  useEffect(() => {
    if (!mapInstanceRef.current) return;
    if (!scanLayerGroupRef.current) return;

    if (scanCircleRef.current) {
      scanCircleRef.current.remove();
      scanCircleRef.current = null;
    }
    if (radarMarkerRef.current) {
      radarMarkerRef.current.remove();
      radarMarkerRef.current = null;
    }
    scanLayerGroupRef.current.clearLayers();

    const display = scanPulse
      ? { coords: scanPulse.coords, color: scanPulse.color, radiusMeters: scanPulse.radiusMeters, sources: scanPulse.sources, showWaterMarkers: scanPulse.showWaterMarkers, opacity: 0.8, animate: true }
      : scanOverlay?.visible
        ? { coords: scanOverlay.coords, color: 'green' as const, radiusMeters: scanOverlay.radiusMeters, sources: scanOverlay.sources, showWaterMarkers: scanOverlay.showWaterMarkers, opacity: scanOverlay.opacity ?? 0.55, animate: scanOverlay.animate ?? true }
        : null;

    if (!display) return;

    const getRadarDiameter = () => {
      const center = mapInstanceRef.current!.latLngToLayerPoint([display.coords.lat, display.coords.lng]);
      const edge = mapInstanceRef.current!.latLngToLayerPoint([display.coords.lat + display.radiusMeters / 111320, display.coords.lng]);
      return Math.max(120, Math.min(760, Math.abs(edge.y - center.y) * 2));
    };

    const updateRadar = () => {
      const diameter = getRadarDiameter();
      const radarTheme = display.color === 'red'
        ? { ink: '#ff4f6d', hot: '#ffd1d9', sweep: 'rgba(255,79,109,.48)', glow: 'rgba(255,79,109,.34)' }
        : { ink: '#22d3a7', hot: '#c9fff0', sweep: 'rgba(34,211,167,.48)', glow: 'rgba(34,211,167,.32)' };
      const icon = L.divIcon({
        className: 'map-radar-marker',
        html: `<div class="map-radar" style="--radar-size:${diameter}px;--radar-ink:${radarTheme.ink};--radar-hot:${radarTheme.hot};--radar-sweep:${radarTheme.sweep};--radar-glow:${radarTheme.glow}"><div class="map-radar__halo"></div><div class="map-radar__wash"></div><div class="map-radar__ring map-radar__ring--outer"></div><div class="map-radar__ring map-radar__ring--mid"></div><div class="map-radar__ring map-radar__ring--inner"></div><div class="map-radar__crosshair"></div>${display.animate ? '<div class="map-radar__sweep"></div><div class="map-radar__pulse"></div>' : ''}<div class="map-radar__core"><span></span></div></div>`,
        iconSize: [diameter, diameter],
        iconAnchor: [diameter / 2, diameter / 2],
      });
      radarMarkerRef.current?.setIcon(icon);
    };

    const radarMarker = L.marker([display.coords.lat, display.coords.lng], {
      icon: L.divIcon({ className: 'map-radar-marker', html: '', iconSize: [0, 0] }),
      interactive: false,
      zIndexOffset: 1000,
    }).addTo(scanLayerGroupRef.current);
    radarMarkerRef.current = radarMarker;
    updateRadar();
    mapInstanceRef.current.on('zoomend moveend resize', updateRadar);

    const circle = L.circle([display.coords.lat, display.coords.lng], {
      radius: display.radiusMeters,
      color: display.color === 'red' ? '#ff4f6d' : '#22d3a7',
      fillColor: display.color === 'red' ? '#ff4f6d' : '#22d3a7',
      fillOpacity: display.opacity * 0.22,
      opacity: display.opacity,
      weight: 2,
      dashArray: display.animate ? '12 12' : undefined,
      className: 'scan-radar-boundary',
    }).addTo(scanLayerGroupRef.current);
    scanCircleRef.current = circle;

    (display.sources ?? []).forEach(source => {
      const geometry = (source as { geometry?: { type?: string; coordinates?: unknown } } | undefined)?.geometry;
      if (!geometry || !geometry.type) {
        L.circleMarker([source.lat, source.lng], {
          radius: 5,
          color: display.color === 'red' ? '#ff4f6d' : '#22d3a7',
          fillColor: display.color === 'red' ? '#ff4f6d' : '#22d3a7',
          fillOpacity: 0.9,
          weight: 2,
        }).addTo(scanLayerGroupRef.current!);
        return;
      }

      if (!display.showWaterMarkers) {
        L.circleMarker([source.lat, source.lng], {
          radius: 5,
          color: display.color === 'red' ? '#ff4f6d' : '#22d3a7',
          fillColor: display.color === 'red' ? '#ff4f6d' : '#22d3a7',
          fillOpacity: 0.9,
          weight: 2,
        }).addTo(scanLayerGroupRef.current!);
        return;
      }

      const toLatLng = (point: unknown): [number, number] | null => {
        if (!Array.isArray(point) || point.length < 2) return null;
        const [lon, lat] = point as [number, number];
        if (typeof lon !== 'number' || typeof lat !== 'number') return null;
        return [lat, lon];
      };

      const drawFeature = (shape: { type: string; coordinates: unknown }) => {
        const boundaryStyle = getWaterBoundaryStyle(source as { geometry?: { type?: string }; properties?: Record<string, string | null | undefined> });

        if (shape.type === 'Polygon') {
          const rings = shape.coordinates as unknown[] | undefined;
          const coordinates = Array.isArray(rings)
            ? rings
                .map(ring => Array.isArray(ring)
                  ? ring
                      .map(point => toLatLng(point))
                      .filter((pair): pair is [number, number] => pair !== null)
                  : [])
                .filter(ring => ring.length > 1)
            : [];

          if (coordinates.length > 0) {
            L.polygon(coordinates, {
              color: boundaryStyle.color,
              fillColor: boundaryStyle.fillColor,
              fillOpacity: boundaryStyle.fillOpacity,
              weight: boundaryStyle.weight,
              opacity: 0.95,
              interactive: false,
            }).addTo(scanLayerGroupRef.current!);
          }
          return;
        }

        if (shape.type === 'LineString') {
          const points = (shape.coordinates as unknown[] | undefined) ?? [];
          const coordinates = points.map(point => toLatLng(point)).filter((pair): pair is [number, number] => pair !== null);
          if (coordinates.length > 1) {
            L.polyline(coordinates, {
              color: boundaryStyle.color,
              weight: boundaryStyle.weight + 0.6,
              opacity: 0.95,
              interactive: false,
            }).addTo(scanLayerGroupRef.current!);
          }
          return;
        }

        if (shape.type === 'MultiLineString') {
          const lines = (shape.coordinates as unknown[] | undefined) ?? [];
          lines.forEach(line => {
            if (!Array.isArray(line)) return;
            const coordinates = line.map(point => toLatLng(point)).filter((pair): pair is [number, number] => pair !== null);
            if (coordinates.length > 1) {
              L.polyline(coordinates, {
                color: boundaryStyle.color,
                weight: boundaryStyle.weight + 0.6,
                opacity: 0.95,
                interactive: false,
              }).addTo(scanLayerGroupRef.current!);
            }
          });
          return;
        }

        if (shape.type === 'MultiPolygon') {
          const polygons = (shape.coordinates as unknown[] | undefined) ?? [];
          polygons.forEach(polygon => {
            if (!Array.isArray(polygon)) return;
            const coordinates = polygon
              .map(ring => Array.isArray(ring)
                ? ring.map(point => toLatLng(point)).filter((pair): pair is [number, number] => pair !== null)
                : [])
              .filter(ring => ring.length > 1);

            if (coordinates.length > 0) {
              L.polygon(coordinates, {
                color: boundaryStyle.color,
                fillColor: boundaryStyle.fillColor,
                fillOpacity: boundaryStyle.fillOpacity,
                weight: boundaryStyle.weight,
                opacity: 0.95,
                interactive: false,
              }).addTo(scanLayerGroupRef.current!);
            }
          });
          return;
        }

        L.circleMarker([source.lat, source.lng], {
          radius: 5,
          color: display.color === 'red' ? '#ff4f6d' : '#22d3a7',
          fillColor: display.color === 'red' ? '#ff4f6d' : '#22d3a7',
          fillOpacity: 0.9,
          weight: 2,
        }).addTo(scanLayerGroupRef.current!);
      };

      drawFeature(geometry as { type: string; coordinates: unknown });
    });

    const cleanup = scanPulse ? window.setTimeout(() => {
      scanLayerGroupRef.current?.clearLayers();
      scanCircleRef.current = null;
    }, (scanPulse.displaySeconds ?? 5) * 1000) : null;

    return () => {
      if (cleanup) window.clearTimeout(cleanup);
      mapInstanceRef.current?.off('zoomend moveend resize', updateRadar);
      scanLayerGroupRef.current?.clearLayers();
      scanCircleRef.current = null;
      radarMarkerRef.current = null;
    };
  }, [scanPulse, scanOverlay]);

  return (
    <div className="relative h-full min-h-0 w-full">
      <div ref={mapContainerRef} className="relative z-0 h-full min-h-0 w-full" />

      <div className="absolute left-4 top-4 z-[450] flex flex-col items-start gap-2">
        <TileLayerSwitch
          currentTile={currentTile}
          onChange={onChangeTile}
          isOpen={isLayerMenuOpen}
          onOpenChange={setIsLayerMenuOpen}
        />

        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={onLocateMe}
            disabled={isLocating}
            className={`z-[450] flex h-11 w-11 items-center justify-center rounded-full border border-cyan-brand/55 bg-marine-950/90 text-cyan-neon shadow-lg shadow-cyan-brand/10 backdrop-blur-md ring-1 ring-cyan-brand/15 transition-all duration-300 ease-out active:scale-95 disabled:opacity-60 ${isLayerMenuOpen ? 'translate-y-[3.75rem]' : 'translate-y-0'}`}
            aria-label="موقعیت من"
          >
            <Navigation className={`w-5 h-5 ${isLocating ? 'animate-spin text-amber-gold' : ''}`} />
          </button>

          <button
            type="button"
            onClick={onSettingsToggle}
            className={`z-[450] flex h-11 w-11 items-center justify-center rounded-full border border-violet-400/55 bg-marine-950/90 text-violet-200 shadow-lg shadow-violet-500/10 backdrop-blur-md ring-1 ring-violet-400/15 transition-all duration-300 ease-out active:scale-95 ${isLayerMenuOpen ? 'translate-y-[3.75rem]' : 'translate-y-0'}`}
            aria-label="تنظیمات"
          >
            <Settings className="h-5 w-5" />
          </button>
        </div>
      </div>

    </div>
  );
};