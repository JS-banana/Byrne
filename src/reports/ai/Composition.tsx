import { type CSSProperties, useState } from 'react'
import { dollars, number, type Report, tokenKeys, tokenLabels } from '../../report.ts'
import { fraction, layers } from './composition.ts'

const categories = {
  input: ['var(--blue)', '#416af6', '模型新接收的指令和上下文'],
  output: ['var(--teal)', '#0eb3ac', '模型生成并返回的内容'],
  cacheRead: ['var(--violet)', '#8155ea', '模型从缓存中复用的上下文'],
  cacheWrite: ['var(--vermilion)', '#fa8543', '为后续请求保存的上下文'],
  reasoning: ['var(--rose)', '#e85083', '模型推理时使用的 Token'],
}

// A common footprint keeps the projected height of each front face linear.
// All colours are painted locally. No raster assets or offscreen renderer.
const lid =
  'M62 80 Q48 75 63 69 L244 5 Q255 1 269 5 L557 79 Q571 83 557 89 L377 153 Q364 158 349 154 Z'
const edge = 'M56 74 Q56 78 62 80 L349 154 Q364 158 377 153 L557 89 Q564 86 564 83'

function Plate({ height, index, topmost }: { height: number; index: number; topmost: boolean }) {
  const key = tokenKeys[index]
  const face = `${edge} v${height} q0 3 -7 6 l-180 64 q-13 5 -28 1 l-287 -74 q-6 -2 -6 -6 Z`
  return (
    <g className="mix-plate" data-layer={index} fill={categories[key][1]}>
      <defs>
        <clipPath id={`slice-${key}`}>
          <path d={face} />
        </clipPath>
      </defs>
      <path d={face} />
      <path d={face} fill="url(#mix-facet)" />
      <path d={face} fill="url(#mix-shade)" />
      <g clipPath={`url(#slice-${key})`}>
        <path d={lid} transform={`translate(0,${height})`} fill="#171868" opacity=".11" />
        <path d={face} fill="url(#mix-grid)" />
        <rect className="mix-glint" width="162" height="530" fill="url(#mix-flash)" />
        <path d={edge} stroke="#162568" strokeOpacity=".28" fill="none" strokeWidth="8" />
        <path
          d={edge}
          transform={`translate(0,${height})`}
          stroke="white"
          strokeOpacity=".52"
          fill="none"
          strokeWidth="5"
        />
      </g>
      <path d={lid} />
      <path d={lid} fill="url(#mix-surface)" />
      <path d={lid} fill="url(#mix-screen)" />
      {!topmost && (
        <g clipPath="url(#mix-lid)">
          <path
            d={lid}
            fill="#161c63"
            opacity=".44"
            transform="translate(10 -19)"
            filter="url(#mix-soft)"
          />
        </g>
      )}
      <path
        d={lid}
        transform="translate(14 3.6) scale(.955)"
        fill="none"
        stroke="white"
        strokeOpacity=".48"
        strokeWidth="1"
      />
      <path d={lid} fill="none" stroke="white" strokeOpacity=".86" strokeWidth="1.4" />
      <path
        d={edge}
        transform={`translate(0,${height})`}
        stroke="#141348"
        strokeOpacity=".24"
        strokeWidth=".9"
        fill="none"
      />
    </g>
  )
}

