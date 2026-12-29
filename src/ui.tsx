import { XIcon } from '@phosphor-icons/react'
import { type ReactNode, useId, useLayoutEffect, useRef } from 'react'

export function Sheet({
  title,
  onClose,
  children,
  wide = false,
}: {
  title: string
  onClose: () => void
  children: ReactNode
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const label = useId()
  useLayoutEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: Native dialog handles Esc through onCancel and has a close button.
    <dialog
      ref={ref}
      aria-labelledby={label}
      className={wide ? 'wide' : ''}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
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
        <h2 id={label}>{title}</h2>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="关闭">
          <XIcon size={22} />
        </button>
      </header>
      <div className="dialog-body">{children}</div>
    </dialog>
  )
}

// Jump only on explicit requests. Keep all other sections and their selections mounted.
export function focusSection(id: string, readout?: string) {
  const section = document.getElementById(id)
  if (!section) return
  section.focus({ preventScroll: true })
  const target =
    readout && section.offsetHeight > window.innerHeight - 40
      ? document.getElementById(readout)
      : null
  ;(target ?? section).scrollIntoView({
    block: target ? 'center' : 'start',
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
  })
}
