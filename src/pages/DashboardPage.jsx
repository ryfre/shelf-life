import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useGetDashboardQuery, useMarkdownBatchMutation } from '../app/api'
import BatchActionModal from '../components/BatchActionModal'
import { DaysBadge, QueryState } from '../components/ui'
import { useRunAction } from '../lib/useRunAction'
import { formatDate, formatMoney, percentChange } from '../lib/format'

function Stat({ label, value, note, tone }) {
  return (
    <div className={`stat${tone ? ` stat--${tone}` : ''}`}>
      <span className="stat__label">{label}</span>
      <strong className="stat__value">{value}</strong>
      {note && <span className="stat__note">{note}</span>}
    </div>
  )
}

export default function DashboardPage() {
  const { data, isLoading, error, refetch } = useGetDashboardQuery()
  const [markdown] = useMarkdownBatchMutation()
  const run = useRunAction()
  const [pulling, setPulling] = useState(null)

  return (
    <main className="page">
      <QueryState isLoading={isLoading} error={error} onRetry={refetch}>
        {data && (
          <>
            <div className="page__head">
              <div>
                <p className="eyebrow">{formatDate(data.today)}</p>
                <h1>Today’s date check</h1>
              </div>
              <Link to="/floor" className="btn">
                View the floor →
              </Link>
            </div>

            <section className="stats" aria-label="Summary">
              <Stat
                label="Needs action"
                value={data.actions.length}
                note={`${data.counts.expired} past sell-by · ${data.counts.dueToday} due today`}
                tone={data.actions.length ? 'alert' : 'ok'}
              />
              <Stat label="Value at risk" value={formatMoney(data.atRiskValueCents)} note="Expired, today & tomorrow" tone="warn" />
              <Stat
                label="On the floor"
                value={data.counts.units.toLocaleString()}
                note={`${data.counts.batches} batches · ${formatMoney(data.inventoryValueCents)}`}
              />
              <ShrinkStat shrink={data.shrink} />
            </section>

            <section className="panel">
              <div className="panel__head">
                <h2>Action list</h2>
                <span className="muted">Pull anything past sell-by, 50% off on the date, 30% off the day before</span>
              </div>
              {data.actions.length === 0 ? (
                <p className="state">All caught up. Nothing needs to be marked down or pulled. 🎉</p>
              ) : (
                <ul className="actions">
                  {data.actions.map((b) => (
                    <li key={b.id} className="action-row">
                      <div className="action-row__main">
                        <strong>{b.productName}</strong>
                        <span className="muted">
                          {b.quantity} pkg · {b.category} · {formatMoney(b.valueCents)}
                        </span>
                      </div>
                      <DaysBadge days={b.daysLeft} />
                      <span className="action-row__tip">{b.suggestion.label}</span>
                      {b.suggestion.action === 'markdown' ? (
                        <button
                          type="button"
                          className="btn btn--primary btn--sm"
                          onClick={() =>
                            run(markdown({ id: b.id, pct: b.suggestion.pct }), `${b.productName} marked down ${b.suggestion.pct}%`)
                          }
                        >
                          Apply {b.suggestion.pct}% off
                        </button>
                      ) : (
                        <button type="button" className="btn btn--danger btn--sm" onClick={() => setPulling(b)}>
                          Pull…
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </QueryState>
      {pulling && <BatchActionModal batch={pulling} mode="pull" onClose={() => setPulling(null)} />}
    </main>
  )
}

function ShrinkStat({ shrink }) {
  const change = percentChange(shrink.thisWeekCents, shrink.lastWeekCents)
  const note =
    change === null ? 'Last 7 days' : `${change > 0 ? '▲' : change < 0 ? '▼' : '●'} ${Math.abs(change)}% vs. prior week`
  return (
    <Link to="/shrink" className="stat-link">
      <Stat label="Shrink this week" value={formatMoney(shrink.thisWeekCents)} note={note} tone={change > 0 ? 'alert' : 'ok'} />
    </Link>
  )
}