function Stack({
  breakdown,
  total,
  current,
  select,
  preview,
}: Pick<Report, 'breakdown' | 'total'> & {
  current: number
  select: (index: number) => void
  preview: (index?: number) => void
}) {
  const sheets = layers(breakdown, total)
  function targetIndex(target: EventTarget) {
    if (!(target instanceof Element)) return
    const layer = target.closest('[data-layer]')?.getAttribute('data-layer')
    return layer == null ? undefined : Number(layer)
  }
  return (
    <button
      type="button"
      className="mix-figure"
      aria-label={`切换用量类别，当前为${tokenLabels[current]}，占 ${fraction(breakdown[current], total)}`}
      onPointerMove={(event) => {
        if (event.pointerType === 'mouse') preview(targetIndex(event.target))
      }}
      onPointerLeave={() => preview()}
      onClick={(event) => {
        const index = targetIndex(event.target)
        if (index !== undefined) select(index)
        else if (event.detail === 0) select((current + 1) % tokenKeys.length)
      }}
    >
      <svg viewBox="0 0 620 572" aria-hidden="true">
        <defs>
          <clipPath id="mix-lid">
            <path d={lid} />
          </clipPath>
          <filter id="mix-soft" x="-25%" y="-40%" width="150%" height="180%">
            <feGaussianBlur stdDeviation="11" />
          </filter>
          <linearGradient id="mix-flash">
            <stop stopColor="white" stopOpacity="0" />
            <stop offset=".5" stopColor="white" stopOpacity=".52" />
            <stop offset="1" stopColor="white" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="mix-facet">
            <stop stopColor="#111650" stopOpacity=".4" />
            <stop offset=".022" stopColor="white" stopOpacity=".35" />
            <stop offset=".09" stopColor="white" stopOpacity=".07" />
            <stop offset=".25" stopColor="white" stopOpacity=".48" />
            <stop offset=".42" stopColor="white" stopOpacity=".07" />
            <stop offset=".565" stopColor="#0b1b72" stopOpacity=".2" />
            <stop offset=".594" stopColor="white" stopOpacity=".27" />
            <stop offset=".604" stopColor="white" stopOpacity=".58" />
            <stop offset=".62" stopColor="#12174f" stopOpacity=".27" />
            <stop offset=".9" stopColor="#111456" stopOpacity=".46" />
            <stop offset=".98" stopColor="#171551" stopOpacity=".16" />
            <stop offset="1" stopColor="white" stopOpacity=".46" />
          </linearGradient>
          <linearGradient id="mix-shade" x1="0" y1="0" x2=".1" y2="1">
            <stop stopColor="#31206d" stopOpacity=".32" />
            <stop offset=".52" stopColor="white" stopOpacity="0" />
            <stop offset="1" stopColor="white" stopOpacity=".24" />
          </linearGradient>
          <linearGradient id="mix-surface" x1=".12" y1="1" x2=".86" y2=".03">
            <stop stopColor="white" stopOpacity=".18" />
            <stop offset=".21" stopColor="white" stopOpacity=".46" />
            <stop offset=".46" stopColor="white" stopOpacity=".72" />
            <stop offset=".65" stopColor="white" stopOpacity=".48" />
            <stop offset="1" stopColor="white" stopOpacity=".18" />
          </linearGradient>
          <pattern
            id="mix-screen"
            width="15"
            height="9"
            patternUnits="userSpaceOnUse"
            patternTransform="matrix(1 .258 -1 .356 0 0)"
          >
            <path d="M0 9V0H15" stroke="#fff" opacity=".6" strokeWidth="1.1" fill="none" />
            <circle cx="1" cy="1" r="1.25" fill="white" opacity=".74" />
          </pattern>
          <pattern id="mix-grid" width="4.55" height="6" patternUnits="userSpaceOnUse">
            <path d="M0 0V6" stroke="white" strokeWidth="1.5" opacity=".44" />
            <path d="M1.4 0V6" stroke="#19265d" strokeWidth=".8" opacity=".33" />
          </pattern>
          <radialGradient id="mix-shadow">
            <stop stopColor="#324682" stopOpacity=".3" />
            <stop offset=".66" stopColor="#2542b5" stopOpacity=".10" />
            <stop offset="1" stopColor="#2542b5" stopOpacity="0" />
          </radialGradient>
        </defs>
        <ellipse cx="315" cy="478" rx="290" ry="88" fill="url(#mix-shadow)" />
        <path
          d={lid}
          transform="translate(9 394)"
          fill="#142067"
          opacity=".17"
          filter="url(#mix-soft)"
        />
        {sheets.map(({ top, index, height }) => (
          <g key={tokenKeys[index]} transform={`translate(0 ${top})`}>
            <g
              className="mix-lift"
              data-active={index === current}
              style={
                {
                  '--order': index,
                  '--move':
                    index === current ? '-24px,0px' : index < current ? '8px,-14px' : '8px,14px',
                } as CSSProperties
              }
            >
              <Plate index={index} height={height} topmost={index === sheets.at(-1)?.index} />
            </g>
          </g>
        ))}
      </svg>
    </button>
  )
}

export function Composition({ report }: { report: Report }) {
  const { total, breakdown, cost, partial } = report
  const highest = Math.max(...breakdown)
  const tied = breakdown.filter((n) => n === highest).length
  const [pick, setPick] = useState(breakdown.indexOf(highest))
  const [hover, setHover] = useState<number>()
  const current = hover ?? pick
  const label = tokenLabels[current]
  const [ink, , meaning] = categories[tokenKeys[current]]
  const value = breakdown[current]
  const share = fraction(value, total)
  return (
    <section
      id="composition"
      className="report-block mix"
      tabIndex={-1}
      aria-labelledby="mix-title"
    >
      <div className="mix-heading">
        <h2 className="folio" id="mix-title">
          用量构成
        </h2>
        <div className="mix-summary" style={{ '--tone': ink } as CSSProperties}>
          <div className="mix-readout" data-length={share.length} key={tokenKeys[current]}>
            <strong>
              {share.slice(0, -1)}
              <small>%</small>
            </strong>
            <span>{label}</span>
          </div>
          <p id="mix-definition">{meaning}</p>
        </div>
      </div>
      <Stack
        breakdown={breakdown}
        total={total}
        current={current}
        select={(i) => {
          setHover(undefined)
          setPick(i)
        }}
        preview={setHover}
      />
      <div
        className="mix-details"
        data-wide={number(highest).length > 12}
        style={{ '--digits': number(highest).length } as CSSProperties}
      >
        <fieldset className="mix-list" aria-label="用量构成">
          {tokenKeys.map((key, i) => (
            <button
              className="mix-row"
              type="button"
              key={key}
              aria-label={`${tokenLabels[i]}，${number(breakdown[i])} Tokens，${fraction(breakdown[i], total)}`}
              aria-pressed={pick === i}
              aria-describedby={current === i ? 'mix-definition' : undefined}
              data-current={current === i}
              onPointerEnter={(e) => {
                if (e.pointerType === 'mouse') setHover(i)
              }}
              onPointerLeave={() => setHover(undefined)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(undefined)}
              onClick={() => setPick(i)}
              style={
                { '--tone': categories[key][0], '--share': breakdown[i] / total } as CSSProperties
              }
            >
              <span className="mix-key">{tokenLabels[i]}</span>
              <i aria-hidden />
              <span>{number(breakdown[i])}</span>
              <b>{fraction(breakdown[i], total)}</b>
            </button>
          ))}
        </fieldset>
        <div className="mix-footer">
          <span>
            共 <b>{number(total)}</b> Tokens
          </span>
          <span>
            {cost === null ? (
              '缺少定价，无法估算费用'
            ) : (
              <>
                {partial ? '估算费用（部分）' : '估算费用'} <b>{dollars(cost)}</b>
              </>
            )}
          </span>
        </div>
        {tied > 1 && <p className="fine">{tied} 类用量并列最高</p>}
      </div>
    </section>
  )
}
