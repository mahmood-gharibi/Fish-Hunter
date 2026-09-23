import React, { ButtonHTMLAttributes } from 'react';

interface TouchButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'accent' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}

export const TouchButton: React.FC<TouchButtonProps> = ({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  ...props
}) => {
  const baseClasses = 'inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl font-medium transition-[transform,background-color,border-color,box-shadow] duration-200 active:scale-[.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-neon focus-visible:ring-offset-2 focus-visible:ring-offset-marine-950 disabled:pointer-events-none disabled:opacity-50';
  
  const sizeClasses = {
    sm: 'px-3 py-1.5 text-xs',
    md: 'px-4 py-2.5 text-sm',
    lg: 'px-6 py-3.5 text-base',
  };

  const variantClasses = {
    primary: 'bg-cyan-brand hover:bg-cyan-brand/90 text-marine-950 font-bold shadow-lg shadow-cyan-brand/20',
    secondary: 'bg-marine-800 hover:bg-marine-700 text-slate-100 border border-marine-700/80',
    accent: 'bg-gradient-to-r from-cyan-brand to-cyan-neon text-marine-950 font-black shadow-lg shadow-cyan-neon/25',
    danger: 'bg-red-500/20 hover:bg-red-500/30 text-red-400 border border-red-500/40',
  };

  return (
    <button
      className={`${baseClasses} ${sizeClasses[size]} ${variantClasses[variant]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
};