import { useDispatch } from 'react-redux'
import { describeError } from '../app/api'
import { showToast } from '../app/toastSlice'

/** Run a mutation, show a toast, and report success. */
export function useRunAction() {
  const dispatch = useDispatch()
  return async (mutationPromise, successMessage) => {
    try {
      const result = await mutationPromise.unwrap()
      if (successMessage) dispatch(showToast(successMessage))
      return { ok: true, result }
    } catch (error) {
      const { message, fields } = describeError(error)
      if (!Object.keys(fields).length) dispatch(showToast(message, 'error'))
      return { ok: false, message, fields }
    }
  }
}
