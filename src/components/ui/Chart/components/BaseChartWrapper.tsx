import cn from 'classnames';
import {
  ComponentProps,
  ReactNode,
  forwardRef,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import type { QuantileBandConfig } from '#uilib/components/ui/Chart/chartForecastVisualization.types';
import { ChartDataPoint } from '#uilib/components/ui/ChartAreaInteractive/ChartAreaInteractive.types';
import {
  ChartLines,
  ForecastItemData,
  type ForecastLineStyle,
  getForecastColor,
  resolveHistoryLines,
} from '#uilib/components/ui/ChartAreaInteractive/ChartLines';
import {
  HISTORY_SERIES_KEY,
  HistoryItemData,
  historySeriesKeys,
  isHistorySeriesKey,
} from '#uilib/components/ui/ChartAreaInteractive/chartHistories';
import { Skeleton } from '#uilib/components/ui/Skeleton';
import { chartRenderQueue } from '#uilib/utils/chartRenderQueue';
import { ComposedChart, LineChart } from 'recharts';
import { LegendPayload } from 'recharts/types/component/DefaultLegendContent';

import { normalizeTooltipPayload } from '../Chart.helpers';
import type { ChartConfig } from '../Chart.types';
import { fillMissingPeriods, spanningKeys } from '../chartCadence';
import { getPlotViewBox, resolveChartMargin } from '../tools/chartPlotGeometry';
import { formatDate } from '../tools/formatters';
import S from './BaseChartWrapper.styl';
import { ChartAxes } from './ChartAxes';
import { ChartContainer } from './ChartContainer';
import {
  ChartEmptyState,
  type ChartEmptyStatusTone,
} from './ChartEmptyState/ChartEmptyState';
import { ChartGrid } from './ChartGrid';
import { ChartPlacedTooltip, isTooltipUnder } from './ChartPlacedTooltip';
import { ChartTooltipContent } from './ChartTooltipContent';
import { CustomChartLegend } from './CustomChartLegend/CustomChartLegend';
import { LegendSvg } from './LegendSvg/LegendSvg';
import { QuantileBands } from './QuantileBands';
import { SeriesLegend, type SeriesLegendItem } from './SeriesLegend';
import {
  type ChartShadedRange,
  ShadedRanges,
  resolveShadedRanges,
} from './ShadedRanges';

function clampTooltipTranslate(args: {
  coordinate: { x: number; y: number };
  viewBox: { x: number; y: number; width: number; height: number };
  tooltipWidth: number;
  tooltipHeight: number;
  offset: number;
  edgeMargin: number;
}): { x: number; y: number } {
  const {
    coordinate,
    viewBox,
    tooltipWidth: tw,
    tooltipHeight: th,
    offset,
    edgeMargin,
  } = args;

  const minX = viewBox.x + edgeMargin;
  const maxX = viewBox.x + viewBox.width - tw - edgeMargin;
  const minY = viewBox.y + edgeMargin;
  const maxY = viewBox.y + viewBox.height - th - edgeMargin;

  const clamp = (v: number, lo: number, hi: number) =>
    Math.min(Math.max(v, lo), Math.max(lo, hi));

  let tx = coordinate.x + offset;
  if (tx + tw > viewBox.x + viewBox.width - edgeMargin) {
    tx = coordinate.x - tw - offset;
  }
  tx = clamp(tx, minX, maxX);

  let ty = coordinate.y + offset;
  if (ty + th > viewBox.y + viewBox.height - edgeMargin) {
    ty = coordinate.y - th - offset;
  }
  ty = clamp(ty, minY, maxY);

  return { x: tx, y: ty };
}

/**
 * The tooltip slides after the cursor, unless the user asked for less motion.
 * ChartPlacedTooltip turns this off under a narrow chart.
 */
const TOOLTIP_WRAPPER_STYLE = {
  transition: 'transform 0.2s ease-out, opacity 0.2s ease-out',
};

function tooltipWrapperStyle() {
  const reduceMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  return reduceMotion ? undefined : TOOLTIP_WRAPPER_STYLE;
}

export interface BaseChartWrapperProps {
  renderId?: string; // unique id for the render, used to identify the render in the render queue
  chartConfig?: ChartConfig;
  chartData: ChartDataPoint[];
  historicalLineColor?: string;
  forecastData?: ForecastItemData[];
  /**
   * Several history lines (one per product), each under `historical_<id>` in
   * `chartData`, with its own colour and legend entry. Omit for the single
   * `historical` line. With it, `historicalLineColor` does not apply: give
   * each history its `color`.
   */
  historyData?: HistoryItemData[];
  loading: boolean;
  hasCombinedData?: boolean; // Indicates if combinedData is available (for cache hits)
  isDarkTheme: boolean;
  height?: number;
  className?: string;
  loadingComponentClassName?: string;
  footerClassName?: string;
  chartClassName?: string;
  xAxisClassName?: string;
  yAxisClassName?: string;
  legendClassName?: string;
  footerActions?: ReactNode;
  quantileBands?: QuantileBandConfig[];
  quantileBandKey?: string;
  xMin?: string | number;
  xMax?: string | number;
  yMin?: number;
  yMax?: number;
  autoScaleYAxis?: boolean;
  formatNumber?: (value: number) => string;
  /**
   * Formats the numbers in the tooltip. Without it they print as is. Not
   * `formatNumber`, which is the axis's and often compact ("1.2k").
   */
  formatTooltipValue?: (value: number) => string;
  /**
   * Draw the lines and range bands as curves. Default: straight between
   * points, since a curve shows values nobody gave. A row with no value is a
   * gap in its line or band either way.
   */
  smooth?: boolean;
  /** @deprecated Ignored: a missing value is always a gap. To be removed. */
  connectHistoryNulls?: boolean;
  /** @deprecated Ignored: a missing value is always a gap. To be removed. */
  connectForecastNulls?: boolean;
  /** Draw history lines over the forecast lines (default: under them). */
  historyOnTop?: boolean;
  /** Mark each line's last point with a dot (default: on). */
  showEndDots?: boolean;
  /**
   * Dot a value with no value on either side, which its line, broken at
   * every gap, would leave invisible (default: on, so no value is hidden).
   */
  dotLonePoints?: boolean;
  formatDate?: (value: string, detailed?: boolean) => string;
  labelFormatter?: (value: unknown) => string;
  onLegendClick?: (data: LegendPayload, index: number, event: any) => void;
  margin?: { top: number; right: number; bottom: number; left: number };
  children?: ReactNode;
  chartType?: 'composed' | 'line';
  disableAnimation?: boolean;
  /**
   * Skip left-to-right line path draw; still animate Y on data updates.
   * Independent of `disableAnimation` (full off).
   */
  disableLineDrawAnimation?: boolean;
  showGrid?: boolean;
  /**
   * Draw the axes. Off, a hidden x-axis is kept so the tooltip still names
   * the row's date.
   */
  showAxes?: boolean;
  showTooltip?: boolean;
  showLegend?: boolean;
  showChartAxesLegend?: boolean;
  xAxisLabel?: string;
  yAxisLabel?: string;
  /**
   * `category` (default) gives every row one slot; `number` places the rows
   * by their `date` read as a number (`'12.5'`), spaced by value.
   */
  xAxisType?: 'category' | 'number';
  /** The x values to label (for example the first day of each month). */
  xTicks?: ReadonlyArray<string | number>;
  showActiveDots?: boolean;
  overlayElements?: ReactNode;
  /**
   * Labelled x ranges shaded behind the bands and lines (a holdout, a
   * crisis). A range whose `from` and `to` are the same date is an event,
   * drawn as a dashed line. Dates are the rows' own; see `resolveShadedRanges`.
   */
  shadedRanges?: ChartShadedRange[];
  /**
   * SVG drawn inside the chart; it can place itself with recharts' scale
   * hooks (`useXAxisScale`, `useYAxisScale`). Plain SVG is drawn under the
   * lines: wrap it in recharts' `ZIndexLayer` to draw it over them.
   */
  plotElements?: ReactNode;
  hiddenSeries?: Set<string>;
  /** When false (default), hidden series values are excluded from Y-axis domain calculation. */
  includeHiddenInYScale?: boolean;
  excludeLegendIds?: number[];
  onAnalysisSelect?: (analysisId: number | string) => void;
  onFailedAnalysisClick?: (analysisId?: number | string) => void;
  maxVisibleItems?: number;
  preventDeselection?: boolean;
  /**
   * `default`: the analyses legend (forecast icons, +N overflow, latest
   * first). `svg`: drawn into the chart for export. `plain`: one entry per
   * line, in `legendOrder` (else histories then forecasts), each a button
   * that hides or shows it through `onLegendClick`.
   */
  legendVariant?: 'default' | 'svg' | 'plain';
  /** With `legendVariant="plain"`: the lines' data keys in legend order. */
  legendOrder?: string[];
  legendWidth?: number;
  legendMarginLeft?: number;
  containerProps?: Omit<
    ComponentProps<typeof ChartContainer>,
    'config' | 'className' | 'children'
  >;
  error?: string | null;
  loadingMessage?: ReactNode;
  /** Shown above `noDataMessage` when the chart has no series (muted). */
  noDataHint?: ReactNode;
  noDataMessage?: ReactNode;
  noDataStatusTone?: ChartEmptyStatusTone;
  /** When true, no placeholder UI for empty `chartData` (parent renders overlay). */
  suppressNoDataState?: boolean;
  onGridHeightChange?: (height: number) => void;
  /** Every forecast line's style, unless the line sets its own `lineStyle`. */
  forecastLineStyle?: ForecastLineStyle;
  disableHistoricalAnimation?: boolean;
  /** Clear all hidden series (legend “show all”). */
  onShowAll?: () => void;
  /** Isolate a single series by data key; `allDataKeys` lists every toggleable key. */
  onShowOnly?: (dataKey: string, allDataKeys: string[]) => void;
}

/**
 * Simple loading component without hooks for better performance
 * Rendered when chart is waiting in render queue
 */
const BaseChartWrapperLoading = forwardRef<
  HTMLDivElement,
  {
    className?: string;
    loadingComponentClassName?: string;
    height?: number;
    loadingMessage?: ReactNode;
  }
>(({ className, loadingComponentClassName, height, loadingMessage }, ref) => {
  return (
    <div ref={ref} className={cn(S.root, className)}>
      <div
        className={S.chartLoadingContainer}
        style={height ? { height: `${height}px` } : undefined}
      >
        <div data-slot="chart" className={S.loadingChartSlot}>
          {loadingMessage || (
            <div className={cn(S.loadingOverlay, loadingComponentClassName)}>
              <Skeleton style={{ width: '100%', height: '100%' }} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
});
BaseChartWrapperLoading.displayName = 'BaseChartWrapperLoading';

/**
 * Chart content component with all hooks and logic
 * Separated to maintain hook order consistency
 */
const BaseChartWrapperContent = forwardRef<
  HTMLDivElement,
  BaseChartWrapperProps
>((props, ref) => {
  const {
    chartConfig = {},
    chartData: chartDataProp,
    historicalLineColor,
    forecastData = [],
    historyData,
    loading,
    hasCombinedData,
    renderId,
    isDarkTheme,
    height,
    className,
    loadingComponentClassName,
    footerClassName,
    chartClassName,
    xAxisClassName,
    yAxisClassName,
    legendClassName,
    footerActions,
    quantileBands,
    quantileBandKey,
    xMin,
    xMax,
    yMin,
    yMax,
    autoScaleYAxis = true,
    formatNumber,
    formatTooltipValue,
    smooth = false,
    historyOnTop,
    showEndDots,
    dotLonePoints = true,
    formatDate: formatDateProp,
    labelFormatter,
    onLegendClick,
    margin,
    chartType = 'composed',
    disableAnimation = false,
    disableLineDrawAnimation = false,
    showGrid = true,
    showAxes = true,
    showTooltip = true,
    showLegend = true,
    showChartAxesLegend = true,
    xAxisLabel,
    yAxisLabel,
    xAxisType,
    xTicks,
    showActiveDots = true,
    overlayElements,
    shadedRanges,
    plotElements,
    hiddenSeries,
    includeHiddenInYScale = false,
    excludeLegendIds,
    onAnalysisSelect,
    onFailedAnalysisClick,
    containerProps,
    error,
    loadingMessage,
    noDataHint,
    noDataMessage = 'No data available',
    noDataStatusTone = 'muted',
    suppressNoDataState = false,
    onGridHeightChange,
    forecastLineStyle = 'dashed',
    disableHistoricalAnimation = false,
    onShowAll: _onShowAll,
    onShowOnly: _onShowOnly,
    maxVisibleItems,
    preventDeselection,
    legendVariant = 'default',
    legendOrder,
    legendWidth = 1000,
    legendMarginLeft = 0,
  } = props;

  // A period with no row (a month between two monthly rows) gets an empty
  // row, so every line and band breaks there; a line that comes less often
  // than the rows and misses none of its own periods is drawn across them.
  const { rows: chartData, cadence: chartCadence } = useMemo(
    () =>
      xAxisType === 'number'
        ? { rows: chartDataProp, cadence: null }
        : fillMissingPeriods(chartDataProp, 'date'),
    [chartDataProp, xAxisType],
  );
  // Joined, so arrays passed inline do not redo the work on every render.
  const seriesKeysJoined = [
    ...historySeriesKeys(historyData),
    ...forecastData.map(f => `forecast_${f.id}`),
    ...(quantileBands ?? []).map(b => b.key),
  ].join('\u0000');
  const spanning = useMemo(
    () =>
      spanningKeys(
        chartData,
        seriesKeysJoined.split('\u0000'),
        'date',
        chartCadence,
        // A forecast may start with its join to a history line.
        key => key.startsWith('forecast_'),
      ),
    [chartData, seriesKeysJoined, chartCadence],
  );

  // A number axis has no dates to format: its default prints the number.
  const formatDateFn =
    formatDateProp ?? (xAxisType === 'number' ? String : formatDate);

  const [shouldAnimate, setShouldAnimate] = useState(false);
  const lineDataInitializedRef = useRef(false);

  const rootRef = useRef<HTMLDivElement>(null);

  const setRefs = (node: HTMLDivElement | null) => {
    rootRef.current = node;
    if (typeof ref === 'function') {
      ref(node);
    } else if (ref) {
      ref.current = node;
    }
  };

  const resolvedChartMargin = useMemo(
    () => resolveChartMargin(margin),
    [margin?.top, margin?.right, margin?.bottom, margin?.left],
  );

  const TOOLTIP_EDGE_MARGIN = 8;
  const TOOLTIP_OFFSET = 10;

  const tooltipWrapperRef = useRef<HTMLElement | null>(null);
  const rawTooltipCoordinateRef = useRef<{ x: number; y: number } | null>(null);
  const tooltipSizeRef = useRef<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });
  const tooltipResizeObserverRef = useRef<ResizeObserver | null>(null);
  const tooltipResizeObservedTargetRef = useRef<Element | null>(null);

  const applyTooltipPosition = () => {
    const wrapper = tooltipWrapperRef.current;
    const coord = rawTooltipCoordinateRef.current;
    // The chart the tooltip belongs to (with the grid on, the first chart in
    // the root is the grid layer's).
    const chartWrapper =
      wrapper?.closest('.recharts-wrapper') ??
      rootRef.current?.querySelector('.recharts-wrapper');

    if (!wrapper || !coord || !(chartWrapper instanceof HTMLElement)) return;

    // A narrow chart's tooltip sits under it, where ChartPlacedTooltip has
    // recharts put it. Leave it there: one writer, so it does not jump.
    if (isTooltipUnder(wrapper)) return;

    const measured = wrapper.getBoundingClientRect();
    const width = tooltipSizeRef.current.width || measured.width;
    const height = tooltipSizeRef.current.height || measured.height;

    if (width <= 0 || height <= 0) return;

    tooltipSizeRef.current = { width, height };

    const next = clampTooltipTranslate({
      coordinate: coord,
      viewBox: getPlotViewBox(chartWrapper, resolvedChartMargin),
      tooltipWidth: width,
      tooltipHeight: height,
      offset: TOOLTIP_OFFSET,
      edgeMargin: TOOLTIP_EDGE_MARGIN,
    });

    wrapper.style.transform = `translate(${next.x}px, ${next.y}px)`;
  };

  const applyTooltipPositionRef = useRef(applyTooltipPosition);
  applyTooltipPositionRef.current = applyTooltipPosition;

  // Own only the final transform: smooth follow cursor, but clamp in local chart coords first.
  useEffect(() => {
    const connectResizeObserver = (wrapperEl: Element) => {
      if (tooltipResizeObservedTargetRef.current === wrapperEl) {
        return;
      }
      const resizeRo =
        tooltipResizeObserverRef.current ??
        new ResizeObserver(entries => {
          const entry = entries[0];
          if (!entry) return;
          const { width, height } = entry.contentRect;
          tooltipSizeRef.current = { width, height };
          requestAnimationFrame(() => applyTooltipPositionRef.current());
        });
      tooltipResizeObserverRef.current = resizeRo;

      const prevObserved = tooltipResizeObservedTargetRef.current;
      if (prevObserved && prevObserved !== wrapperEl) {
        resizeRo.unobserve(prevObserved);
      }
      tooltipResizeObservedTargetRef.current = wrapperEl;
      resizeRo.observe(wrapperEl);

      if (wrapperEl instanceof HTMLElement) {
        tooltipWrapperRef.current = wrapperEl;
        requestAnimationFrame(() => applyTooltipPositionRef.current());
      }
    };

    const tryObserveTooltipWrapper = () => {
      const wrapper = rootRef.current?.querySelector(
        '.recharts-tooltip-wrapper',
      );
      if (wrapper) connectResizeObserver(wrapper);
    };

    tryObserveTooltipWrapper();

    const observer = new MutationObserver(mutations => {
      tryObserveTooltipWrapper();

      mutations.forEach(mutation => {
        if (
          mutation.type === 'attributes' &&
          mutation.attributeName === 'style' &&
          mutation.target === tooltipWrapperRef.current
        ) {
          requestAnimationFrame(() => applyTooltipPositionRef.current());
        }
      });
    });

    if (rootRef.current) {
      observer.observe(rootRef.current, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['style'],
      });
    }

    const onWinResize = () => {
      requestAnimationFrame(() => applyTooltipPositionRef.current());
    };
    window.addEventListener('resize', onWinResize);

    return () => {
      observer.disconnect();
      tooltipResizeObserverRef.current?.disconnect();
      tooltipResizeObserverRef.current = null;
      tooltipResizeObservedTargetRef.current = null;
      tooltipWrapperRef.current = null;
      window.removeEventListener('resize', onWinResize);
    };
  }, []);

  const renderTooltipContent = (props: any) => {
    // Filter payload to exclude items with null/undefined values
    // This prevents showing stale data when hovering on dates without data points
    const normalized = normalizeTooltipPayload(props.payload);
    // With `legendOrder`, the rows read in the legend's order (recharts lists
    // every history line before the forecasts).
    const filteredPayload =
      legendOrder && normalized
        ? [...normalized].sort(
            (a, b) =>
              orderRank(legendOrder, a.dataKey) -
              orderRank(legendOrder, b.dataKey),
          )
        : normalized;

    // If no valid payload items, render ChartTooltipContent with active=false and empty payload
    // This allows ChartTooltipContent to clear its lastTooltipData state
    if (!filteredPayload || filteredPayload.length === 0) {
      return (
        <ChartTooltipContent
          active={false}
          payload={[]}
          label={props.label}
          labelFormatter={labelFormatter || defaultLabelFormatter}
          indicator="dot"
          valueFormatter={formatTooltipValue}
        />
      );
    }

    const isActive = props.active === true;

    if (isActive && props.coordinate) {
      rawTooltipCoordinateRef.current = {
        x: props.coordinate.x,
        y: props.coordinate.y,
      };
      requestAnimationFrame(() => applyTooltipPositionRef.current());
    } else {
      rawTooltipCoordinateRef.current = null;
    }

    return (
      <ChartTooltipContent
        active={props.active}
        payload={filteredPayload}
        label={props.label}
        labelFormatter={labelFormatter || defaultLabelFormatter}
        indicator="dot"
        valueFormatter={formatTooltipValue}
      />
    );
  };

  // Only the line data (history and forecast_* keys) triggers the draw
  // animation, so a change to quantile band data alone does not re-animate.
  // The string key keeps the array's reference stable while the values are.
  const lineData = useMemo(
    () =>
      chartData.map(point => {
        const linePoint: Record<string, unknown> = { date: point.date };
        Object.keys(point).forEach(key => {
          if (
            (isHistorySeriesKey(key) && point[key] !== undefined) ||
            key.startsWith('forecast_')
          ) {
            linePoint[key] = point[key];
          }
        });
        return linePoint;
      }),
    [chartData],
  );
  const lineDataKey = useMemo(() => JSON.stringify(lineData), [lineData]);
  const lineDataForAnimation = useMemo(() => lineData, [lineDataKey]);

  const historyLegend = useMemo(
    () =>
      showLegend && historyData?.length
        ? resolveHistoryLines(historyData).map(h => ({
            value: h.name,
            color: h.color,
            dataKey: h.dataKey,
          }))
        : undefined,
    [historyData, showLegend],
  );

  const legendPayload = useMemo(() => {
    if (!showLegend) return [];

    return forecastData
      .filter((item: ForecastItemData) =>
        excludeLegendIds ? !excludeLegendIds.includes(item.id) : true,
      )
      .map((item: ForecastItemData, index: number) => ({
        value: item.name?.toString() || item.id?.toString() || '',
        // type: item.id?.toString() || '',
        color: item.color?.toString() || getForecastColor(index),
        dataKey: `forecast_${item.id}`,
        icon: item.icon,
        status: item.status,
        // pending: item.pending,
        // tooltip: item.tooltip,
        dimmed: item.dimmed,
        updated_at: item.updated_at,
        lineStyle: item.lineStyle,
      }));
  }, [forecastData, excludeLegendIds, showLegend]);

  // The plain legend: every line in `legendOrder` (else histories, then
  // forecasts), forecasts drawn dashed when their lines are.
  const plainLegend = useMemo((): SeriesLegendItem[] => {
    if (!showLegend || legendVariant !== 'plain') return [];
    // Without historyData the chart draws the single `historical` line;
    // it is listed when it has a value to draw.
    const singleHistory =
      !historyData?.length &&
      chartData.some(row => row[HISTORY_SERIES_KEY] != null)
        ? [
            {
              dataKey: HISTORY_SERIES_KEY,
              label: 'Historical Data',
              color:
                historicalLineColor ?? (isDarkTheme ? '#ffffff' : '#000000'),
            },
          ]
        : [];
    const all: SeriesLegendItem[] = [
      ...singleHistory,
      ...(historyLegend ?? []).map(h => ({
        dataKey: h.dataKey,
        label: h.value,
        color: h.color,
      })),
      ...legendPayload.map(p => ({
        dataKey: p.dataKey,
        label: p.value,
        color: p.color,
        dashed: (p.lineStyle ?? forecastLineStyle) === 'dashed',
        dotted: (p.lineStyle ?? forecastLineStyle) === 'dotted',
      })),
    ];
    if (!legendOrder) return all;
    return [...all].sort(
      (a, b) =>
        orderRank(legendOrder, a.dataKey) - orderRank(legendOrder, b.dataKey),
    );
  }, [
    showLegend,
    legendVariant,
    historyData,
    chartData,
    historicalLineColor,
    isDarkTheme,
    historyLegend,
    legendPayload,
    forecastLineStyle,
    legendOrder,
  ]);

  useEffect(() => {
    if (disableAnimation) {
      setShouldAnimate(false);
      return;
    }
    if (disableLineDrawAnimation && !lineDataInitializedRef.current) {
      lineDataInitializedRef.current = true;
      setShouldAnimate(false);
      return;
    }
    // Enable animation briefly when line data changes (not quantile band data)
    setShouldAnimate(true);
    const timer = setTimeout(() => setShouldAnimate(false), 1000);
    return () => clearTimeout(timer);
  }, [lineDataForAnimation, disableAnimation, disableLineDrawAnimation]);

  const resolvedShadedRanges = useMemo(
    () => resolveShadedRanges(chartData, shadedRanges, xAxisType),
    [chartData, shadedRanges, xAxisType],
  );

  const isLoaded = useMemo(
    () => !loading && chartData.length > 0,
    [loading, chartData.length],
  );

  // const resizePinContainer = useThrottleCallback(() => {
  //   const grid = rootRef.current?.querySelector('.recharts-cartesian-grid');

  //   if (grid && rootRef.current) {
  //     const rect = grid.getBoundingClientRect();

  //     // Check if height changed for backward compatibility
  //     if (rect.height !== prevGridHeightRef.current) {
  //       onGridHeightChange?.(rect.height);
  //       prevGridHeightRef.current = rect.height;
  //     }
  //   }
  // }, 1000);

  // useResizeObserver(rootRef, resizePinContainer);

  if (error) {
    return (
      <div className={cn(S.root, className)}>
        <div className={S.errorContainer}>
          <div className={S.errorMessage}>Error: {error}</div>
        </div>
      </div>
    );
  }

  if (loadingMessage !== undefined) {
    return (
      <div className={cn(S.root, className)}>
        <div className={S.chartLoadingContainer}>{loadingMessage}</div>
      </div>
    );
  }

  if (!chartData.length) {
    // If hasCombinedData is true but chartData is empty, data is being processed - wait instead of showing "No data"
    if (hasCombinedData) {
      return (
        <div className={cn(S.root, className)}>
          <div
            className={S.emptyChartSizer}
            style={height ? { minHeight: height } : undefined}
            aria-hidden
          />
        </div>
      );
    }
    // If renderId is undefined/null, we're still initializing - wait instead of showing "No data"
    if (!renderId) {
      return (
        <div className={cn(S.root, className)}>
          <div
            className={S.emptyChartSizer}
            style={height ? { minHeight: height } : undefined}
            aria-hidden
          />
        </div>
      );
    }
    if (suppressNoDataState) {
      return (
        <div className={cn(S.root, className)}>
          <div
            className={S.emptyChartSizer}
            style={height ? { minHeight: height } : undefined}
            aria-hidden
          />
        </div>
      );
    }
    return (
      <div className={cn(S.root, className)}>
        <ChartEmptyState
          variant="panel"
          align="center"
          hint={noDataHint}
          status={noDataMessage}
          statusTone={noDataStatusTone}
        />
      </div>
    );
  }

  // Smart auto-scaling: detect when explicit bounds are too wide
  // Only apply smart auto-scaling if autoScaleYAxis is not explicitly set to false
  // When autoScaleYAxis is explicitly false, respect it (e.g., for IntervalsOverlay quantile dragging)
  let effectiveAutoScale = autoScaleYAxis;
  if (autoScaleYAxis !== false && yMin !== undefined && yMax !== undefined) {
    const dataKeys = chartData.length > 0 ? Object.keys(chartData[0]) : [];
    const visibleHistoryKeys = historySeriesKeys(historyData).filter(
      k => includeHiddenInYScale || !hiddenSeries?.has(k),
    );
    const historicalValues = chartData
      .flatMap(p => visibleHistoryKeys.map(k => p[k]))
      .filter(v => v !== null && v !== undefined);
    const forecastKeys = dataKeys.filter(k => k.startsWith('forecast_'));
    const visibleForecastKeys =
      !includeHiddenInYScale && hiddenSeries
        ? forecastKeys.filter(k => !hiddenSeries.has(k))
        : forecastKeys;
    const forecastValues = chartData
      .flatMap(p => visibleForecastKeys.map(k => p[k]))
      .filter(v => v !== null && v !== undefined);
    const allLineValues = [...historicalValues, ...forecastValues];

    if (allLineValues.length > 0) {
      // A loop, not Math.min(...values): one value per row and line can
      // exceed the engine's argument limit.
      let dataMin = Infinity;
      let dataMax = -Infinity;
      for (const v of allLineValues as number[]) {
        if (v < dataMin) dataMin = v;
        if (v > dataMax) dataMax = v;
      }
      const explicitRange = yMax - yMin;
      const dataRange = dataMax - dataMin;
      const wastedSpaceRatio = (explicitRange - dataRange) / dataRange;

      // If more than 30% of the chart is empty space, switch to auto-scaling
      if (wastedSpaceRatio > 0.3) {
        effectiveAutoScale = true;
      }
    }
  }

  const ChartComponent = chartType === 'line' ? LineChart : ComposedChart;
  const defaultLabelFormatter = (v: unknown) => formatDateFn(v as string, true);

  // The same axes in the grid layer and the chart layer, so both share one
  // scale. Hidden when showAxes is off: the hidden x-axis still places the
  // rows by date, so the tooltip names it.
  const axes = (
    <ChartAxes
      hide={!showAxes}
      formatDate={formatDateFn}
      formatNumber={formatNumber}
      xAxisClassName={xAxisClassName}
      yAxisClassName={yAxisClassName}
      xAxisLabel={xAxisLabel}
      yAxisLabel={yAxisLabel}
      xAxisType={xAxisType}
      xTicks={xTicks}
      xMin={xMin}
      xMax={xMax}
      yMin={yMin}
      yMax={yMax}
      autoScaleYAxis={effectiveAutoScale}
    />
  );

  return (
    <div
      className={cn(
        S.root,
        !showLegend && S.noLegend,
        !showChartAxesLegend && S.hideChartAxesLegend,
        disableLineDrawAnimation && S.noLineDrawAnimation,
        isLoaded && S.loaded,
        className,
      )}
      ref={setRefs}
    >
      {loading && (
        <div className={S.loadingOverlay}>
          <Skeleton />
        </div>
      )}

      {/* Background grid layer - rendered first in DOM */}
      {showGrid && (
        <ChartContainer
          config={chartConfig}
          className={cn(S.gridLayer, chartClassName)}
          style={height ? { height: `${height}px` } : undefined}
        >
          <ChartComponent data={chartData} margin={margin}>
            <ChartGrid />
            {axes}
          </ChartComponent>
        </ChartContainer>
      )}

      {/* Main chart layer - rendered last, appears on top */}
      <ChartContainer
        config={chartConfig}
        className={cn(S.chartLayer, chartClassName)}
        style={height ? { height: `${height}px` } : undefined}
        {...containerProps}
      >
        <ChartComponent data={chartData} margin={margin}>
          {axes}

          <ShadedRanges ranges={resolvedShadedRanges} />

          {/* Quantile Bands (widest to narrowest) */}
          {quantileBands?.[0] && (
            <QuantileBands
              hiddenBands={hiddenSeries}
              quantileBandKey={quantileBandKey}
              animate={!disableAnimation}
              animationDuration={150}
              animationBegin={0}
              customBands={quantileBands}
              showLegend={showLegend}
              smooth={smooth}
              spanningKeys={spanning}
            />
          )}

          <ChartLines
            historicalLineColor={historicalLineColor}
            chartData={chartData}
            forecastData={forecastData}
            historyData={historyData}
            hiddenSeries={hiddenSeries}
            isDarkTheme={isDarkTheme}
            shouldAnimate={shouldAnimate}
            disableAnimation={disableAnimation}
            disableHistoricalAnimation={disableHistoricalAnimation}
            showLegend={showLegend}
            forecastLineStyle={forecastLineStyle}
            smooth={smooth}
            spanningKeys={spanning}
            historyOnTop={historyOnTop}
            showEndDots={showEndDots}
            dotLonePoints={dotLonePoints}
          />

          {plotElements}

          {showTooltip && (
            <div>
              <ChartPlacedTooltip
                cursor={false}
                offset={TOOLTIP_OFFSET}
                allowEscapeViewBox={{ x: false, y: false }}
                wrapperStyle={tooltipWrapperStyle()}
                content={renderTooltipContent}
              />
            </div>
          )}
        </ChartComponent>
      </ChartContainer>

      {overlayElements}

      <div className={cn(S.footer, footerClassName)}>
        {showLegend &&
          (legendVariant === 'plain' ? (
            <SeriesLegend
              className={cn(S.plainLegend, legendClassName)}
              items={plainLegend}
              hiddenSeries={hiddenSeries}
              onToggle={
                onLegendClick
                  ? dataKey => {
                      const index = plainLegend.findIndex(
                        item => item.dataKey === dataKey,
                      );
                      onLegendClick(
                        { dataKey, value: plainLegend[index]?.label } as never,
                        index,
                        {},
                      );
                    }
                  : undefined
              }
            />
          ) : legendVariant === 'svg' ? (
            <LegendSvg
              payload={[
                ...(historyLegend ?? []).map(p => ({ ...p, solid: true })),
                ...legendPayload.map(p => ({
                  value: p.value,
                  color: p.color,
                  dataKey: p.dataKey,
                })),
              ]}
              width={legendWidth}
              marginLeft={legendMarginLeft}
            />
          ) : (
            <CustomChartLegend
              className={legendClassName}
              payload={legendPayload}
              histories={historyLegend}
              onClick={onLegendClick}
              hiddenSeries={hiddenSeries}
              onAnalysisSelect={onAnalysisSelect}
              onFailedAnalysisClick={onFailedAnalysisClick}
              maxVisibleItems={maxVisibleItems}
              preventDeselection={preventDeselection}
            />
          ))}

        {footerActions}
      </div>

      {/* render active dots over the overlay elements */}
      {/* {showActiveDots && (
        <ActiveDotsLayer data={activeDotsData} isDarkTheme={isDarkTheme} />
      )} */}
    </div>
  );
});
BaseChartWrapperContent.displayName = 'BaseChartWrapperContent';

/**
 * Base chart wrapper component with common structure
 * Handles container, grid, axes, tooltip, and legend
 */

/** A key's place in `order`; keys not in it go last, in their own order. */
function orderRank(order: readonly string[], key: unknown): number {
  const i = typeof key === 'string' ? order.indexOf(key) : -1;
  return i === -1 ? order.length : i;
}

export function BaseChartWrapper(props: BaseChartWrapperProps) {
  const { renderId, chartData, loading, hasCombinedData, legendVariant } =
    props;
  const [isReadyToRender, setIsReadyToRender] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Register callback in render queue on mount, only if chart is visible
  useEffect(() => {
    // Export mode (legendVariant=svg): render immediately, skip queue
    if (legendVariant === 'svg') {
      setIsReadyToRender(true);
      return;
    }
    // Skip render queue if data is available from cache, chartData is ready, and not loading
    if (hasCombinedData && chartData.length > 0 && !loading) {
      setIsReadyToRender(true);
      return;
    }

    let observer: IntersectionObserver | null = null;

    // Wait for DOM to be ready before checking visibility
    const checkAndRegister = () => {
      const container = containerRef.current;
      if (!container) {
        return;
      }

      // Check if element is already visible
      const rect = container.getBoundingClientRect();
      const isVisible =
        rect.width > 0 &&
        rect.height > 0 &&
        rect.top < window.innerHeight &&
        rect.bottom > 0 &&
        rect.left < window.innerWidth &&
        rect.right > 0;

      if (isVisible) {
        chartRenderQueue.registerCallback(() => {
          setIsReadyToRender(true);
        });
        return;
      }

      // Otherwise, wait for element to become visible using IntersectionObserver
      observer = new IntersectionObserver(
        entries => {
          const entry = entries[0];
          if (entry.isIntersecting) {
            // Element is visible, register callback
            chartRenderQueue.registerCallback(() => {
              setIsReadyToRender(true);
            });
            observer?.disconnect();
          }
        },
        {
          threshold: 0.01, // Trigger when at least 1% of the element is visible
        },
      );

      observer.observe(container);
    };

    // Use requestAnimationFrame to ensure DOM is ready
    const rafId = requestAnimationFrame(() => {
      checkAndRegister();
    });

    return () => {
      cancelAnimationFrame(rafId);
      observer?.disconnect();
    };
  }, [renderId, chartData.length, loading, hasCombinedData, legendVariant]);

  // Show loading skeleton when datasets list is loading (after all hooks are called)
  if (loading) {
    return (
      <BaseChartWrapperLoading
        ref={containerRef}
        className={props.className}
        loadingComponentClassName={props.loadingComponentClassName}
        height={props.height}
        loadingMessage={props.loadingMessage}
      />
    );
  }

  // If not ready to render, show loading component (no hooks initialized)
  if (!isReadyToRender) {
    return (
      <BaseChartWrapperLoading
        ref={containerRef}
        className={props.className}
        loadingComponentClassName={props.loadingComponentClassName}
        height={props.height}
        loadingMessage={props.loadingMessage}
      />
    );
  }

  // Render chart content with all hooks
  return <BaseChartWrapperContent ref={containerRef} {...props} />;
}
