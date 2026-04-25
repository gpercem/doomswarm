export default function Modal({ open, onClose, title, children, footer, className = '' }) {
  if (!open) return null

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className={`modal-box ${className}`.trim()} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>{title}</h3>
          <button className="modal-close" type="button" onClick={onClose}>
            &times;
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </div>
  )
}
