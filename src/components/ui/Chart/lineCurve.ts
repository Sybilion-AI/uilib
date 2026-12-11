/**
 * The Recharts curve for a chart's lines and areas: straight between points,
 * or with `smooth` a monotone curve (it never overshoots a point, but between
 * two points it still shows values nobody gave). A missing value is a gap
 * either way.
 */
export function lineCurve(smooth?: boolean): 'linear' | 'monotone' {
  return smooth ? 'monotone' : 'linear';
}
