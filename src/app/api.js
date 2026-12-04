import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react'

// Every write invalidates the data it changes, so the dashboard, floor list,
// products, and shrink report all stay in sync without manual refetching.
const ALL = ['Batch', 'Product', 'Dashboard', 'Shrink']

export const api = createApi({
  reducerPath: 'api',
  baseQuery: fetchBaseQuery({ baseUrl: `${globalThis.location?.origin ?? ''}/api` }),
  tagTypes: ALL,
  endpoints: (build) => ({
    getMeta: build.query({ query: () => '/meta' }),
    getDashboard: build.query({ query: () => '/dashboard', providesTags: ['Dashboard'] }),

    getBatches: build.query({
      query: ({ window = 'all', category = '' } = {}) => ({
        url: '/batches',
        params: category ? { window, category } : { window },
      }),
      providesTags: ['Batch'],
    }),
    addBatch: build.mutation({
      query: (body) => ({ url: '/batches', method: 'POST', body }),
      invalidatesTags: ['Batch', 'Product', 'Dashboard'],
    }),
    markdownBatch: build.mutation({
      query: ({ id, pct }) => ({ url: `/batches/${id}/markdown`, method: 'POST', body: { pct } }),
      invalidatesTags: ['Batch', 'Dashboard'],
    }),
    sellBatch: build.mutation({
      query: ({ id, quantity }) => ({ url: `/batches/${id}/sell`, method: 'POST', body: { quantity } }),
      invalidatesTags: ['Batch', 'Product', 'Dashboard'],
    }),
    pullBatch: build.mutation({
      query: ({ id, ...body }) => ({ url: `/batches/${id}/pull`, method: 'POST', body }),
      invalidatesTags: ALL,
    }),

    getProducts: build.query({ query: () => '/products', providesTags: ['Product'] }),
    saveProduct: build.mutation({
      query: ({ id, ...body }) =>
        id ? { url: `/products/${id}`, method: 'PUT', body } : { url: '/products', method: 'POST', body },
      invalidatesTags: ALL,
    }),
    deleteProduct: build.mutation({
      query: (id) => ({ url: `/products/${id}`, method: 'DELETE' }),
      invalidatesTags: ALL,
    }),

    getShrink: build.query({ query: (days = 30) => `/shrink?days=${days}`, providesTags: ['Shrink'] }),
    resetDemo: build.mutation({
      query: () => ({ url: '/demo/reset', method: 'POST' }),
      invalidatesTags: ALL,
    }),
  }),
})

export const {
  useGetMetaQuery,
  useGetDashboardQuery,
  useGetBatchesQuery,
  useAddBatchMutation,
  useMarkdownBatchMutation,
  useSellBatchMutation,
  usePullBatchMutation,
  useGetProductsQuery,
  useSaveProductMutation,
  useDeleteProductMutation,
  useGetShrinkQuery,
  useResetDemoMutation,
} = api

/** Pull a readable message and per-field errors out of an RTK Query error. */
export function describeError(error) {
  if (!error) return { message: '', fields: {} }
  if (error.status === 'FETCH_ERROR') return { message: 'Can’t reach the server. Check your connection.', fields: {} }
  return {
    message: error.data?.error || 'Something went wrong.',
    fields: error.data?.details || {},
  }
}
