import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router-dom'
import { makeStore } from './app/store'
import App from './App'
import ProductModal from './components/ProductModal'
import { daysLeftLabel, formatMoney, parseMoney, percentChange } from './lib/format'

const batch = (over = {}) => ({
  id: 1,
  productName: 'Ground Beef 80/20, 3 lb',
  category: 'Beef',
  itemNumber: 'BF-1002',
  quantity: 8,
  sellBy: '2026-12-03',
  daysLeft: 0,
  markdownPct: 0,
  unitPriceCents: 1449,
  priceCents: 1449,
  valueCents: 11592,
  suggestion: { action: 'markdown', pct: 50, label: 'Sell-by today: mark down 50%' },
  ...over,
})

const dashboard = {
  today: '2026-12-03',
  counts: { batches: 2, units: 20, expired: 1, dueToday: 1, dueTomorrow: 0 },
  atRiskValueCents: 20000,
  inventoryValueCents: 50000,
  shrink: { thisWeekCents: 12000, lastWeekCents: 10000 },
  actions: [
    batch(),
    batch({ id: 2, productName: 'Atlantic Salmon Fillet', daysLeft: -1, suggestion: { action: 'pull', label: 'Past sell-by: pull' } }),
  ],
}

/** Fake the API by method + path. Returns the fetch mock so tests can inspect calls. */
function mockApi(routes) {
  const fn = vi.fn(async (req) => {
    const url = new URL(req.url)
    const key = `${req.method} ${url.pathname}`
    const handler = routes[key]
    if (!handler) return new Response(JSON.stringify({ error: `No mock for ${key}` }), { status: 500 })
    const body = req.method === 'GET' ? undefined : await req.clone().json().catch(() => undefined)
    const { status = 200, json } = handler(body)
    return new Response(JSON.stringify(json), { status, headers: { 'Content-Type': 'application/json' } })
  })
  vi.stubGlobal('fetch', fn)
  return fn
}

function renderApp(route = '/') {
  return render(
    <Provider store={makeStore()}>
      <MemoryRouter initialEntries={[route]}>
        <App />
      </MemoryRouter>
    </Provider>,
  )
}

describe('format helpers', () => {
  it('formats and parses money', () => {
    expect(formatMoney(123456)).toBe('$1,234.56')
    expect(parseMoney('$12.99')).toBe(1299)
    expect(Number.isNaN(parseMoney('abc'))).toBe(true)
  })
  it('labels days left in plain language', () => {
    expect(daysLeftLabel(-3)).toBe('3 days past')
    expect(daysLeftLabel(0)).toBe('Today')
    expect(daysLeftLabel(1)).toBe('Tomorrow')
  })
  it('computes week-over-week change', () => {
    expect(percentChange(120, 100)).toBe(20)
    expect(percentChange(50, 0)).toBeNull()
  })
})

describe('dashboard', () => {
  it('shows the summary and the action list', async () => {
    mockApi({
      'GET /api/dashboard': () => ({ json: dashboard }),
      'GET /api/meta': () => ({ json: { categories: ['Beef'], shrinkReasons: [], allowDemoReset: true } }),
    })
    renderApp('/')
    expect(await screen.findByRole('heading', { name: 'Today’s date check' })).toBeInTheDocument()
    expect(screen.getByText('$200.00')).toBeInTheDocument()
    expect(screen.getByText('▲ 20% vs. prior week')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Apply 50% off' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pull…' })).toBeInTheDocument()
  })

  it('applies the suggested markdown and refreshes', async () => {
    let marked = false
    const fetch = mockApi({
      'GET /api/dashboard': () => ({ json: marked ? { ...dashboard, actions: dashboard.actions.slice(1) } : dashboard }),
      'GET /api/meta': () => ({ json: { categories: ['Beef'], shrinkReasons: [], allowDemoReset: false } }),
      'POST /api/batches/1/markdown': (body) => {
        marked = true
        return { json: batch({ markdownPct: body.pct }) }
      },
    })
    renderApp('/')
    await userEvent.click(await screen.findByRole('button', { name: 'Apply 50% off' }))
    expect(await screen.findByText('Ground Beef 80/20, 3 lb marked down 50%')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Apply 50% off' })).not.toBeInTheDocument())
    const post = fetch.mock.calls.find(([req]) => req.method === 'POST')
    expect(await post[0].json()).toEqual({ pct: 50 })
  })

  it('shows a retry option when the API is down', async () => {
    mockApi({})
    renderApp('/')
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })
})

describe('product form', () => {
  it('shows server validation errors next to the fields', async () => {
    mockApi({
      'GET /api/meta': () => ({ json: { categories: ['Beef', 'Pork'], shrinkReasons: [], allowDemoReset: true } }),
      'POST /api/products': () => ({
        status: 409,
        json: { error: 'That item number is already in use.', details: { itemNumber: 'Already in use' } },
      }),
    })
    const onClose = vi.fn()
    render(
      <Provider store={makeStore()}>
        <ProductModal product={null} onClose={onClose} />
      </Provider>,
    )
    await userEvent.type(screen.getByLabelText('Name'), 'Flank Steak')
    await userEvent.type(screen.getByLabelText('Item number'), 'BF-1001')
    await userEvent.type(screen.getByLabelText('Price per package ($)'), '15.99')
    await userEvent.click(screen.getByRole('button', { name: 'Save product' }))
    expect(await screen.findByText('Already in use')).toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('catches a bad price before calling the API', async () => {
    const fetch = mockApi({ 'GET /api/meta': () => ({ json: { categories: ['Beef'], shrinkReasons: [] } }) })
    render(
      <Provider store={makeStore()}>
        <ProductModal product={null} onClose={() => {}} />
      </Provider>,
    )
    await userEvent.type(screen.getByLabelText('Price per package ($)'), 'twelve')
    await userEvent.click(screen.getByRole('button', { name: 'Save product' }))
    expect(screen.getByText('Enter a price like 12.99')).toBeInTheDocument()
    expect(fetch.mock.calls.some(([req]) => req.method === 'POST')).toBe(false)
  })
})
