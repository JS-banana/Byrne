import { useEffect, useState } from 'react'

export function useReportMotion() {
  const [playing, setPlaying] = useState<boolean>()

  useEffect(() => {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)')
    function sync() {
      setPlaying(!reduce.matches)
    }
    sync()
    reduce.addEventListener('change', sync)
    return () => reduce.removeEventListener('change', sync)
  }, [])

  useEffect(() => {
    if (playing === undefined) return
    const pending = new AbortController()
    // Content is visible even without an observer. Only the first encounter
    // gets an entrance, including when the reader jumps via a report link.
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting || !(entry.target instanceof HTMLElement)) continue
          const block = entry.target
          observer.unobserve(block)
          if (!playing) {
            block.dataset.entered = 'seen'
            continue
          }
          // The closing prints may still be rendering on a direct jump to the end.
          // Retire the selector once the first group really starts and settles.
          block.addEventListener(
            'animationstart',
            () => {
              const entrance = block.getAnimations({ subtree: true })
              Promise.allSettled(entrance.map((animation) => animation.finished)).then(() => {
                block.dataset.entered = 'seen'
              })
            },
            { once: true, signal: pending.signal },
          )
          block.dataset.entered = 'true'
        }
      },
      { rootMargin: `0px 0px -${Math.round(window.innerHeight * 0.22)}px 0px` },
    )
    for (const block of document.querySelectorAll<HTMLElement>('main[data-report] > section')) {
      if (!block.dataset.entered) observer.observe(block)
    }
    return () => {
      pending.abort()
      observer.disconnect()
      for (const block of document.querySelectorAll<HTMLElement>(
        'main[data-report] > section[data-entered="true"]',
      )) {
        block.dataset.entered = 'seen'
      }
    }
  }, [playing])
  return { playing, toggle: () => setPlaying(!playing) }
}

export type ReportMotion = ReturnType<typeof useReportMotion>
