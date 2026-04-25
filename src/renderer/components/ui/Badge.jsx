export default function Badge({ variant = 'neutral', dot = false, children }) {
  return (
    <span className={`badge badge-${variant}`}>
      {dot && <span className="badge-dot" />}
      {children}
    </span>
  )
}

export function CountBadge({ children, style }) {
  return (
    <span className="badge-count" style={style}>
      {children}
    </span>
  )
}
