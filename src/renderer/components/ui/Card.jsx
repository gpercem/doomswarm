export default function Card({ children, className = '' }) {
  return <div className={`ds-card ${className}`.trim()}>{children}</div>
}

export function CardHeader({ children }) {
  return <div className="ds-card-header">{children}</div>
}

export function CardBody({ children }) {
  return <div className="ds-card-body">{children}</div>
}

export function CardFooter({ children }) {
  return <div className="ds-card-footer">{children}</div>
}
