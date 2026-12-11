export function scatterAxis(values: number[], percentage: boolean) {
  const low = Math.min(...values);
  const high = Math.max(...values);
  const margin = (high - low || Math.max(1, Math.abs(high))) * .08;
  const start = low - margin;
  const end = high + margin;
  const interval = Math.max(.01, (end - start) / 4);
  const magnitude = 10 ** Math.floor(Math.log10(interval));
  const step = ([1, 2, 2.5, 5].find((factor) => factor * magnitude >= interval) ?? 10) * magnitude;
  const first = low >= 0 ? Math.max(0, Math.floor(start / step)) : Math.floor(start / step);
  const last = percentage && high <= 100
    ? Math.min(Math.round(100 / step), Math.ceil(end / step))
    : Math.ceil(end / step);
  const ticks = Array.from({ length: last - first + 1 }, (_, index) => (first + index) * step);
  return {
    ticks,
    position: (value: number) => 100 * (value - first * step) / ((last - first) * step),
  };
}
