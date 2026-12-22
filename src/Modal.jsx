import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'

export function Modal({ close, title, large = false, children }) {
  const ref = useRef(null)
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={close}
      className={large ? 'large' : ''}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="modal-body">
        <div className="panel-title">
          <b>{title}</b>
          <span className="flex" />
          <button aria-label="关闭" onClick={close}>
            <X />
          </button>
        </div>
        <div className="modal-inner">{children}</div>
      </div>
    </dialog>
  )
}
