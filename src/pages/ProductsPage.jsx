import { useState } from 'react'
import { useDeleteProductMutation, useGetProductsQuery } from '../app/api'
import ProductModal from '../components/ProductModal'
import { QueryState } from '../components/ui'
import { useRunAction } from '../lib/useRunAction'
import { formatMoney } from '../lib/format'

export default function ProductsPage() {
  const { data: products, isLoading, error, refetch } = useGetProductsQuery()
  const [remove] = useDeleteProductMutation()
  const run = useRunAction()
  const [editing, setEditing] = useState(null) // null = closed, {} = new, product = edit

  async function confirmDelete(p) {
    if (window.confirm(`Delete ${p.name}? Its batches and shrink history will be removed too.`)) {
      await run(remove(p.id), `Deleted ${p.name}`)
    }
  }

  return (
    <main className="page">
      <div className="page__head">
        <div>
          <p className="eyebrow">Catalog</p>
          <h1>Products</h1>
        </div>
        <button type="button" className="btn btn--primary" onClick={() => setEditing({})}>
          + New product
        </button>
      </div>
      <QueryState isLoading={isLoading} error={error} onRetry={refetch}>
        {products?.length === 0 ? (
          <p className="state">No products yet. Add your first one to start tracking.</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Category</th>
                  <th className="num">Shelf life</th>
                  <th className="num">Price</th>
                  <th className="num">On hand</th>
                  <th>
                    <span className="visually-hidden">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {products?.map((p) => (
                  <tr key={p.id}>
                    <td data-label="Product">
                      <strong>{p.name}</strong>
                      <span className="sub">{p.itemNumber}</span>
                    </td>
                    <td data-label="Category">{p.category}</td>
                    <td data-label="Shelf life" className="num">
                      {p.shelfLifeDays} {p.shelfLifeDays === 1 ? 'day' : 'days'}
                    </td>
                    <td data-label="Price" className="num">
                      {formatMoney(p.unitPriceCents)}
                    </td>
                    <td data-label="On hand" className="num">
                      {p.onHand}
                    </td>
                    <td className="row-actions">
                      <button type="button" className="btn btn--sm" onClick={() => setEditing(p)}>
                        Edit
                      </button>
                      <button type="button" className="btn btn--sm btn--danger-ghost" onClick={() => confirmDelete(p)}>
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </QueryState>
      {editing && <ProductModal product={editing.id ? editing : null} onClose={() => setEditing(null)} />}
    </main>
  )
}
