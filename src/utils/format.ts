export function formatDuration(seconds: number): string {
  if (!seconds || seconds <= 0) return '0 мин';
  const totalMin = Math.round(seconds / 60);
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  if (hours > 0) {
    return mins > 0 ? `${hours} ч ${mins} мин` : `${hours} ч`;
  }
  return `${Math.max(1, mins)} мин`;
}

export function formatRemaining(totalSec: number, playedSec: number): string {
  const rem = Math.max(0, totalSec - playedSec);
  return `Осталось ${formatDuration(rem)}`;
}

export function formatTimecode(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (h > 0) {
    return `${h}:${pad(m)}:${pad(s)}`;
  }
  return `${pad(m)}:${pad(s)}`;
}

export function getProgressPercent(playedSec: number, totalSec: number): number {
  if (!totalSec || totalSec <= 0 || !playedSec || playedSec <= 0) return 0;
  return Math.min(100, Math.max(2, Math.round((playedSec / totalSec) * 100)));
}
