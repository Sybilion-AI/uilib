import cn from 'classnames';
import { ReactNode, forwardRef, useMemo } from 'react';

import ChartS from '#uilib/components/ui/Chart/Chart.styl';
import type { ChartConfig } from '#uilib/components/ui/Chart/Chart.types';
import {
  fillMissingPeriods,
  spanningKeys,
} from '#uilib/components/ui/Chart/chartCadence';
import { getChartSeriesColor } from '#uilib/components/ui/Chart/chartSeriesPalette';
// Straight from the components, not the Chart index, which also loads the
// canvas chart (lightweight-charts) and its styles.
import { ChartContainer } from '#uilib/components/ui/Chart/components/ChartContainer';
import { ChartPlacedTooltip as ChartTooltip } from '#uilib/components/ui/Chart/components/ChartPlacedTooltip';
import { useLegendState } from '#uilib/components/ui/Chart/hooks/useLegendState';
import { lineCurve } from '#uilib/components/ui/Chart/lineCurve';
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Label,
  Line,
  ReferenceArea,
  XAxis,
  YAxis,
} from 'recharts';

import {
  COST_KNOWN_KEY,
  MARGIN_KEY,
  bridgeKey,
  chartBottom,
  chartTop,
  compareRowZones,
  compareZones,
  yearTicks as findYearTicks,
  stackRows,
  stackWeights,
  valueAxis,
  yearLabel,
} from './StackedAreaChart.helpers';
import S from './StackedAreaChart.styl';
import { StackedTooltip, type TooltipRow } from './StackedAreaChart.tooltip';
import type {
  StackedAreaChartLayer,
  StackedAreaChartOverlay,
  StackedAreaChartProps,
} from './StackedAreaChart.types';

const STACK_ID = 'stack';
const DEFAULT_BARS_BELOW = 3;
const DEFAULT_MARGIN_COLOR = 'var(--sb-slate-300)';
const DEFAULT_OVERLAY_COLOR = 'var(--foreground)';
const ZONE_FILL = {
  above: 'var(--sb-green-100)',
  below: 'var(--sb-red-100)',
} as const;
const DEFAULT_ZONE_LABELS = { above: 'above', below: 'below' };
const NO_OVERLAYS: StackedAreaChartOverlay[] = [];
/** Joins keys into one memo dependency; a key cannot hold this character. */
const KEY_SEP = '\u0000';
/** Each key is prefixed with the separator, so an empty key survives the trip. */
const joinKeys = (keys: readonly string[]) =>
  keys.map(key => KEY_SEP + key).join('');
const splitKeys = (joined: string) => joined.split(KEY_SEP).slice(1);
/**
 * Recharts 3 draws by layer: grid -100, area 100, bar 300, line 400. Zones go
 * over the grid and under the stack.
 */
const ZONE_Z_INDEX = 50;

const AXIS_LINE = { stroke: 'var(--border)', strokeWidth: 1 };
/** Room for an x-axis title under the ticks (recharts' default is 30). */
const X_AXIS_HEIGHT_WITH_LABEL = 44;

const layerColor = (layer: StackedAreaChartLayer, index: number) =>
  layer.color ?? getChartSeriesColor(index);
const overlayColor = (overlay: StackedAreaChartOverlay) =>
  overlay.color ?? DEFAULT_OVERLAY_COLOR;
const LONE_DOT_RADIUS = 3;
const isNumber = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v);

function LegendEntry({
  swatch,
  label,
  extra,
  dimmed,
  onClick,
}: {
  swatch: ReactNode;
  label: ReactNode;
  extra?: ReactNode;
  dimmed?: boolean;
  onClick?: () => void;
}) {
  const content = (
    <>
      {swatch}
      {label}
      {extra != null && <span className={S.legendExtra}>{extra}</span>}
    </>
  );
  return onClick ? (
    <button
      type="button"
      className={cn(ChartS.legendItem, S.legendButton, dimmed && S.dimmed)}
      aria-pressed={!dimmed}
      onClick={onClick}
    >
      {content}
    </button>
  ) : (
    <span className={ChartS.legendItem}>{content}</span>
  );
}

