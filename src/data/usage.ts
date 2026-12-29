const buckets = ['input', 'output', 'cacheRead', 'cacheWrite', 'reasoning'] as const
type Tokens = Record<(typeof buckets)[number], number>

export type UsageRow = Tokens & {
  date: string
  client: string
  model: string
  usd: number | null
  requests: number | null
  unpriced: number | null
  aggregates?: number
}

export type UsageData = {
  source: 'Neko' | 'Tokscale'
  rows: UsageRow[]
}

function invalid(message = '用量明细不完整或格式有误，请重新导出。'): never {
  throw new Error(message)
}

function count(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    invalid('Token 或次数必须是非负整数，且不能超出可精确统计的范围。')
  }
  return value
}

function money(value: unknown): number {
  if (typeof value !== 'number' || !(value >= 0 && value <= Number.MAX_SAFE_INTEGER)) {
    invalid('用量金额无效，请检查导出文件。')
  }
  return value
}

export function calendarDay(value: unknown): string {
  if (
    typeof value !== 'string' ||
    !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value) ||
    !Number.isFinite(Date.parse(value)) ||
    new Date(value).toISOString().slice(0, 10) !== value
  ) {
    invalid('用量明细中存在无效日期。')
  }
  return value
}

function label(value: unknown): string {
  if (
    typeof value !== 'string' ||
    !value.trim() ||
    value.length > 160 ||
    /[\p{Cc}\p{Cf}\uFFFD]|^(?:[~.]?\/|[a-z]:[\\/])|[\\<>]/iu.test(value.trim())
  ) {
    invalid('客户端或模型名称无效，请检查导出文件。')
  }
  return value.trim()
}

function total(tokens: Tokens) {
  return count(buckets.reduce((sum, key) => sum + tokens[key], 0))
}

const nekoHeader =
  'date,client,model,requests,input,output,cache_read,cache_write,reasoning,total_tokens,estimated_usd,unpriced_requests'

// Neko emits one row per line. A quoted model can contain commas and doubled quotes.
function fields(line: string) {
  if (line.length > 4096) invalid()
  const field = /(?:"((?:[^"]|"")*)"|([^",]*))(?:,|$)/y
  const values: string[] = []
  while (field.lastIndex < line.length) {
    const match = field.exec(line)
    if (!match) invalid('CSV 的引号或列分隔有误。')
    values.push(match[1] === undefined ? match[2] : match[1].replaceAll('""', '"'))
  }
  if (line.endsWith(',')) values.push('')
  return values
}

function csvCount(value: string): number {
  if (!/^\d+$/.test(value)) invalid('Neko CSV 的数字格式有误。')
  return count(Number(value))
}

function* neko(raw: string): Generator<UsageRow> {
  let columns = 0
  let aggregateColumn = -1
  for (const [line] of raw.matchAll(/[^\r\n]+/g)) {
    const cells = fields(line)
    if (!columns) {
      if (cells.length < 12 || cells.slice(0, 12).join(',') !== nekoHeader) {
        invalid('请选择 Neko 导出的 CSV 或 Tokscale graph 导出的 JSON。')
      }
      columns = cells.length
      aggregateColumn = cells.indexOf('aggregate_records')
      continue
    }
    if (cells.length !== columns) invalid('Neko CSV 的列数有误。')
    const [requests, input, output, cacheRead, cacheWrite, reasoning, reported] = cells
      .slice(3, 10)
      .map(csvCount)
    const tokens = { input, output, cacheRead, cacheWrite, reasoning }
    if (total(tokens) !== reported) invalid('Neko 的 Token 总数与明细不一致。')
    const unpriced = csvCount(cells[11])
    const amount = cells[10]
    if (
      unpriced > requests ||
      requests > unpriced !== (amount !== '') ||
      (amount !== '' && !/^\d+(?:\.\d{1,9})?$/.test(amount))
    ) {
      invalid('Neko 的金额与缺价请求数不一致。')
    }
    yield {
      date: cells[0],
      client: cells[1],
      model: cells[2],
      ...tokens,
      requests,
      unpriced,
      usd: amount ? money(Number(amount)) : null,
      ...(aggregateColumn < 0 ? {} : { aggregates: csvCount(cells[aggregateColumn]) }),
    }
  }
}

function object(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) invalid()
  return value as Record<string, unknown>
}

