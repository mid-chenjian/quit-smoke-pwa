interface StatCardProps {
  label: string
  value: string
  tone?: 'green' | 'blue' | 'orange' | 'purple'
  detail?: string
}

export function StatCard({ label, value, tone = 'green', detail }: StatCardProps) {
  return (
    <article className={`stat-card ${tone}`}>
      <p className="stat-label">{label}</p>
      <p className="stat-value">{value}</p>
      {detail ? <p className="stat-detail">{detail}</p> : null}
    </article>
  )
}
