import { useSearchParams } from 'react-router-dom'
import { useGetShrinkQuery } from '../app/api'
import { BarList, QueryState } from '../components/ui'
import { formatDate, formatMoney } from '../lib/format'

const REASON_LABELS = { expired: 'Past sell-by', damaged: 'Damaged', quality: 'Quality', other: 'Other' }

export default function ShrinkPage() {
  const [params, setParams] = useSearchParams()
  const days = Number(params.get('days')) || 30
  const { data, isLoading, error, refetch } = useGetShrinkQuery(days)
  const toRows = (list, labels = {}) => list.map((r) => ({ label: labels[r.label] || r.label, value: r.valueCents }))

  return (
    <main className="page">
      <div className="page__head">
        <div>
          <p className="eyebrow">Reports</p>
          <h1>Shrink report</h1>
        </div>
        <div className="tabs" role="tablist" aria-label="Period">
          {[7, 30, 90].map((d) => (
            <button
              key={d}
              type="button"
              role="tab"
              aria-selected={days === d}
              className={days === d ? 'tab is-active' : 'tab'}
              onClick={() => setParams(d === 30 ? {} : { days: String(d) })}
            >
              {d} days
            </button>
          ))}
        </div>
      </div>
      <QueryState isLoading={isLoading} error={error} onRetry={refetch}>
        {data && (
          <>
            <section className="stats">
              <div className="stat stat--alert">
                <span className="stat__label">Total shrink</span>
                <strong className="stat__value">{formatMoney(data.totalCents)}</strong>
                <span className="stat__note">since {formatDate(data.since)}</span>
              </div>
              <div className="stat">
                <span className="stat__label">Packages pulled</span>
                <strong className="stat__value">{data.totalUnits}</strong>
                <span className="stat__note">{formatMoney(data.totalCents / Math.max(1, data.days))} per day on average</span>
              </div>
              <div className="stat">
                <span className="stat__label">Biggest category</span>
                <strong className="stat__value">{data.byCategory[0]?.label ?? '—'}</strong>
                <span className="stat__note">
                  {data.byCategory[0] ? `${Math.round((data.byCategory[0].valueCents / data.totalCents) * 100)}% of shrink` : ''}
                </span>
              </div>
            </section>

            <div className="grid-2">
              <section className="panel">
                <h2>By category</h2>
                <BarList rows={toRows(data.byCategory)} format={formatMoney} />
              </section>
              <section className="panel">
                <h2>By reason</h2>
                <BarList rows={toRows(data.byReason, REASON_LABELS)} format={formatMoney} />
              </section>
            </div>

            <div className="grid-2">
              <section className="panel">
                <h2>Top 5 products</h2>
                <BarList rows={toRows(data.topProducts)} format={formatMoney} />
              </section>
              <section className="panel">
                <h2>Recent entries</h2>
                {data.recent.length === 0 ? (
                  <p className="muted">Nothing pulled in this period.</p>
                ) : (
                  <ul className="log">
                    {data.recent.map((r) => (
                      <li key={r.id}>
                        <span className="log__date">{formatDate(r.recordedOn)}</span>
                        <span className="log__what">
                          {r.quantity} × {r.productName}
                          <span className="sub">{REASON_LABELS[r.reason]}</span>
                        </span>
                        <strong>{formatMoney(r.valueCents)}</strong>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </>
        )}
      </QueryState>
    </main>
  )
}
