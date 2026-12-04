import { configureStore } from '@reduxjs/toolkit'
import { api } from './api'
import toastsReducer from './toastSlice'

export function makeStore() {
  return configureStore({
    reducer: {
      toasts: toastsReducer,
      [api.reducerPath]: api.reducer,
    },
    middleware: (getDefault) => getDefault().concat(api.middleware),
  })
}
