import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { GeoLocation } from '../../../core/types/forecast';
import { TileProvider, TileLayerSwitch } from './TileLayerSwitch';
import { Navigation } from 'lucide-react';

interface FullscreenMapProps {
  selectedCoords: GeoLocation;
  onSelectCoords: (coords: GeoLocation) => void;
  onLocateMe: () => void;
  isLocating: boolean;
  currentTile: TileProvider;
  onChangeTile: (tile: TileProvider) => void;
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
  onSelectCoords,
  onLocateMe,
  isLocating,
  currentTile,
  onChangeTile,
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const [isLayerMenuOpen, setIsLayerMenuOpen] = useState(false);

  // راه‌اندازی اولیه نقشه Leaflet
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

    const customIcon = L.divIcon({
      className: 'map-location-marker',
      html: `
        <div class="map-location-marker__ring">
          <div class="map-location-marker__flow"></div>
          <div class="map-location-marker__dot"></div>
        </div>
      `,
      iconSize: [36, 36],
      iconAnchor: [18, 18],
    });

    const marker = L.marker([selectedCoords.lat, selectedCoords.lng], { icon: customIcon }).addTo(map);
    markerRef.current = marker;

    map.on('click', (e: L.LeafletMouseEvent) => {
      onSelectCoords({ lat: e.latlng.lat, lng: e.latlng.lng });
    });

    requestAnimationFrame(() => {
      map.invalidateSize();
    });

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });
    resizeObserver.observe(mapContainerRef.current);

    mapInstanceRef.current = map;

    return () => {
      resizeObserver.disconnect();
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  // به‌روزرسانی مختصات نشانگر
  useEffect(() => {
    if (!mapInstanceRef.current || !markerRef.current) return;
    markerRef.current.setLatLng([selectedCoords.lat, selectedCoords.lng]);
    mapInstanceRef.current.panTo([selectedCoords.lat, selectedCoords.lng], { animate: true, duration: 0.8 });
  }, [selectedCoords]);

  // تغییر لایه‌های نقشه بدون خطای ۴۰۳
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

        <button
          type="button"
          onClick={onLocateMe}
          disabled={isLocating}
          className={`z-[450] flex h-11 w-11 items-center justify-center rounded-full border border-cyan-brand/55 bg-marine-950/90 text-cyan-neon shadow-lg shadow-cyan-brand/10 backdrop-blur-md ring-1 ring-cyan-brand/15 transition-all duration-300 ease-out active:scale-95 disabled:opacity-60 ${isLayerMenuOpen ? 'translate-y-[3.75rem]' : 'translate-y-0'}`}
          aria-label="موقعیت من"
        >
          <Navigation className={`w-5 h-5 ${isLocating ? 'animate-spin text-amber-gold' : ''}`} />
        </button>
      </div>

    </div>
  );
};