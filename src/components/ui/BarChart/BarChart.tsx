import cn from 'classnames';
import {
  forwardRef,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import type { ChartConfig } from '#uilib/components/ui/Chart/Chart.types';
import { getChartSeriesColor } from '#uilib/components/ui/Chart/chartSeriesPalette';
// Straight from the components, not the Chart index, which also loads the
// canvas chart (lightweight-charts) and its styles.
import { ChartContainer } from '#uilib/components/ui/Chart/components/ChartContainer';
import { ChartPlacedTooltip as ChartTooltip } from '#uilib/components/ui/Chart/components/ChartPlacedTooltip';
import { ChartTooltipContent } from '#uilib/components/ui/Chart/components/ChartTooltipContent';
import { SeriesLegend } from '#uilib/components/ui/Chart/components/SeriesLegend';
import { useLegendState } from '#uilib/components/ui/Chart/hooks/useLegendState';
import {
  Bar,
  CartesianGrid,
  Cell,
  Label,
  BarChart as RechartsBarChart,
  ReferenceLine,
  XAxis,
  YAxis,
} from 'recharts';

import S from './BarChart.styl';
import { BarChartProps, BarChartSeries } from './BarChart.types';
import {
  CATEGORY_TICK_LINE_HEIGHT,
  CategoryTick,
  widestLabelWord,
} from './CategoryTick';
import {
  MAX_SIDEWAYS_BARS,
  SideCategoryTick,
  sideAxisWidth,
  sideLabelLayout,
  sideRowHeight,
} from './SideCategoryTick';
import { useFontsVersion } from './wrapLabel';

const STACK_ID = 'stack';
/** Over the bars (recharts 3 draws bars at 300, lines at 400). */
const MARKER_Z_INDEX = 500;
/** Room over upright bars for a marker label at the top of the axis. */
const MARKER_LABEL_TOP_MARGIN = 20;
/** Room for an axis title beside the ticks (recharts' default is 30). */
const CATEGORY_AXIS_HEIGHT_WITH_LABEL = 44;
/** recharts' default height of an x axis. */
const CATEGORY_AXIS_HEIGHT = 30;
/** recharts' default margin around the plot, in px. */
const CHART_MARGIN = 5;

const isNegative = (v: unknown) => typeof v === 'number' && v < 0;

const seriesColor = (item: BarChartSeries, index: number) =>
  item.color ?? getChartSeriesColor(index);

function buildChartConfig(series: BarChartSeries[]): ChartConfig {
  const config: ChartConfig = {};

  series.forEach((item, index) => {
    config[item.key] = {
      label: item.label ?? item.key,
      color: seriesColor(item, index),
    };
  });

  return config;
}

const BarChart = forwardRef<HTMLDivElement, BarChartProps>(
  (
    {
      className,
      data,
      categoryKey,
      series,
      orientation = 'vertical',
      mode = 'grouped',
      showLegend = true,
      showTooltip = true,
      showGrid = true,
      valueFormatter,
      tooltipValueFormatter,
      categoryTickFormatter,
      tooltipLabelFormatter,
      categoryAxisLabel,
      valueAxisLabel,
      hiddenKeys,
      onToggleKey,
      markers,
      zeroLine = false,
      height,
      disableAnimation,
      ...props
    },
    ref,
  ) => {
    const config = useMemo(() => buildChartConfig(series), [series]);
    const legend = useLegendState();
    const hidden: ReadonlySet<string> = hiddenKeys ?? legend.hiddenSeries;
    // The legend entries are buttons only for a host that asked for toggling
    // (onToggleKey); without hiddenKeys the chart keeps the hidden set itself.
    const toggle = onToggleKey
      ? (key: string) => {
          onToggleKey(key);
          if (!hiddenKeys) legend.toggleSeries(key);
        }
      : undefined;

    // Labels are measured in the chart's own font, read once it is on the
    // page (only in the browser, so the server's page matches the first
    // render there), and again once a web font has loaded.
    const rootRef = useRef<HTMLDivElement | null>(null);
    const setRoot = useCallback(
      (node: HTMLDivElement | null) => {
        rootRef.current = node;
        if (typeof ref === 'function') ref(node);
        else if (ref) ref.current = node;
      },
      [ref],
    );
    const [fontFamily, setFontFamily] = useState<string | null>(null);
    // The chart's width, so sideways labels leave the bars room.
    const [chartWidth, setChartWidth] = useState(0);
    useEffect(() => {
      const root = rootRef.current;
      setFontFamily(root ? getComputedStyle(root).fontFamily : '');
      if (!root || typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(([entry]) =>
        setChartWidth(Math.round(entry.contentRect.width)),
      );
      observer.observe(root);
      return () => observer.disconnect();
    }, []);
    const fontsVersion = useFontsVersion();
    const { widestWord, side } = useMemo(() => {
      const labels = data.map(row => {
        const value = row[categoryKey] ?? '';
        return categoryTickFormatter
          ? categoryTickFormatter(value)
          : String(value);
      });
      return {
        widestWord: widestLabelWord(labels, fontFamily ?? ''),
        side: sideLabelLayout(labels, fontFamily ?? '', chartWidth),
      };
      // fontsVersion: measure again with the loaded font.
    }, [
      data,
      categoryKey,
      categoryTickFormatter,
      fontsVersion,
      fontFamily,
      chartWidth,
    ]);
    // Long labels read in full beside sideways bars, never cut: an upright
    // chart with a long label turns its bars sideways by itself.
    // Decided once the chart's font is known, so it does not flip after.
    const isHorizontal =
      orientation === 'horizontal' || (fontFamily !== null && side.long);
    // Lines each upright category label wrapped onto, by tick index; the
    // axis grows to fit the tallest. Kept in a ref so a tick's report costs
    // nothing unless the tallest changes.
    const tickLines = useRef(new Map<number, number>());
    // How many ticks drew each number of lines (at most 3 keys), so a tick's
    // report never scans every tick.
    const lineTally = useRef(new Map<number, number>());
    const [categoryLines, setCategoryLines] = useState(1);
    const tally = useCallback((lines: number | undefined, by: number) => {
      if (lines === undefined) return;
      const next = (lineTally.current.get(lines) ?? 0) + by;
      if (next > 0) lineTally.current.set(lines, next);
      else lineTally.current.delete(lines);
    }, []);
    const updateTallest = useCallback(() => {
      setCategoryLines(Math.max(1, ...lineTally.current.keys()));
    }, []);
    const onTickLines = useCallback(
      (index: number, lines: number) => {
        const before = tickLines.current.get(index);
        if (before === lines) return;
        tickLines.current.set(index, lines);
        tally(before, -1);
        tally(lines, 1);
        updateTallest();
      },
      [tally, updateTallest],
    );
    const onTickRemove = useCallback(
      (index: number) => {
        const before = tickLines.current.get(index);
        if (!tickLines.current.delete(index)) return;
        tally(before, -1);
        updateTallest();
      },
      [tally, updateTallest],
    );
    // Up to MAX_SIDEWAYS_BARS sideways bars get rows tall enough for their
    // wrapped labels: the chart grows past its 16:9 shape or given height
    // when they need more room. More bars keep the height and recharts
    // labels as many as fit.
    const sideRowsFit = data.length <= MAX_SIDEWAYS_BARS;
    const minHeight =
      fontFamily !== null && isHorizontal && sideRowsFit
        ? data.length * sideRowHeight(side.lines) +
          (valueAxisLabel
            ? CATEGORY_AXIS_HEIGHT_WITH_LABEL
            : CATEGORY_AXIS_HEIGHT) +
          CHART_MARGIN * 2
        : undefined;
    const formatMarker =
      tooltipValueFormatter ?? valueFormatter ?? ((v: number) => String(v));
    // A line across the bars sits on the value axis: y for upright bars, x
    // for horizontal ones.
    const valueLine = (value: number) =>
      isHorizontal ? { x: value } : { y: value };
    const stackId = mode === 'stacked' ? STACK_ID : undefined;
    const barRadius: [number, number, number, number] | number =
      mode === 'stacked' ? 0 : isHorizontal ? [0, 3, 3, 0] : [3, 3, 0, 0];

    const axisLine = { stroke: 'var(--border)', strokeWidth: 1 };
    const categoryLabel = categoryAxisLabel ? (
      isHorizontal ? (
        <Label value={categoryAxisLabel} angle={-90} position="insideLeft" />
      ) : (
        <Label value={categoryAxisLabel} position="insideBottom" offset={0} />
      )
    ) : null;
    const valueLabel = valueAxisLabel ? (
      isHorizontal ? (
        <Label value={valueAxisLabel} position="insideBottom" offset={0} />
      ) : (
        <Label value={valueAxisLabel} angle={-90} position="insideLeft" />
      )
    ) : null;
    const labelFormatter = tooltipLabelFormatter
      ? (label: unknown) =>
          tooltipLabelFormatter(
            typeof label === 'number' ? label : String(label ?? ''),
          )
      : undefined;

    return (
      <div ref={setRoot} className={cn(S.root, className)} {...props}>
        <ChartContainer
          config={config}
          style={
            height || minHeight
              ? {
                  ...(height && { height: `${height}px` }),
                  // A given height grows too when its rows need more room.
                  ...(minHeight && { minHeight: `${minHeight}px` }),
                }
              : undefined
          }
        >
          <RechartsBarChart
            data={data}
            layout={isHorizontal ? 'vertical' : 'horizontal'}
            // A marker's label sits above its line; the axis may end on it.
            {...(!isHorizontal &&
              markers?.length && {
                margin: {
                  top: MARKER_LABEL_TOP_MARGIN,
                  right: 5,
                  bottom: 5,
                  left: 5,
                },
              })}
            accessibilityLayer
          >
            {showGrid && (
              <CartesianGrid
                stroke="var(--border)"
                strokeWidth={0.6}
                vertical={isHorizontal}
                horizontal={!isHorizontal}
              />
            )}
            {isHorizontal ? (
              <>
                <XAxis
                  type="number"
                  tickLine={false}
                  axisLine={axisLine}
                  tickFormatter={valueFormatter}
                  height={
                    valueAxisLabel ? CATEGORY_AXIS_HEIGHT_WITH_LABEL : undefined
                  }
                >
                  {valueLabel}
                </XAxis>
                <YAxis
                  type="category"
                  dataKey={categoryKey}
                  tickLine={false}
                  axisLine={axisLine}
                  tickFormatter={categoryTickFormatter}
                  // Every category keeps its full label beside its bar.
                  interval={sideRowsFit ? 0 : undefined}
                  tick={
                    <SideCategoryTick
                      labelWidth={side.labelWidth}
                      fontsVersion={fontsVersion}
                      fontFamily={fontFamily ?? ''}
                    />
                  }
                  width={sideAxisWidth(side.labelWidth, !!categoryAxisLabel)}
                >
                  {categoryLabel}
                </YAxis>
              </>
            ) : (
              <>
                <XAxis
                  type="category"
                  dataKey={categoryKey}
                  tickLine={false}
                  axisLine={axisLine}
                  tickFormatter={categoryTickFormatter}
                  // Every category keeps its label (recharts would drop the
                  // ones that overlap); long ones wrap, or tilt when a word
                  // would not fit its bar.
                  interval={0}
                  tick={
                    <CategoryTick
                      onLines={onTickLines}
                      onRemove={onTickRemove}
                      widestWord={widestWord}
                      fontsVersion={fontsVersion}
                      fontFamily={fontFamily ?? ''}
                    />
                  }
                  height={
                    (categoryAxisLabel
                      ? CATEGORY_AXIS_HEIGHT_WITH_LABEL
                      : CATEGORY_AXIS_HEIGHT) +
                    (categoryLines - 1) * CATEGORY_TICK_LINE_HEIGHT
                  }
                >
                  {categoryLabel}
                </XAxis>
                <YAxis
                  type="number"
                  tickLine={false}
                  axisLine={axisLine}
                  // Room for the title beside the tick labels.
                  width={valueAxisLabel ? 64 : 48}
                  tickFormatter={valueFormatter}
                >
                  {valueLabel}
                </YAxis>
              </>
            )}
            {showTooltip && (
              <ChartTooltip
                cursor={{ fill: 'var(--muted)' }}
                content={
                  <ChartTooltipContent
                    indicator="dot"
                    valueFormatter={tooltipValueFormatter}
                    labelFormatter={labelFormatter}
                  />
                }
              />
            )}
            {zeroLine && (
              <ReferenceLine
                {...valueLine(0)}
                className="bar-chart-zero-line"
                stroke="var(--muted-foreground)"
                strokeWidth={1}
                zIndex={MARKER_Z_INDEX}
              />
            )}
            {series.map(item => (
              <Bar
                key={item.key}
                dataKey={item.key}
                fill={`var(--color-${item.key})`}
                stackId={stackId}
                radius={barRadius}
                maxBarSize={48}
                hide={hidden.has(item.key)}
                isAnimationActive={!disableAnimation}
              >
                {item.negativeColor
                  ? data.map((row, i) => (
                      <Cell
                        key={i}
                        fill={
                          isNegative(row[item.key])
                            ? item.negativeColor
                            : `var(--color-${item.key})`
                        }
                      />
                    ))
                  : null}
              </Bar>
            ))}
            {markers?.map((marker, i) => (
              <ReferenceLine
                key={`marker-${i}`}
                {...valueLine(marker.value)}
                className="bar-chart-marker"
                stroke={marker.color ?? 'var(--foreground)'}
                strokeWidth={1.5}
                ifOverflow="extendDomain"
                zIndex={MARKER_Z_INDEX}
                label={{
                  value: marker.label
                    ? `${marker.label} ${formatMarker(marker.value)}`
                    : formatMarker(marker.value),
                  // A line has no height: "insideBottom" puts the text just
                  // above an upright chart's line, at its right end, and
                  // left of a horizontal chart's line, at the axis.
                  position: 'insideBottomRight',
                  fill: marker.color ?? 'var(--foreground)',
                  fontSize: 12,
                  fontWeight: 500,
                }}
              />
            ))}
          </RechartsBarChart>
        </ChartContainer>

        {showLegend && (
          <SeriesLegend
            items={series.map((item, index) => ({
              dataKey: item.key,
              label: item.label ?? item.key,
              color: seriesColor(item, index),
              square: true,
            }))}
            hiddenSeries={hidden}
            onToggle={toggle}
          />
        )}
      </div>
    );
  },
);

BarChart.displayName = 'BarChart';

export { BarChart };
