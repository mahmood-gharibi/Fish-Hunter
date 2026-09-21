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
      className={`bg-marine-850/80 backdrop-blur-md border border-marine-700/60 rounded-2xl shadow-xl shadow-marine-950/40 ${className}`}
    >
      {children}
    </div>
  );
};