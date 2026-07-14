interface ProgressBarProps {
  value: number
  label: string
  tone?: 'green' | 'blue' | 'orange'
}

export function ProgressBar({ value, label, tone = 'green' }: ProgressBarProps) {
  const safeValue = Math.max(0, Math.min(100, value))
  return (
    <div className="progress-group">
      <div className="progress-heading">
        <span>{label}</span>
        <span>{Math.round(safeValue)}%</span>
      </div>
      <div
        className={`progress-track ${tone}`}
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(safeValue)}
      >
        <span style={{ width: `${safeValue}%` }} />
      </div>
    </div>
  )
}
