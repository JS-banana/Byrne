import type { PromptStats, Term } from '../data/prompts.ts'
import { calendarDay } from '../data/usage.ts'

function check(condition: unknown): asserts condition {
  if (!condition) throw new Error('常用语摘要无效。')
}
function record(value: unknown) {
  check(value && typeof value === 'object' && !Array.isArray(value))
  return value as Record<string, unknown>
}

function counts(data: Record<string, unknown>, limits?: PromptStats): Omit<Term, 'text'> {
  const { inputs, days } = data
  check(typeof inputs === 'number' && Number.isSafeInteger(inputs) && inputs >= 2)
  check(typeof days === 'number' && Number.isInteger(days) && days >= 1 && days <= inputs)
  check(Array.isArray(data.months) && data.months.length === 12)
  const months = data.months.map((n: unknown, i: number) => {
    check(
      typeof n === 'number' &&
        Number.isSafeInteger(n) &&
        n >= 0 &&
        n <= (limits?.months[i] ?? inputs),
    )
    return n
  })
  check(months.reduce((sum, n) => sum + n, 0) === inputs)
  check(months.filter((n) => n > 0).length <= days && days <= (limits?.days ?? 366))
  return { inputs, days, months }
}

function terms(value: unknown, kind: 'phrases' | 'words', limits: PromptStats): Term[] {
  check(Array.isArray(value) && value.length <= 50)
  const seen = new Set<string>()
  return value.map((item) => {
    const term = record(item)
    const { text } = term
    const byKind =
      kind === 'phrases'
        ? /^\p{Script=Han}{2,10}？?$/u
        : /^(?:\p{Script=Han}{2,8}|[a-z]{2,18}|Next\.js|Node\.js|C#|C\+\+|CI\/CD)$/iu
    check(typeof text === 'string' && byKind.test(text) && !seen.has(text))
    seen.add(text)
    return { text, ...counts(term, limits) }
  })
}

// Copy only known aggregate fields, even on the client. No raw prompts, per-file
// metadata, IDs, session details or producer-specific extensions enter the UI.
export function parseTerms(value: unknown, year: number): PromptStats {
  const data = record(value)
  check(data.year === year && Array.isArray(data.sources))
  check(data.sources.length >= 1 && data.sources.length <= 2)
  const sources = data.sources.map((entry: unknown) => {
    check(entry === 'Claude Code' || entry === 'Codex CLI')
    return entry
  })
  check(new Set(sources).size === sources.length)
  const start = calendarDay(data.start)
  const end = calendarDay(data.end)
  check(start.startsWith(`${year}-`) && end.startsWith(`${year}-`) && start <= end)
  const stats: PromptStats = { year, sources, start, end, ...counts(data), words: [], phrases: [] }
  check(stats.days <= 1 + (Date.parse(end) - Date.parse(start)) / 86400000)
  const first = Number(start.slice(5, 7)) - 1
  const last = Number(end.slice(5, 7)) - 1
  check(stats.months[first] && stats.months[last])
  check(stats.months.every((n, i) => n === 0 || (i >= first && i <= last)))
  stats.words = terms(data.words, 'words', stats)
  stats.phrases = terms(data.phrases, 'phrases', stats)
  check(stats.words.length || stats.phrases.length)
  return stats
}
