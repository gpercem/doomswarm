export default function Tooltip({ label, shortcut, children }) {
  return (
    <span className="tooltip-wrapper">
      {children}
      <span className="tooltip-content">
        {label}
        {shortcut && <kbd className="tooltip-kbd">{shortcut}</kbd>}
      </span>
    </span>
  )
}
