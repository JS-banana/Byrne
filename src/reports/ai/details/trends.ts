import { type Group, type Metric, type Month, ranked } from '../../../report.ts'

// One scale for every row. The month maximum includes items outside the
// visible top six. A tie marks each leader rather than painting one over another.
export function trendTracks(groups: Group[], months: Month[], metric: Metric, maxima: number[]) {
  const high = Math.max(1, ...months.map((m) => maxima[m.month - 1]))
  return {
    high,
    rows: groups.map((group) => ({
      group,
      points: months.map(({ month }) => {
        const value = group.months[month - 1][metric]
        return {
          month,
          value,
          height: value / high,
          lead: value > 0 && value === maxima[month - 1],
        }
      }),
    })),
  }
}

// Keep the same marker for a series that appears in both rankings. A new
// entrant may use the color of a series that is out of view in this metric.
export function seriesMarks(groups: Group[], metric: Metric, limit: number) {
  const baseline = ranked(groups, 'days').slice(0, limit)
  const visible = ranked(groups, metric).slice(0, limit)
  const available = baseline
    .map((_, index) => index)
    .filter((index) => !visible.includes(baseline[index]))
  return visible.map((group) => {
    const index = baseline.indexOf(group)
    return index === -1 ? (available.shift() as number) : index
  })
}
