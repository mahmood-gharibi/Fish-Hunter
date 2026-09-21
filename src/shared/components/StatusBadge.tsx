import React from 'react';

interface StatusBadgeProps {
  status: 'optimal' | 'moderate' | 'poor' | 'critical';
  text: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, text }) => {
  const styles = {
    optimal: 'bg-cyan-neon/15 text-cyan-neon border-cyan-neon/30',
    moderate: 'bg-cyan-brand/15 text-cyan-brand border-cyan-brand/30',
    poor: 'bg-amber-gold/15 text-amber-gold border-amber-gold/30',
    critical: 'bg-red-500/15 text-red-400 border-red-500/30',
  };

  return (
    <span className={`px-2 py-0.5 text-xs font-semibold rounded-md border ${styles[status]}`}>
      {text}
    </span>
  );
};