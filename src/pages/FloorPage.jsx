import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useGetBatchesQuery, useGetDashboardQuery, useGetMetaQuery } from '../app/api'
import BatchActionModal from '../components/BatchActionModal'
import ReceiveModal from '../components/ReceiveModal'
import { DaysBadge, QueryState } from '../components/ui'
import { formatDate, formatMoney } from '../lib/format'

const WINDOWS = [
  ['all', 'Everything'],
  ['expired', 'Past sell-by'],
  ['today', 'Due today'],
  ['soon', 'Next 3 days'],
]

export default function FloorPage() {
  const [params, setParams] = useSearchParams()
  const window = params.get('window') || 'all'
  const category = params.get('category') || ''
  const { data: meta } = useGetMetaQuery()
  const { data: dashboard } = useGetDashboardQuery()
  const { data: batches, isLoading, isFetching, error, refetch } = useGetBatchesQuery({ window, category })
  const [action, setAction] = useState(null)
  const [receiving, setReceiving] = useState(false)

  function setFilter(key, value) {
    const next = new URLSearchParams(params)
    if (value && value !== 'all') next.set(key, value)
    else next.delete(key)
    setParams(next)
  }

  return (
    <main className="page">
      <div className="page__head">
        <div>
          <p className="eyebrow">Inventory</p>
          <h1>On the floor</h1>
        </div>
        <button type="button" className="btn btn--primary" onClick={() => setReceiving(true)}>
          + Receive product
        </button>
      </div>

      <div className="toolbar">
        <div className="tabs" role="tablist" aria-label="Sell-by window">
          {WINDOWS.map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={window === value}
              className={window === value ? 'tab is-active' : 'tab'}
              onClick={() => setFilter('window', value)}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="select-inline">
          <span className="visually-hidden">Category</span>
          <select value={category} onChange={(e) => setFilter('category', e.target.value)} aria-label="Category">
            <option value="">All categories</option>
            {meta?.categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      </div>

      <QueryState isLoading={isLoading} error={error} onRetry={refetch}>
        {batches?.length === 0 ? (
          <p className="state">Nothing on the floor matches these filters.</p>
        ) : (
          <div className={`table-wrap${isFetching ? ' is-refreshing' : ''}`}>
            <table className="table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th className="num">Qty</th>
                  <th>Sell-by</th>
                  <th className="num">Price</th>
                  <th className="num">Value</th>
                  <th>Suggested</th>
                  <th>
                    <span className="visually-hidden">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {batches?.map((b) => (
                  <tr key={b.id} className={b.suggestion.action !== 'ok' ? 'row--flag' : ''}>
                    <td data-label="Product">
                      <strong>{b.productName}</strong>
                      <span className="sub">
                        {b.itemNumber} · {b.category}
                      </span>
                    </td>
                    <td data-label="Qty" className="num">
                      {b.quantity}
                    </td>
                    <td data-label="Sell-by">
                      <DaysBadge days={b.daysLeft} />
                      <span className="sub">{formatDate(b.sellBy)}</span>
                    </td>
                    <td data-label="Price" className="num">
                      {b.markdownPct > 0 ? (
                        <>
                          <s className="sub">{formatMoney(b.unitPriceCents)}</s> {formatMoney(b.priceCents)}
                          <span className="tag">−{b.markdownPct}%</span>
                        </>
                      ) : (
                        formatMoney(b.priceCents)
                      )}
                    </td>
                    <td data-label="Value" className="num">
                      {formatMoney(b.valueCents)}
                    </td>
                    <td data-label="Suggested" className={`tip tip--${b.suggestion.action}`}>
                      {b.suggestion.label}
                    </td>
                    <td className="row-actions">
                      <button type="button" className="btn btn--sm" onClick={() => setAction({ batch: b, mode: 'sell' })}>
                        Sell
                      </button>
                      <button type="button" className="btn btn--sm" onClick={() => setAction({ batch: b, mode: 'markdown' })}>
                        Mark down
                      </button>
                      <button
                        type="button"
                        className="btn btn--sm btn--danger-ghost"
                        onClick={() => setAction({ batch: b, mode: 'pull' })}
                      >
                        Pull
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </QueryState>

      {action && <BatchActionModal batch={action.batch} mode={action.mode} onClose={() => setAction(null)} />}
      {receiving && dashboard && <ReceiveModal today={dashboard.today} onClose={() => setReceiving(false)} />}
    </main>
  )
}
