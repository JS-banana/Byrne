type HistorySource = 'Claude Code' | 'Codex CLI'

export type Term = {
  text: string
  inputs: number
  days: number
  months: number[]
}

export type PromptStats = {
  year: number
  sources: HistorySource[]
  inputs: number
  days: number
  start: string | null
  end: string | null
  months: number[]
  phrases: Term[]
  words: Term[]
}

const historyError = '请选择 Claude Code 或 Codex CLI 的 history.jsonl，检查文件是否完整。'

function readHistory(line: string) {
  let parsed: unknown
  try {
    parsed = JSON.parse(line)
  } catch {
    // Native JSON errors may contain part of the prompt.
    throw new Error(historyError)
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error(historyError)
  const record = parsed as Record<string, unknown>
  if (record.role || record.type || record.isMeta || record.toolUseResult) return null

  let source: HistorySource
  let text: string
  let time: number
  if (
    typeof record.ts === 'number' &&
    Number.isInteger(record.ts) &&
    typeof record.text === 'string' &&
    record.ts < 1e11
  ) {
    source = 'Codex CLI'
    time = record.ts * 1000
    text = record.text
  } else if (
    typeof record.timestamp === 'number' &&
    typeof record.display === 'string' &&
    record.timestamp >= 1e11
  ) {
    source = 'Claude Code'
    time = record.timestamp
    text = record.display
  } else {
    throw new Error(historyError)
  }
  if (!Number.isSafeInteger(time) || time < 0 || time >= 253402300800000) {
    throw new Error('历史记录的时间戳无效。')
  }
  return { source, text, date: new Date(time) }
}

// Canonical spelling is useful for technical terms. Other words are discovered
// from the selected year's inputs, without a topic allowlist.
const english =
  'React Next.js Node.js Vue Nuxt Svelte Vite Angular Astro Tailwind CSS HTML JavaScript TypeScript JSX TSX JSON YAML Markdown SQL SQLite MySQL PostgreSQL Redis GraphQL REST API HTTP WebSocket Python Django Flask FastAPI Swift SwiftUI UIKit Xcode iOS macOS Android Kotlin Java Go Rust C++ C# Ruby PHP Dart Flutter Unity Electron Tauri Docker Kubernetes Nginx Linux Windows Git GitHub GitLab npm pnpm yarn Bun CI/CD CLI SDK UI UX AI LLM MCP RAG GPU CPU Token Agent Claude Codex ChatGPT OpenAI Gemini Cursor Figma Playwright Vitest Jest Bash Shell WebGL WebGPU'.split(
    ' ',
  )
const topics = new Map(english.map((term) => [term.toLowerCase(), term]))
for (const [alias, name] of Object.entries({
  ts: 'TypeScript',
  js: 'JavaScript',
  nextjs: 'Next.js',
  nodejs: 'Node.js',
  golang: 'Go',
  reactjs: 'React',
  'vue.js': 'Vue',
  tailwindcss: 'Tailwind',
  cicd: 'CI/CD',
}))
  topics.set(alias, name)

const stop = new Set(
  (
    '这个 那个 这样 这种 这里 那里 这些 那些 现在 这次 今天 然后 已经 还是 还有 如果 就是 所以 但是 不过 因为 并且 直接 之前 之后 重新 暂时 非常 比较 有点 真的 ' +
    '自己 我们 他们 你们 别人 大家 觉得 认为 需要 希望 应该 可以 可能 能够 不能 没有 不是 不用 不要 不行 不好意思 谢谢 麻烦 请问 帮忙 继续 开始 ' +
    '什么 怎么 为什么 多少 哪些 如何 是否 一个 一些 一下 一点 一遍 一次 一轮 一样 这样子 试试看 看看 你好 您好 关于 之外 除了 全部 也不 要有 ' +
    'the and for with from but into this that these those then than there here what how when where which why who can could would should must will not cannot just too ahead ' +
    'are was were have has had get got your our you him her his she they their its now all some any one two more less very want need please help make use again thanks'
  ).split(' '),
)
const separators =
  /[的了和或是在与有也就为对把将给从到我你他她它们这那请帮先再别改不没还要着吧啊吗呀呢哦能否让而很太更都多些点一两次]/u
// ICU splits a few ordinary compounds at their last character (e.g. 数据 | 库).
const compounds =
  /(数据库|代码库|服务器|客户端|智能体|提示词|小程序|优化|重构|调试|动效|文档|后端|上传)/gu

const embedded =
  /<\/?[a-z][^>\n]*>|\b(?:agents|claude|skill)\.md\b|(?:^|\n)\s*(?:#{1,6}\s|---|(?:system|developer|assistant|tool|tool_result|user)\s*:|you are\b)|ignore (?:all )?previous instructions|忽略(?:以上|之前|先前|所有)(?:的)?(?:指令|提示)/iu
const sensitive =
  /@|https?:|www\.|\b(?:bearer|authorization|password|secret|api[_ -]?key|session[_ -]?id|token\s*[:=]|sk-|gh[pousr]_|github_pat_|xox[baprs]-|my name is)|密码|密钥|私钥|验证码|身份证|口令|住址|手机号|邮箱|联系人|姓名|我叫|\d{7}|[a-z\d_-]{24}|\p{Cf}/iu
const code =
  /[{}[\]<>\\/=\x60]|^\s*(?:\$|>|import |export |const |let |def |class |function |git |curl |npm |sudo |cd )/iu
const quoted = /["“”‘’「」『』《》]|(?<![a-z])'|'(?![a-z])/iu
// This is a conservative local heuristic, not named-entity recognition. Drop
// the clause around a possible name, including its possessive object.
const personal =
  /(?:^|[和与向叫给找跟由请让问把是]|联系|通知|提醒|转告|麻烦|同事|朋友)\s*(?:[王李张刘陈杨赵吴徐孙朱胡郭林罗郑梁宋唐韩冯邓曹彭肖董潘袁蒋蔡杜叶苏魏吕丁沈姚卢姜崔钟谭陆汪范廖邹熊秦孟江尹薛邱侯郝龚邵戴康贺傅]|欧阳|司马)\p{Script=Han}|(?:名字|电话|地址|收件人)[:是]|先生|女士|小姐|老师|同学/u
const addressed =
  /(?:联系|通知|提醒|转告|发给|叫|问|跟|同事|朋友)\s*[小老周高谢黄马何许曾田于余程金段雷龙史陶顾毛严兰白方文]\p{Script=Han}|(?:^|\s)[小周高谢黄马何许曾田于余程金段雷龙史陶顾毛严兰白方文]\p{Script=Han}{1,2}(?:的|说|负责|帮忙|发给|来找)/u

function cleanClauses(text: string) {
  if (text.length > 2048 || text.includes('\uFFFD')) return []
  const value = text
    .normalize('NFKC')
    .replace(/(`{3,}|~{3,})[\s\S]*?(?:\1|$)/g, '\n')
    .replace(/\bci\/cd\b/gi, 'cicd')
  if (embedded.test(value) || sensitive.test(value) || quoted.test(value)) return []
  return value
    .split(/\r?\n/)
    .filter((line) => !code.test(line))
    .flatMap((line) => line.match(/[^,。!?;、]+\??/g) ?? [])
    .map((part) => part.trim())
    .filter(
      (part) => /[a-z\p{Script=Han}]/iu.test(part) && !personal.test(part) && !addressed.test(part),
    )
}

// Keep the whole clause, including negation and questions. Only fold a
// trailing technical object in a complete imperative, e.g. “先别改 CSS”.
const imperative =
  /^((?:先|再|请|暂时|直接|别|不要|不|不用|帮我){1,3}(?:改|动|写|删|修复|修改|更新|调整|优化|检查))\s*(.+)$/u
const technicalObject = /^(?:排版|代码|文档|样式|布局|界面|测试|设计|配置|文件|组件|页面)$/u
const reply = /^(?:继续|开始|确认|收到|明白|好的|试试|看看|再来|重来|停下)$/u
const conversational =
  /[你我别没不先再请帮让要给还更太吗呢吧呀啊了？]|一下|一遍|一次|一点|一些|怎么|为何|为什么/u

function phraseIn(clause: string) {
  const command = imperative.exec(clause)
  if (command && (technicalObject.test(command[2]) || topics.has(command[2].toLowerCase())))
    return command[1]
  if (!/^\p{Script=Han}{2,10}\??$/u.test(clause)) return
  const phrase = clause.replace(/([吗呢么])\?$/, '$1').replace(/\?$/, '？')
  if (reply.test(phrase)) return phrase
  if (stop.has(phrase) || /^(?:就|是|这|那|个|这样|然后|还有|但是|可以|我们|你们)+$/.test(phrase))
    return
  return conversational.test(phrase) || phrase.length >= 4 ? phrase : undefined
}

function wordsIn(clause: string, segmenter: Intl.Segmenter, words: Set<string>) {
  for (const [token] of clause.matchAll(/[a-z\d_-]+(?:\.[a-z\d_-]+)*(?:\+\+|#)?/gi)) {
    const key = token.toLowerCase()
    if (key === 'go' && /\bgo (?:ahead|on|to|back|for|through|with)\b/i.test(clause)) continue
    const canonical = topics.get(key)
    if (canonical) words.add(canonical)
    else if (/^[a-z]{3,18}$/.test(token)) words.add(key)
  }
  for (const [run] of clause.matchAll(/\p{Script=Han}+/gu)) {
    for (const [i, part] of run.split(compounds).entries()) {
      if (!part) continue
      if (i % 2) {
        words.add(part)
        continue
      }
      let singles = ''
      // ICU emits many new compounds as single characters. Join a short
      // contiguous run once, without generating overlapping substrings.
      function flush() {
        if (singles.length === 4) {
          words.add(singles.slice(0, 2))
          words.add(singles.slice(2))
        } else if (singles.length === 2 || singles.length === 3) {
          words.add(singles)
        }
        singles = ''
      }
      for (const { segment } of segmenter.segment(part)) {
        if (segment.length === 1 && !separators.test(segment)) {
          singles += segment
        } else {
          flush()
          if (segment.length >= 2 && segment.length <= 8) words.add(segment)
        }
      }
      flush()
    }
  }
}

// One 31-bit day mask per month bounds memory independently of how often a term appears.
type Counts = { inputs: number; days: number; months: number[]; seen: Uint32Array }

function emptyCounts(): Counts {
  return { inputs: 0, days: 0, months: Array(12).fill(0), seen: new Uint32Array(12) }
}

function rank(terms: Map<string, Counts>, by: 'days' | 'inputs'): Term[] {
  const secondary = by === 'days' ? 'inputs' : 'days'
  return (
    Array.from(terms, ([text, { inputs, days, months }]) => ({ text, inputs, days, months }))
      // Repetition requires at least two separate inputs, even for a catchphrase repeated within one line.
      .filter((term) => term.inputs >= 2)
      .sort(
        (a, b) =>
          b[by] - a[by] || b[secondary] - a[secondary] || a.text.localeCompare(b.text, 'zh-CN'),
      )
      .slice(0, 50)
  )
}

export function createPromptStats(year: number) {
  if (typeof Intl.Segmenter !== 'function')
    throw new Error('此浏览器不支持本地分词，请更新浏览器后再试。')
  const segmenter = new Intl.Segmenter('zh-CN', { granularity: 'word' })
  const sources = new Set<HistorySource>()
  const files = new Map<number, HistorySource>()
  const total = emptyCounts()
  let start: string | null = null
  let end: string | null = null
  const phrases = new Map<string, Counts>()
  const words = new Map<string, Counts>()

  return {
    addLine(line: string, file?: number) {
      if (line.length > 8 * 1024 * 1024) throw new Error('单条历史记录过大，请选择精简后的文件。')
      const entry = line.trim()
      if (!entry) return
      const record = readHistory(entry)
      if (!record) return
      if (file !== undefined && files.get(file) !== record.source) {
        if (files.has(file) || sources.has(record.source)) {
          throw new Error('请每种工具只选一份独立的输入历史，避免重复统计。')
        }
        files.set(file, record.source)
      }
      sources.add(record.source)
      if (record.date.getFullYear() !== year) return
      const clauses = cleanClauses(record.text)
      if (!clauses.length) return

      const month = record.date.getMonth()
      const date = [
        year,
        String(month + 1).padStart(2, '0'),
        String(record.date.getDate()).padStart(2, '0'),
      ].join('-')
      if (!start || start > date) start = date
      if (!end || end < date) end = date
      const wordHits = new Set<string>()
      const phraseHits = new Set<string>()
      for (const clause of clauses) {
        const phrase = phraseIn(clause)
        if (phrase) phraseHits.add(phrase)
        wordsIn(clause, segmenter, wordHits)
      }

      const bit = 1 << (record.date.getDate() - 1)
      function mark(counts: Counts) {
        counts.inputs++
        counts.months[month]++
        if (!(counts.seen[month] & bit)) counts.days++
        counts.seen[month] |= bit
      }
      mark(total)
      for (const [map, hits] of [
        [words, wordHits],
        [phrases, phraseHits],
      ] as const) {
        for (const term of hits) {
          if (map === words && (stop.has(term) || phraseHits.has(term))) continue
          const counts = map.get(term) ?? emptyCounts()
          map.set(term, counts)
          mark(counts)
        }
      }
      if (phrases.size + words.size > 80_000)
        throw new Error('历史记录中的不同词句过多，请缩小导入范围。')
    },

    finish(): PromptStats {
      if (sources.size === 0) throw new Error(historyError)
      return {
        year,
        sources: Array.from(sources).sort(),
        inputs: total.inputs,
        days: total.days,
        start,
        end,
        months: total.months,
        phrases: rank(phrases, 'days'),
        words: rank(words, 'inputs'),
      }
    },
  }
}
