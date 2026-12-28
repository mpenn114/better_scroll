export function localDate(d = new Date()): string {
  const p = (v: number) => String(v).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export function prevDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return localDate(new Date(y, m - 1, d - 1, 12));
}
/** Days that may be shown: never later than today, newest first. */
export const available = <T extends { date: string }>(days: T[], today: string): T[] =>
  days.filter((d) => d.date <= today).sort((a, b) => b.date.localeCompare(a.date));

/** Consecutive solved days ending today, or yesterday if today is still open. */
export function streak(solved: Set<string>, today: string): number {
  let d = solved.has(today) ? today : prevDate(today), n = 0;
  while (solved.has(d)) { n++; d = prevDate(d); }
  return n;
}
export function formatTime(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
export function shareText(name: string, date: string, ms: number, hints: number, revealed: boolean, extra?: string): string {
  const result = extra ?? (revealed ? 'Revealed the solution' : `Solved in ${formatTime(ms)}${hints ? `, ${hints} hint${hints > 1 ? 's' : ''}` : ', no hints'}`);
  return `Better Scroll · ${name} · ${date}\n${result}`;
}
export const longDate = (d: string) => new Date(`${d}T12:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
