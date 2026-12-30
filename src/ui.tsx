import { CaretLeftIcon, XIcon } from '@phosphor-icons/react'
import { type KeyboardEvent, type ReactNode, useId, useLayoutEffect, useRef, useState } from 'react'

// Focus can move without changing a selection or following an in-page link.
// Native buttons still handle Enter and Space, including after pointer input.
function moveFocus(event: KeyboardEvent<HTMLButtonElement>) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  const { key, currentTarget } = event
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(key)) return
  const group = currentTarget.parentElement
  if (!group) return
  const buttons = Array.from(
    group.querySelectorAll<HTMLButtonElement>(':scope > button[data-roving]:enabled'),
  )
  const index = buttons.indexOf(currentTarget)
  if (index < 0) return
  event.preventDefault()
  const next =
    key === 'Home'
      ? 0
      : key === 'End'
        ? buttons.length - 1
        : index + (key === 'ArrowRight' ? 1 : -1)
  buttons[next]?.focus()
}

export function useButtonRow(entry: string | number | undefined) {
  const [focused, setFocused] = useState<string | number>()
  return (id: string | number) => ({
    'data-roving': true,
    tabIndex: (focused ?? entry) === id ? 0 : -1,
    onFocusCapture: () => setFocused(id),
    onBlurCapture: () => setFocused(undefined),
    onKeyDownCapture: moveFocus,
  })
}

export function Sheet({
  title,
  onClose,
  children,
  wide = false,
  back,
  backLabel,
  closeLabel = '关闭',
}: {
  title: string
  onClose: () => void
  children: ReactNode
  wide?: boolean
  back?: () => void
  backLabel?: string
  closeLabel?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const backButton = useRef<HTMLButtonElement>(null)
  const nested = !!back
  const label = useId()
  useLayoutEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    dialog.showModal()
    return () => dialog.close()
  }, [])
  useLayoutEffect(() => {
    if (nested) backButton.current?.focus({ preventScroll: true })
  }, [nested])
  useLayoutEffect(() => {
    const content = body.current
    if (wide || !content) return
    // An overflowing method or ranking may consist entirely of static text.
    // Give it a keyboard scroll target only when there is more to read.
    const observer = new ResizeObserver(() => {
      if (content.scrollHeight > content.clientHeight) content.tabIndex = 0
      else content.removeAttribute('tabindex')
    })
    observer.observe(content)
    return () => observer.disconnect()
  }, [wide])
  return (
    <dialog
      ref={ref}
      aria-labelledby={label}
      className={wide ? 'wide' : ''}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || event.defaultPrevented || event.nativeEvent.isComposing)
          return
        event.preventDefault()
        if (back) back()
        else onClose()
      }}
      onCancel={(event) => {
        // Platform back gestures can dispatch a non-cancelable native close.
        event.preventDefault()
        if (back && event.cancelable) back()
        else onClose()
      }}
      onClick={(e) => {
        if (e.target !== e.currentTarget) return
        const box = e.currentTarget.getBoundingClientRect()
        if (
          e.clientX < box.left ||
          e.clientX > box.right ||
          e.clientY < box.top ||
          e.clientY > box.bottom
        )
          onClose()
      }}
    >
      <header className="sheet-head">
        {back && (
          <button
            ref={backButton}
            type="button"
            className="ghost sheet-back"
            onClick={back}
            aria-label={backLabel}
          >
            <CaretLeftIcon size={16} aria-hidden />
            返回设置
          </button>
        )}
        <h2 id={label}>{title}</h2>
        <button type="button" className="icon-btn" onClick={onClose} aria-label={closeLabel}>
          <XIcon size={22} aria-hidden />
        </button>
      </header>
      <div ref={body} className="dialog-body">
        {children}
      </div>
    </dialog>
  )
}

// Jump only on explicit requests. Keep all other sections and their selections mounted.
export function focusSection(id: string, readout?: string) {
  const section = document.getElementById(id)
  if (!section) return
  const target = (readout && document.getElementById(readout)) || section
  target.focus({ preventScroll: true })
  // A day may have many model rows. Keep its heading and first disclosure in view.
  const room = window.innerHeight - 40
  const anchor = section.offsetHeight <= room ? section : target
  anchor.scrollIntoView({
    block: anchor !== section && anchor.offsetHeight <= room ? 'center' : 'start',
    behavior:
      section.closest('[data-motion=off]') || matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'instant'
        : 'smooth',
  })
}
