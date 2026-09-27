import React, { useEffect, useRef, useState } from 'react';
import { Check, Layers3, Map, MapPinned, Mountain, Satellite } from 'lucide-react';

export type TileProvider = 'base' | 'topo' | 'satellite' | 'voyager';

interface TileLayerSwitchProps {
  currentTile: TileProvider;
  onChange: (tile: TileProvider) => void;
  isOpen?: boolean;
  onOpenChange?: (nextOpen: boolean) => void;
}

export const TileLayerSwitch: React.FC<TileLayerSwitchProps> = ({
  currentTile,
  onChange,
  isOpen,
  onOpenChange,
}) => {
  const [internalOpen, setInternalOpen] = useState(false);
  const menuOpen = isOpen ?? internalOpen;
  const switchRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);

  const setMenuOpen = (nextOpen: boolean) => {
    if (onOpenChange) {
      onOpenChange(nextOpen);
      return;
    }
    setInternalOpen(nextOpen);
  };

  const options: { id: TileProvider; label: string; icon: React.ReactNode }[] = [
    { id: 'base', label: 'نقشه پایه', icon: <Map className="w-3.5 h-3.5" /> },
    { id: 'topo', label: 'توپوگرافی', icon: <Mountain className="w-3.5 h-3.5" /> },
    { id: 'satellite', label: 'ماهواره‌ای', icon: <Satellite className="w-3.5 h-3.5" /> },
    { id: 'voyager', label: 'Voyager', icon: <MapPinned className="w-3.5 h-3.5" /> },
  ];

  useEffect(() => {
    if (!menuOpen) return;

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setMenuOpen(false);
      toggleRef.current?.focus();
    };
    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (event.target instanceof Node && !switchRef.current?.contains(event.target)) {
        setMenuOpen(false);
      }
    };

    window.addEventListener('keydown', closeOnEscape);
    document.addEventListener('pointerdown', closeOnOutsidePointer);
    return () => {
      window.removeEventListener('keydown', closeOnEscape);
      document.removeEventListener('pointerdown', closeOnOutsidePointer);
    };
  }, [menuOpen]);

  return (
    <div ref={switchRef} className="map-layer-switch">
      <button
        ref={toggleRef}
        type="button"
        onClick={() => setMenuOpen(!menuOpen)}
        className="map-layer-toggle map-control-button"
        aria-label="انتخاب لایه نقشه"
        title="انتخاب لایه نقشه"
        aria-expanded={menuOpen}
        aria-controls="map-layer-options"
      >
        <Layers3 aria-hidden="true" />
      </button>

      <div id="map-layer-options" className="map-layer-menu" role="group" aria-label="نوع نقشه" hidden={!menuOpen}>
        {options.map(opt => (
          <button
            key={opt.id}
            type="button"
            onClick={() => {
              onChange(opt.id);
              setMenuOpen(false);
              toggleRef.current?.focus();
            }}
            className={`map-layer-option${currentTile === opt.id ? ' is-selected' : ''}`}
            aria-pressed={currentTile === opt.id}
          >
            <span className="map-layer-option__icon" aria-hidden="true">{opt.icon}</span>
            <span className="map-layer-option__label">{opt.label}</span>
            {currentTile === opt.id && <Check className="map-layer-option__check" aria-hidden="true" />}
          </button>
        ))}
      </div>
    </div>
  );
};