import {
  DefaultZIndexes,
  ZIndexLayer,
  usePlotArea,
  useXAxisScale,
  useYAxisScale,
} from 'recharts';

/** One end label: a dot on the line's last point and its name and value. */
export type BacktestEndLabel = {
  key: string;
  /** The row the dot sits on (`YYYY-MM-01`). */
  date: string;
  value: number;
  text: string;
  color: string;
};

/** Over the lines (400) and their end dots (600). */
const END_LABELS_Z_INDEX = DefaultZIndexes.scatter + 1;

/** The least room between two labels, in px (one line of 12px text). */
const LABEL_GAP = 14;
const DOT_R = 3.5;
/** From the dot to the text. */
const TEXT_DX = 10;

/**
 * Spread the labels' y (sorted top to bottom) so none is closer than `gap`,
 * moving each as little as it can, and keep them inside [top, bottom].
 */
export function spreadLabels(
  ys: readonly number[],
  gap: number,
  top: number,
  bottom: number,
): number[] {
  const order = ys.map((y, i) => [y, i] as const).sort((a, b) => a[0] - b[0]);
  const placed = order.map(([y]) => y);
  if (placed.length) placed[0] = Math.max(placed[0], top);
  for (let i = 1; i < placed.length; i++) {
    placed[i] = Math.max(placed[i], placed[i - 1] + gap);
  }
  // Pushed past the bottom: move the stack up, then keep the top inside.
  const over = placed.length ? placed[placed.length - 1] - bottom : 0;
  if (over > 0) {
    for (let i = placed.length - 1; i >= 0; i--) {
      const limit = i === placed.length - 1 ? bottom : placed[i + 1] - gap;
      placed[i] = Math.min(placed[i], limit);
    }
  }
  // Too many to fit: keep the top one inside, the rest below it.
  if (placed.length && placed[0] < top) {
    const shift = top - placed[0];
    for (let i = 0; i < placed.length; i++) placed[i] += shift;
  }
  const out = new Array<number>(ys.length);
  order.forEach(([, i], k) => {
    out[i] = placed[k];
  });
  return out;
}

/**
 * The labels at the right end of the latest forecast: a dot on each line's
 * last point and, to its right, the name and value, nudged apart so they do
 * not overlap. Drawn inside the chart (it reads the chart's scales).
 */
export function BacktestEndLabels({
  labels,
}: {
  labels: readonly BacktestEndLabel[];
}) {
  const xScale = useXAxisScale();
  const yScale = useYAxisScale();
  const plot = usePlotArea();
  if (!xScale || !yScale || !plot || labels.length === 0) return null;
  const points = labels
    .map(l => ({
      ...l,
      x: xScale(l.date, { position: 'middle' }),
      y: yScale(l.value),
    }))
    .filter(
      (p): p is typeof p & { x: number; y: number } =>
        Number.isFinite(p.x) && Number.isFinite(p.y),
    );
  const textY = spreadLabels(
    points.map(p => p.y),
    LABEL_GAP,
    plot.y + LABEL_GAP / 2,
    plot.y + plot.height - LABEL_GAP / 2,
  );
  return (
    <ZIndexLayer zIndex={END_LABELS_Z_INDEX}>
      <g className="backtest-end-labels">
        {points.map((p, i) => (
          <g key={p.key} data-end-label={p.key}>
            <circle cx={p.x} cy={p.y} r={DOT_R} fill={p.color} />
            <text
              x={p.x + TEXT_DX}
              y={textY[i]}
              dominantBaseline="central"
              fill={p.color}
              fontSize={12}
              fontWeight={500}
            >
              {p.text}
            </text>
          </g>
        ))}
      </g>
    </ZIndexLayer>
  );
}
