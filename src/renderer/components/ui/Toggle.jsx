export default function Toggle({ active, label, description, onToggle }) {
  return (
    <div className="toggle-row">
      <button
        className={`toggle-track${active ? ' active' : ''}`}
        type="button"
        onClick={onToggle}
        aria-pressed={active}
      >
        <span className="toggle-thumb" />
      </button>
      <div>
        <div className="toggle-label">{label}</div>
        {description && <div className="toggle-desc">{description}</div>}
      </div>
    </div>
  )
}
