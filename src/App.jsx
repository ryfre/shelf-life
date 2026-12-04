import { useEffect } from 'react'
import { Link, NavLink, Route, Routes } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { useGetDashboardQuery, useGetMetaQuery, useResetDemoMutation } from './app/api'
import { dismissToast } from './app/toastSlice'
import { useRunAction } from './lib/useRunAction'
import DashboardPage from './pages/DashboardPage'
import FloorPage from './pages/FloorPage'
import ProductsPage from './pages/ProductsPage'
import ShrinkPage from './pages/ShrinkPage'

function Toasts() {
  const toasts = useSelector((s) => s.toasts)
  const dispatch = useDispatch()
  useEffect(() => {
    if (!toasts.length) return
    const timer = setTimeout(() => dispatch(dismissToast(toasts[0].id)), 3500)
    return () => clearTimeout(timer)
  }, [toasts, dispatch])
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast toast--${t.tone}`}>
          {t.message}
          <button type="button" aria-label="Dismiss" onClick={() => dispatch(dismissToast(t.id))}>
            ×
          </button>
        </div>
      ))}
    </div>
  )
}

function Header() {
  const { data } = useGetDashboardQuery()
  const count = data?.actions.length ?? 0
  return (
    <header className="site-header">
      <Link to="/" className="brand">
        <span className="brand__mark" aria-hidden="true">
          ◷
        </span>
        Shelf Life
      </Link>
      <nav aria-label="Main">
        <NavLink to="/" end>
          Dashboard
          {count > 0 && (
            <span className="count" aria-label={`${count} need action`}>
              {count}
            </span>
          )}
        </NavLink>
        <NavLink to="/floor">Floor</NavLink>
        <NavLink to="/products">Products</NavLink>
        <NavLink to="/shrink">Shrink</NavLink>
      </nav>
    </header>
  )
}

function Footer() {
  const { data: meta } = useGetMetaQuery()
  const [reset, { isLoading }] = useResetDemoMutation()
  const run = useRunAction()
  return (
    <footer className="site-footer">
      <p>
        Shelf Life is a portfolio project by{' '}
        <a href="https://github.com/ryfre" target="_blank" rel="noreferrer">
          Ryan Freimuth
        </a>
        . React + Redux Toolkit · Express · PostgreSQL ·{' '}
        <a href="https://github.com/ryfre/shelf-life" target="_blank" rel="noreferrer">
          Source on GitHub
        </a>
      </p>
      {meta?.allowDemoReset && (
        <button
          type="button"
          className="btn btn--ghost btn--sm"
          disabled={isLoading}
          onClick={() => {
            if (window.confirm('Reset all data to the demo set? Any changes you made will be lost.')) {
              run(reset(), 'Demo data reset')
            }
          }}
        >
          {isLoading ? 'Resetting…' : 'Reset demo data'}
        </button>
      )}
    </footer>
  )
}

export default function App() {
  return (
    <>
      <Header />
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/floor" element={<FloorPage />} />
        <Route path="/products" element={<ProductsPage />} />
        <Route path="/shrink" element={<ShrinkPage />} />
        <Route
          path="*"
          element={
            <main className="page">
              <p className="state">
                Page not found. <Link to="/">Back to the dashboard</Link>
              </p>
            </main>
          }
        />
      </Routes>
      <Footer />
      <Toasts />
    </>
  )
}
