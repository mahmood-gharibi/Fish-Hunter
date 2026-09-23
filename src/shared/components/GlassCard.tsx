import React, { ReactNode } from 'react';

interface GlassCardProps {
  children: ReactNode;
  className?: string;
  onClick?: () => void;
}

export const GlassCard: React.FC<GlassCardProps> = ({ children, className = '', onClick }) => {
  return (
    <div
      onClick={onClick}
      className={`rounded-2xl border border-white/10 bg-marine-850/80 shadow-xl shadow-marine-950/40 backdrop-blur-md ${onClick ? 'cursor-pointer transition-colors hover:border-cyan-brand/40 focus-within:border-cyan-brand/40' : ''} ${className}`}
    >
      {children}
    </div>
  );
};