function* tokscale(raw: string): Generator<UsageRow> {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    invalid('JSON 不完整或格式有误，请重新导出 Tokscale graph。')
  }
  const graph = object(parsed)
  if (!Array.isArray(graph.contributions)) invalid('请选择 Tokscale graph 导出的 JSON。')
  const dates = new Set<string>()
  let graphTokens = 0
  for (const item of graph.contributions) {
    const entry = object(item)
    const date = calendarDay(entry.date)
    if (dates.has(date)) invalid('Tokscale 文件中有重复日期。')
    dates.add(date)
    const totals = object(entry.totals)
    if (!Array.isArray(entry.clients)) invalid()
    if (totals.costIsComplete !== undefined && typeof totals.costIsComplete !== 'boolean') invalid()
    if (totals.cost !== undefined) money(totals.cost)
    if (totals.messages !== undefined) count(totals.messages)

    const sum: Tokens = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, reasoning: 0 }
    for (const item of entry.clients) {
      const row = object(item)
      const rawTokens = object(row.tokens)
      const tokens = {} as Tokens
      for (const key of buckets) {
        tokens[key] = count(rawTokens[key])
        sum[key] += tokens[key]
      }
      if (row.messages !== undefined) count(row.messages)
      // Tokscale omits costIsComplete on complete days. "mixed" can include unknowns.
      const kind = row.costProvenance == null ? null : object(row.costProvenance).kind
      const known =
        totals.costIsComplete !== false && (kind === 'providerReported' || kind === 'estimated')
      const cost = row.cost == null ? null : money(row.cost)
      yield {
        date,
        client: label(row.client),
        model: label(row.modelId),
        ...tokens,
        usd: known ? cost : null,
        requests: null,
        unpriced: null,
      }
    }
    const daily = total(sum)
    const breakdown = entry.tokenBreakdown === undefined ? null : object(entry.tokenBreakdown)
    if (
      daily !== count(totals.tokens) ||
      (breakdown && buckets.some((key) => sum[key] !== breakdown[key]))
    ) {
      invalid('Tokscale 的每日 Token 与客户端明细不一致。')
    }
    graphTokens += daily
  }
  if (graph.summary !== undefined && count(object(graph.summary).totalTokens) !== graphTokens) {
    invalid('Tokscale 的 Token 总数与每日明细不一致。')
  }
}

export function parseUsage(raw: string): UsageData {
  if (raw.length > 32 * 1024 * 1024) invalid('用量文件过大，请分年导出。')
  const text = raw.trim()
  const source = text.startsWith('{') ? 'Tokscale' : 'Neko'
  return validateUsage(source, source === 'Neko' ? neko(text) : tokscale(text))
}

// Rebuild rows explicitly. A collector may have more information than we may display.
function usageRow(value: unknown): UsageRow {
  const row = object(value)
  const requests = row.requests == null ? null : count(row.requests)
  const unpriced = row.unpriced == null ? null : count(row.unpriced)
  const usd = row.usd == null ? null : money(row.usd)
  if (
    unpriced !== null &&
    (requests === null || unpriced > requests || requests > unpriced !== (usd !== null))
  )
    invalid('金额与缺价请求数不一致。')
  return {
    date: calendarDay(row.date),
    client: label(row.client),
    model: label(row.model),
    input: count(row.input),
    output: count(row.output),
    cacheRead: count(row.cacheRead),
    cacheWrite: count(row.cacheWrite),
    reasoning: count(row.reasoning),
    requests,
    unpriced,
    usd,
    ...(row.aggregates == null ? {} : { aggregates: count(row.aggregates) }),
  }
}

export function validateUsage(source: UsageData['source'], input: Iterable<unknown>): UsageData {
  const rows: UsageRow[] = []
  const seen = new Set<string>()
  const names = new Map<string, Set<string>>()
  let tokens = 0
  let requests = 0
  let usd = 0
  for (const value of input) {
    if (rows.length >= 100_000) invalid('明细超过 10 万条，请分年导出。')
    const row = usageRow(value)
    const key = [row.date, row.client, row.model].join('\0')
    if (seen.has(key)) invalid('有同一天、同一客户端和模型的重复明细，请检查导出文件。')
    seen.add(key)
    const year = row.date.slice(0, 4)
    const labels = names.get(year) ?? new Set<string>()
    labels.add(`client:${row.client}`).add(`model:${row.model}`)
    if (labels.size > 1024) invalid('一年内工具和模型种类超过 1,024 种，请缩小导出范围。')
    names.set(year, labels)
    tokens = count(tokens + total(row))
    requests = count(requests + (row.requests ?? 0))
    usd = money(usd + (row.usd ?? 0))
    rows.push(row)
  }
  if (!rows.length) invalid('文件里没有可用的用量明细。')
  return { source, rows }
}
