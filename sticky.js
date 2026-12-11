// Stickiness: how likely a song is to hook people and get replayed, 0-100. Our own open formula.
// meta(): public numbers only (YouTube forbids downloading audio, so no audio model there).
// app(): what Niche listeners actually do. blend(): trust the app more as plays pile up.
const clamp = x => Math.max(0, Math.min(1, x));
const smooth = (hits, n, prior, weight) => (hits + prior * weight) / (n + weight); // Bayesian average: few views can't fake a high rate

export function meta({ views = 0, likes = 0, comments = 0, subs = 0, days = 1 }) {
  views = Math.max(0, +views || 0); likes = Math.max(0, +likes || 0); comments = Math.max(0, +comments || 0); subs = Math.max(0, +subs || 0);
  const like = clamp(smooth(likes, views, 0.03, 300) / 0.08); // 8%+ likes per view is top tier
  const talk = clamp(smooth(comments, views, 0.003, 300) / 0.012); // comments = people care
  const reach = clamp(Math.log10(1 + views / (subs + 100)) / 1.5); // travels past the channel's own fans = shared and replayed
  const pace = clamp(Math.log10(1 + views / Math.max(1, +days || 1)) / 3); // views per day, 1000/day tops out
  return Math.round(1000 * (0.4 * like + 0.15 * talk + 0.3 * reach + 0.15 * pace)) / 10;
}

export function app({ starts = 0, full = 0, skips = 0, reps = 0, saves = 0 }) {
  if (!(starts > 0)) return null;
  const finish = smooth(full, starts, 0.5, 4), early = smooth(skips, starts, 0.3, 4);
  const again = clamp(smooth(reps, starts, 0.05, 4) * 4), keep = clamp(smooth(saves, starts, 0.05, 4) * 5);
  return Math.round(1000 * clamp(0.4 * finish + 0.3 * again + 0.2 * keep + 0.1 * (1 - early))) / 10;
}

// k = how many app plays count as much as the outside score
export function blend(base, ev, k = 20) {
  const a = ev ? app(ev) : null;
  return a == null ? base : Math.round(10 * (base * k + a * ev.starts) / (k + ev.starts)) / 10;
}
