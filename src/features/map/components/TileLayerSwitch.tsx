import React, { useState } from 'react';
import { Layers3, Map, Satellite } from 'lucide-react';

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

  const setMenuOpen = (nextOpen: boolean) => {
    if (onOpenChange) {
      onOpenChange(nextOpen);
      return;
    }
    setInternalOpen(nextOpen);
  };

  const options: { id: TileProvider; label: string; icon: React.ReactNode }[] = [
    { id: 'base', label: 'نقشه پایه', icon: <Map className="w-3.5 h-3.5" /> },
    { id: 'topo', label: 'توپوگرافی', icon: <Map className="w-3.5 h-3.5" /> },
    { id: 'satellite', label: 'ماهواره‌ای', icon: <Satellite className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="map-layer-switch relative z-[500] flex flex-col items-start gap-2">
      <button
        type="button"
        onClick={() => setMenuOpen(!menuOpen)}
        className="map-layer-toggle relative z-[510] flex h-11 w-11 items-center justify-center rounded-2xl border border-cyan-brand/50 bg-marine-950/90 text-cyan-neon shadow-lg shadow-cyan-brand/10 backdrop-blur-md transition-transform duration-300 ease-out active:scale-95"
        aria-label="انتخاب لایه نقشه"
        aria-expanded={menuOpen}
      >
        <Layers3 className="h-5 w-5" />
      </button>

      {menuOpen && <div className="map-layer-menu relative z-[520] flex flex-col gap-1.5 transition-all duration-300 ease-out" role="menu">
        {options.map(opt => (
          <button
            key={opt.id}
            type="button"
            onClick={() => { onChange(opt.id); setMenuOpen(false); }}
            className={`map-layer-option flex h-11 w-11 items-center justify-center rounded-xl border backdrop-blur-md transition-all ${
              currentTile === opt.id
                ? 'border-cyan-brand bg-cyan-brand text-marine-950 shadow-md shadow-cyan-brand/20'
                : 'border-marine-700/80 bg-marine-900/95 text-slate-300 hover:text-white'
            }`}
            aria-label={opt.label}
            role="menuitem"
          >
            {opt.icon}
          </button>
        ))}
      </div>}
    </div>
  );
};