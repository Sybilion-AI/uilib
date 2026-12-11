import {
  FORECAST_COLORS_MAP,
  getForecastQuantileBandColor,
} from '#uilib/components/ui/ChartAreaInteractive/ChartLines';
import { Area } from 'recharts';

import type { QuantileBandConfig } from '../chartForecastVisualization.types';
import { lineCurve } from '../lineCurve';

export const DEFAULT_QUANTILE_BAND_COLOR = FORECAST_COLORS_MAP['#04ADC3'];

interface QuantileBandsProps {
  color?: string;
  hiddenBands?: Set<string>;
  quantileBandKey?: string;
  animate?: boolean;
  animationDuration: number;
  animationBegin: number;
  customBands: QuantileBandConfig[];
  showLegend?: boolean;
  /** Draw the bands as curves (default: straight between points). */
  smooth?: boolean;
  /**
   * Bands drawn across rows with no range: ones that come less often than the
   * rows and miss none of their own periods (see `chartCadence`).
   */
  spanningKeys?: ReadonlySet<string>;
}

/**
 * Renders quantile bands as Area components using array values
 * Each band uses [lower, upper] array format to fill between two values
 */
export function QuantileBands({
  color,
  hiddenBands = new Set(),
  quantileBandKey,
  animate = true,
  animationDuration,
  animationBegin,
  customBands,
  showLegend = true,
  smooth = false,
  spanningKeys,
}: QuantileBandsProps) {
  return (
    <>
      {customBands.map((band: QuantileBandConfig, index: number) => {
        if (hiddenBands.has(band.key)) return null;

        const fillColor =
          color || band.color || getForecastQuantileBandColor(index);

        return (
          <Area
            key={
              quantileBandKey
                ? `${quantileBandKey}-${index}`
                : `quantile-band-${index}`
            }
            type={lineCurve(smooth)}
            dataKey={band.key}
            name={band.name}
            stroke={band.strokeWidth ? fillColor : 'none'}
            strokeWidth={band.strokeWidth || 0}
            strokeDasharray={band.strokeDasharray}
            strokeOpacity={band.strokeOpacity}
            fill={fillColor}
            // fillOpacity={band.opacity}
            legendType={showLegend === false ? 'none' : undefined}
            tooltipType={band.showInTooltip === false ? 'none' : undefined}
            // A row with no range is a gap, unless the band comes less often
            // than the rows and misses none of its own periods.
            connectNulls={spanningKeys?.has(band.key) ?? false}
            dot={false}
            activeDot={false}
            isAnimationActive={animate}
            animationDuration={animationDuration}
            animationBegin={animationBegin}
            animationEasing="ease-out"
          />
        );
      })}
    </>
  );
}
