import type { PromptStats, Term } from './data/prompts.ts'

export function halfStats(stats: PromptStats, term: Term) {
  return [0, 6].map((first) => {
    const total = stats.months.slice(first, first + 6).reduce((a, b) => a + b)
    const count = term.months.slice(first, first + 6).reduce((a, b) => a + b)
    return { count, total, percent: total ? (count * 100) / total : null }
  })
}

// All words use the same denominator within a half. Avoid a change story on
// ties, one-month histories, or a tiny handful of inputs.
export function languageChange(stats: PromptStats) {
  const leaders: string[] = []
  for (const start of [0, 6]) {
    const span = stats.months.slice(start, start + 6)
    if (span.filter(Boolean).length < 2 || span.reduce((a, b) => a + b) < 20) return
    let leader = ''
    let best = 0
    for (const word of stats.words) {
      const count = word.months.slice(start, start + 6).reduce((a, b) => a + b)
      if (count > best) {
        best = count
        leader = word.text
      } else if (count === best) leader = ''
    }
    if (!leader || best < 3) return
    leaders.push(leader)
  }
  return leaders[0] !== leaders[1] ? leaders : undefined
}

export function monthlyScale(stats: PromptStats) {
  let peak = 0
  for (const term of [...stats.phrases, ...stats.words]) {
    term.months.forEach((count, i) => {
      if (stats.months[i]) peak = Math.max(peak, (100 * count) / stats.months[i])
    })
  }
  const step = peak <= 5 ? 1 : peak <= 20 ? 5 : 10
  return Math.max(step, Math.ceil(peak / step) * step)
}

export function visibleHistory(stats: PromptStats, hidden: string[]) {
  if (!hidden.length) return stats
  const show = (term: Term) =>
    !hidden.some((t) => term.text.toLowerCase().includes(t.toLowerCase()))
  return { ...stats, words: stats.words.filter(show), phrases: stats.phrases.filter(show) }
}