const StackedAreaChart = forwardRef<HTMLDivElement, StackedAreaChartProps>(
  (
    {
      className,
      data: dataProp,
      xKey,
      layers,
      overlays = NO_OVERLAYS,
      margin,
      showWeights = true,
      yearTicks = false,
      barsBelow = DEFAULT_BARS_BELOW,
      zoneLabels = DEFAULT_ZONE_LABELS,
      hiddenKeys,
      onToggleKey,
      showLegend = true,
      showTooltip = true,
      showGrid = true,
      valueFormatter,
      tooltipValueFormatter = valueFormatter,
      xTickFormatter,
      tooltipLabelFormatter,
      xAxisLabel,
      yAxisLabel,
      height,
      smooth = false,
      ...props
    },
    ref,
  ) => {
    // A period missing between two dated rows gets an empty row: the stack
    // and every line break there. An overlay that comes less often than the
    // rows and misses none of its own periods is drawn across them.
    const overlayKeysJoined = joinKeys(overlays.map(o => o.key));
    const { rows: data, cadence } = useMemo(
      () => fillMissingPeriods(dataProp, xKey),
      [dataProp, xKey],
    );
    const spanning = useMemo(
      () => spanningKeys(data, splitKeys(overlayKeysJoined), xKey, cadence),
      [data, overlayKeysJoined, xKey, cadence],
    );
    const curve = lineCurve(smooth);
    const legend = useLegendState();
    const hidden: ReadonlySet<string> = hiddenKeys ?? legend.hiddenSeries;
    // With hiddenKeys and no onToggleKey nothing can change visibility, so
    // the legend entries are not buttons.
    const toggle =
      hiddenKeys && !onToggleKey
        ? undefined
        : (key: string) => {
            onToggleKey?.(key);
            if (!hiddenKeys) legend.toggleSeries(key);
          };

    // Keyed on the joined keys, so layers passed inline do not redo the maths.
    const layerKeysJoined = joinKeys(layers.map(l => l.key));
    const visibleKeysJoined = joinKeys(
      layers.filter(l => !hidden.has(l.key)).map(l => l.key),
    );
    const layerKeys = useMemo(
      () => splitKeys(layerKeysJoined),
      [layerKeysJoined],
    );
    // Recharts leaves hidden layers out of the stack, so the margin and the
    // zones follow the stack that is drawn.
    const visibleKeys = useMemo(
      () => splitKeys(visibleKeysJoined),
      [visibleKeysJoined],
    );
    const marginPct = margin?.pct ?? null;
    const marginOn = marginPct != null && marginPct > 0;
    const marginLabel = margin?.label ?? `margin ${marginPct ?? 0}%`;
    const marginColor = margin?.color ?? DEFAULT_MARGIN_COLOR;

    const rows = useMemo(
      () => stackRows(data, layerKeys, marginPct, visibleKeys),
      [data, layerKeys, marginPct, visibleKeys],
    );
    // Shares of the layers that are drawn, from the data: typing a margin
    // does not change them.
    const weights = useMemo(
      () => (showWeights ? stackWeights(data, visibleKeys) : undefined),
      [showWeights, data, visibleKeys],
    );
    // Counted on the rows given: the empty rows added for missing periods
    // do not turn bars into areas.
    const asBars = dataProp.length < barsBelow;
    // The source rows by x, so the tooltip can list the layer values of a
    // row whose stack is not drawn (stackRows leaves them out there).
    const sourceByX = useMemo(
      () => new Map(data.map(row => [String(row[xKey]), row])),
      [data, xKey],
    );
    const compareKey = overlays.find(o => o.compare)?.key;
    const zonesOn = compareKey != null && !hidden.has(compareKey);
    const zones = useMemo(() => {
      if (!zonesOn || compareKey == null) return [];
      const find = asBars ? compareRowZones : compareZones;
      // A compare line drawn across rows is compared as drawn.
      const drawn = spanning.has(compareKey)
        ? bridgeKey(rows, compareKey)
        : rows;
      return find(drawn, xKey, visibleKeys, compareKey);
    }, [zonesOn, compareKey, asBars, rows, xKey, visibleKeys, spanning]);
    const zoneKinds = (['above', 'below'] as const).filter(kind =>
      zones.some(zone => zone.kind === kind),
    );
    const visibleLinesJoined = joinKeys(
      overlays.filter(o => !hidden.has(o.key)).map(o => o.key),
    );
    const yAxis = useMemo(() => {
      const lines = splitKeys(visibleLinesJoined);
      return valueAxis(
        chartTop(rows, visibleKeys, lines),
        undefined,
        undefined,
        chartBottom(rows, visibleKeys, lines),
      );
    }, [rows, visibleKeys, visibleLinesJoined]);
    const ticks = useMemo(
      () => (yearTicks ? findYearTicks(data, xKey) : undefined),
      [yearTicks, data, xKey],
    );

    const config = useMemo(() => {
      const out: ChartConfig = {};
      layers.forEach((layer, index) => {
        out[layer.key] = {
          label: layer.label ?? layer.key,
          color: layerColor(layer, index),
        };
      });
      out[MARGIN_KEY] = { label: marginLabel, color: marginColor };
      overlays.forEach(overlay => {
        out[overlay.key] = {
          label: overlay.label ?? overlay.key,
          color: overlayColor(overlay),
        };
      });
      return out;
    }, [layers, overlays, marginLabel, marginColor]);

    // A row with a stack but none on either side draws no area (an area
    // needs two rows): each layer gets a dot at its top there instead, as a
    // line's lone point does.
    const hasStack = (i: number) => rows[i]?.[COST_KNOWN_KEY] === 1;
    const loneStackDot =
      (key: string, color: string) =>
      (props: { cx?: number; cy?: number; index?: number }) =>
        typeof props.index === 'number' &&
        hasStack(props.index) &&
        !hasStack(props.index - 1) &&
        !hasStack(props.index + 1) &&
        props.cx != null &&
        props.cy != null ? (
          <circle
            key={`lone-${key}-${props.index}`}
            className={S.loneDot}
            cx={props.cx}
            cy={props.cy}
            r={LONE_DOT_RADIUS}
            fill={color}
          />
        ) : (
          <g key={`lone-${key}-${props.index}`} />
        );

    const stackProps = {
      stackId: STACK_ID,
      stroke: 'var(--background)',
      strokeWidth: 1,
      isAnimationActive: false,
    };

    return (
      <div ref={ref} className={cn(S.root, className)} {...props}>
        <ChartContainer
          config={config}
          style={height ? { height: `${height}px` } : undefined}
        >
          <ComposedChart data={rows} accessibilityLayer>
            {showGrid && (
              <CartesianGrid
                stroke="var(--border)"
                strokeWidth={0.6}
                vertical={false}
              />
            )}
            <XAxis
              dataKey={xKey}
              // A point scale runs the areas edge to edge and starts and ends
              // each zone on its rows; bars keep a band each.
              scale={asBars ? 'auto' : 'point'}
              ticks={ticks}
              tickFormatter={ticks ? yearLabel : xTickFormatter}
              minTickGap={ticks ? 8 : 24}
              tickLine={false}
              axisLine={AXIS_LINE}
              height={xAxisLabel ? X_AXIS_HEIGHT_WITH_LABEL : undefined}
            >
              {xAxisLabel && (
                <Label value={xAxisLabel} position="insideBottom" offset={0} />
              )}
            </XAxis>
            <YAxis
              // Our own steps: automatic rounding can double the axis when the
              // margin nudges the top past a round number.
              domain={[yAxis.min ?? 0, yAxis.max]}
              ticks={yAxis.ticks}
              allowDataOverflow
              tickFormatter={valueFormatter}
              // Room for the rotated title beside the ticks.
              width={yAxisLabel ? 72 : 56}
              tickLine={false}
              axisLine={AXIS_LINE}
            >
              {yAxisLabel && (
                <Label value={yAxisLabel} angle={-90} position="insideLeft" />
              )}
            </YAxis>
            {showTooltip && (
              <ChartTooltip
                content={tooltip => (
                  <StackedTooltip
                    active={tooltip.active}
                    payload={tooltip.payload as ReadonlyArray<TooltipRow>}
                    label={tooltip.label}
                    source={sourceByX.get(String(tooltip.label))}
                    layerKeys={visibleKeys}
                    config={config}
                    valueFormatter={tooltipValueFormatter}
                    labelFormatter={tooltipLabelFormatter}
                  />
                )}
              />
            )}
            {zones.map(zone => (
              <ReferenceArea
                key={`${zone.kind}-${String(zone.x1)}`}
                x1={zone.x1}
                x2={zone.x2}
                fill={ZONE_FILL[zone.kind]}
                fillOpacity={1}
                stroke="none"
                ifOverflow="hidden"
                zIndex={ZONE_Z_INDEX}
              />
            ))}
            {layers.map((layer, index) =>
              asBars ? (
                <Bar
                  key={layer.key}
                  dataKey={layer.key}
                  name={layer.key}
                  fill={layerColor(layer, index)}
                  maxBarSize={96}
                  hide={hidden.has(layer.key)}
                  {...stackProps}
                />
              ) : (
                <Area
                  key={layer.key}
                  type={curve}
                  dataKey={layer.key}
                  name={layer.key}
                  fill={layerColor(layer, index)}
                  fillOpacity={1}
                  hide={hidden.has(layer.key)}
                  dot={loneStackDot(layer.key, layerColor(layer, index))}
                  {...stackProps}
                />
              ),
            )}
            {margin &&
              (asBars ? (
                <Bar
                  key={MARGIN_KEY}
                  dataKey={MARGIN_KEY}
                  name={MARGIN_KEY}
                  fill={marginColor}
                  maxBarSize={96}
                  hide={!marginOn}
                  {...stackProps}
                />
              ) : (
                <Area
                  key={MARGIN_KEY}
                  type={curve}
                  dataKey={MARGIN_KEY}
                  name={MARGIN_KEY}
                  fill={marginColor}
                  fillOpacity={1}
                  hide={!marginOn}
                  dot={loneStackDot(MARGIN_KEY, marginColor)}
                  {...stackProps}
                />
              ))}
            {overlays.map(overlay => {
              const color = overlayColor(overlay);
              const spans = spanning.has(overlay.key);
              const lone = !asBars && !spans && (overlay.dotLonePoints ?? true);
              // A value with no value in the rows on either side draws no
              // line at all: it gets a dot.
              const hasValue = (i: number) => isNumber(rows[i]?.[overlay.key]);
              return (
                <Line
                  key={overlay.key}
                  type={curve}
                  dataKey={overlay.key}
                  name={overlay.key}
                  stroke={color}
                  strokeWidth={1.75}
                  dot={
                    asBars
                      ? { r: 4, fill: color, stroke: color }
                      : lone
                        ? (props: {
                            cx?: number;
                            cy?: number;
                            index?: number;
                            value?: unknown;
                          }) =>
                            isNumber(props.value) &&
                            typeof props.index === 'number' &&
                            !hasValue(props.index - 1) &&
                            !hasValue(props.index + 1) &&
                            props.cx != null &&
                            props.cy != null ? (
                              <circle
                                key={`lone-${overlay.key}-${props.index}`}
                                className={S.loneDot}
                                cx={props.cx}
                                cy={props.cy}
                                r={LONE_DOT_RADIUS}
                                fill={color}
                              />
                            ) : (
                              <g key={`lone-${overlay.key}-${props.index}`} />
                            )
                        : false
                  }
                  activeDot={false}
                  // A row with no value is a gap, unless the line comes less
                  // often than the rows and misses none of its own periods.
                  connectNulls={spans}
                  isAnimationActive={false}
                  hide={hidden.has(overlay.key)}
                />
              );
            })}
          </ComposedChart>
        </ChartContainer>

        {showLegend && (
          <div className={cn(ChartS.legendContainer, S.legend)}>
            {layers.map((layer, index) => (
              <LegendEntry
                key={layer.key}
                swatch={
                  <span
                    className={ChartS.legendIndicator}
                    style={{ backgroundColor: layerColor(layer, index) }}
                  />
                }
                label={layer.label ?? layer.key}
                extra={
                  weights?.[layer.key] != null && !hidden.has(layer.key)
                    ? `${weights[layer.key]}%`
                    : undefined
                }
                dimmed={hidden.has(layer.key)}
                onClick={toggle && (() => toggle(layer.key))}
              />
            ))}
            {marginOn && (
              <LegendEntry
                swatch={
                  <span
                    className={ChartS.legendIndicator}
                    style={{ backgroundColor: marginColor }}
                  />
                }
                label={marginLabel}
              />
            )}
            {overlays.map(overlay => (
              <LegendEntry
                key={overlay.key}
                swatch={
                  <span
                    className={S.legendLine}
                    style={{ backgroundColor: overlayColor(overlay) }}
                  />
                }
                label={overlay.label ?? overlay.key}
                dimmed={hidden.has(overlay.key)}
                onClick={toggle && (() => toggle(overlay.key))}
              />
            ))}
            {zoneKinds.map(kind => (
              <LegendEntry
                key={kind}
                swatch={
                  <span
                    className={cn(ChartS.legendIndicator, S.legendZone)}
                    style={{ backgroundColor: ZONE_FILL[kind] }}
                  />
                }
                label={zoneLabels[kind]}
              />
            ))}
          </div>
        )}
      </div>
    );
  },
);

StackedAreaChart.displayName = 'StackedAreaChart';

export { StackedAreaChart };
