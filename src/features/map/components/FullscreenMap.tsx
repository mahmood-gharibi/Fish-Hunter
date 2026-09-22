import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import markerSvgRaw from '../../../assets/marker.svg?raw';
import { GeoLocation } from '../../../core/types/forecast';
import { TileProvider, TileLayerSwitch } from './TileLayerSwitch';
import { Navigation, Settings } from 'lucide-react';

type FishMarkerColor = 'red' | 'green' | 'blue' | 'amber' | 'purple' | 'navy' | 'crimson' | 'slate';

interface FullscreenMapProps {
  selectedCoords: GeoLocation;
  suggestedCoords?: GeoLocation | null;
  onSelectCoords: (coords: GeoLocation) => void;
  onLocateMe: () => void;
  isLocating: boolean;
  currentTile: TileProvider;
  onChangeTile: (tile: TileProvider) => void;
  onMapZoomChange?: (zoom: number) => void;
  mapFocusRequest?: { lat: number; lng: number; zoom: number } | null;
  onMapFocusHandled?: () => void;
  scanPulse?: { coords: GeoLocation; color: 'green' | 'red'; radiusMeters: number; displaySeconds?: number; sources?: GeoLocation[]; showWaterMarkers?: boolean } | null;
  onSettingsToggle?: () => void;
  fishMarkerColor?: FishMarkerColor;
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
  onSettingsToggle,
  fishMarkerColor = 'red',
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const suggestedMarkerRef = useRef<L.Marker | null>(null);
  const scanCircleRef = useRef<L.Circle | null>(null);
  const scanLayerGroupRef = useRef<L.LayerGroup | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const resizeRafRef = useRef<number | null>(null);
  const [isLayerMenuOpen, setIsLayerMenuOpen] = useState(false);

  const fishPalette: Record<FishMarkerColor, string> = {
    red: '#ef4444',
    green: '#22c55e',
    blue: '#2563eb',
    amber: '#f59e0b',
    purple: '#8b5cf6',
    navy: '#0f172a',
    crimson: '#dc2626',
    slate: '#475569',
  };

  const getFishIcon = (color: FishMarkerColor, zoom: number = 14) => {
    const scale = Math.min(1.35, Math.max(0.72, 0.82 + (zoom - 12) * 0.11));
    const baseSize = Math.round(52 * scale);
    const svgMarkup = markerSvgRaw
      .replace(/fill="#000000"/gi, `fill="${fishPalette[color]}"`)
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

    const fishIcon = getFishIcon(fishMarkerColor, map.getZoom());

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

    return () => {
      resizeObserver.disconnect();
      if (resizeRafRef.current !== null) {
        cancelAnimationFrame(resizeRafRef.current);
        resizeRafRef.current = null;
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
    if (!markerRef.current || !mapInstanceRef.current) return;
    const nextIcon = getFishIcon(fishMarkerColor, mapInstanceRef.current.getZoom());
    markerRef.current.setIcon(nextIcon);
  }, [fishMarkerColor]);

  useEffect(() => {
    if (!mapInstanceRef.current || !markerRef.current) return;

    const handleZoomChange = () => {
      const nextIcon = getFishIcon(fishMarkerColor, mapInstanceRef.current!.getZoom());
      markerRef.current?.setIcon(nextIcon);
    };

    mapInstanceRef.current.on('zoomend', handleZoomChange);
    return () => {
      mapInstanceRef.current?.off('zoomend', handleZoomChange);
    };
  }, [fishMarkerColor]);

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
    const { lat, lng, zoom } = mapFocusRequest;
    mapInstanceRef.current.flyTo([lat, lng], zoom, { animate: true, duration: 0.9 });
    onMapFocusHandled?.();
  }, [mapFocusRequest, onMapFocusHandled]);

  useEffect(() => {
    if (!mapInstanceRef.current) return;
    if (!scanLayerGroupRef.current) return;

    if (scanCircleRef.current) {
      scanCircleRef.current.remove();
      scanCircleRef.current = null;
    }
    scanLayerGroupRef.current.clearLayers();

    if (!scanPulse) return;

    const circle = L.circle([scanPulse.coords.lat, scanPulse.coords.lng], {
      radius: scanPulse.radiusMeters,
      color: scanPulse.color,
      fillColor: scanPulse.color,
      fillOpacity: 0.16,
      opacity: 0.8,
      weight: 2,
    }).addTo(scanLayerGroupRef.current);
    scanCircleRef.current = circle;

    if (scanPulse.showWaterMarkers !== false) {
      (scanPulse.sources ?? []).forEach(source => {
        L.circleMarker([source.lat, source.lng], {
          radius: 5,
          color: scanPulse.color,
          fillColor: scanPulse.color,
          fillOpacity: 0.9,
          weight: 2,
        }).addTo(scanLayerGroupRef.current!);
      });
    }

    const cleanup = window.setTimeout(() => {
      scanLayerGroupRef.current?.clearLayers();
      scanCircleRef.current = null;
    }, (scanPulse.displaySeconds ?? 5) * 1000);

    return () => {
      window.clearTimeout(cleanup);
      scanLayerGroupRef.current?.clearLayers();
      scanCircleRef.current = null;
    };
  }, [scanPulse]);

  return (
    <div className="relative w-full h-full">
      <div ref={mapContainerRef} className="w-full h-full z-0" />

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
            className="z-[450] flex h-11 w-11 items-center justify-center rounded-full border border-violet-400/55 bg-marine-950/90 text-violet-200 shadow-lg shadow-violet-500/10 backdrop-blur-md ring-1 ring-violet-400/15 transition-all duration-300 ease-out active:scale-95"
            aria-label="تنظیمات"
          >
            <Settings className="h-5 w-5" />
          </button>
        </div>
      </div>

    </div>
  );
};