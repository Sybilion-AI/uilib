import cn from 'classnames';
import { CSSProperties } from 'react';

import ChartS from '#uilib/components/ui/Chart/Chart.styl';
import type { ChartConfig } from '#uilib/components/ui/Chart/Chart.types';

export type TooltipRow = {
  dataKey?: unknown;
  name?: unknown;
  value?: unknown;
  color?: string;
};

const isNumber = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v);

/**
 * Tooltip rows in series order, showing real zeros, and colouring each row
 * from the chart config (an area's own colour is its white stack stroke).
 * With `source` (the hovered row as given) and `layerKeys` (the drawn
 * layers, bottom first), the layer rows come from the source: a row whose
 * stack is not drawn, because a layer has no value, still lists the layer
 * values it has. A layer with no value is left out, never shown as 0.
 */
export function StackedTooltip({
  active,
  payload,
  label,
  source,
  layerKeys,
  config,
  valueFormatter,
  labelFormatter,
}: {
  active?: boolean;
  payload?: ReadonlyArray<TooltipRow>;
  label?: unknown;
  source?: Readonly<Record<string, unknown>>;
  layerKeys?: readonly string[];
  config: ChartConfig;
  valueFormatter?: (value: number) => string;
  labelFormatter?: (value: string | number) => string;
}) {
  const drawn = (payload ?? []).filter(row => isNumber(row.value));
  const fromSource = source && layerKeys;
  const layers = new Set(fromSource ? layerKeys : []);
  const rows: TooltipRow[] = fromSource
    ? [
        ...layerKeys
          .filter(key => isNumber(source[key]))
          .map(key => ({ dataKey: key, name: key, value: source[key] })),
        ...drawn.filter(row => !layers.has(String(row.dataKey ?? row.name))),
      ]
    : drawn;
  if (!active || rows.length === 0) return null;
  const x = typeof label === 'number' || typeof label === 'string' ? label : '';
  return (
    <div className={ChartS.tooltipContainer}>
      <div className="font-medium">
        {labelFormatter ? labelFormatter(x) : String(x)}
      </div>
      <div className={ChartS.tooltipContentGrid}>
        {rows.map(row => {
          const key = String(row.dataKey ?? row.name);
          const value = row.value as number;
          return (
            <div key={key} className={cn(ChartS.tooltipItem, 'items-center')}>
              <div
                className={cn(ChartS.tooltipIndicator, ChartS['indicator-dot'])}
                style={
                  {
                    '--color-bg': config[key]?.color ?? row.color,
                    '--color-border': config[key]?.color ?? row.color,
                  } as CSSProperties
                }
              />
              <div className={cn(ChartS.tooltipContent, 'items-center')}>
                <span
                  className={cn(
                    'text-muted-foreground',
                    ChartS.tooltipLabelText,
                  )}
                >
                  {config[key]?.label ?? String(row.name ?? key)}
                </span>
                <span className={ChartS.tooltipValue}>
                  {valueFormatter
                    ? valueFormatter(value)
                    : value.toLocaleString(undefined, {
                        maximumFractionDigits: 2,
                      })}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
