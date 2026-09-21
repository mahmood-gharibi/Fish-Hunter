export function formatCompassDirection(degrees: number): string {
  const directions = ['شمال', 'شمال‌شرق', 'شرق', 'جنوب‌شرق', 'جنوب', 'جنوب‌غرب', 'غرب', 'شمال‌غرب'];
  const index = Math.round(degrees / 45) % 8;
  return directions[index];
}

export function formatPressureDelta(delta: number): string {
  if (delta > 0) return `+${delta.toFixed(1)} hPa`;
  return `${delta.toFixed(1)} hPa`;
}

export function getScoreColor(score: number): string {
  if (score >= 80) return '#00fff5';
  if (score >= 60) return '#00adb5';
  if (score >= 40) return '#f5a623';
  return '#ef4444';
}