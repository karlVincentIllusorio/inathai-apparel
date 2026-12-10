export const TOKEN_STORAGE_KEY = 'inathai_token'
export const USER_STORAGE_KEY = 'inathai_user'
const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '') || '/api'

export class ApiError extends Error {
  constructor({
    status = 500,
    error = 'ERROR',
    code = 'REQUEST_FAILED',
    message = 'Something went wrong while contacting the server.',
    guidance = '',
    fieldErrors = null,
    timestamp = null,
  } = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.error = error
    this.code = code
    this.message = message
    this.guidance = guidance || ''
    this.fieldErrors = fieldErrors && typeof fieldErrors === 'object' ? fieldErrors : null
    this.timestamp = timestamp
    this.isDenied = error === 'DENIED' || status === 400 || status === 403 || status === 409 || status === 422
  }
}

export function getStoredToken() {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY) || ''
  } catch {
    return ''
  }
}

export function setStoredToken(token) {
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token)
    } else {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY)
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export function clearStoredToken() {
  try {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY)
    window.localStorage.removeItem(USER_STORAGE_KEY)
  } catch {
    // Ignore storage errors
  }
}

function buildQueryString(params) {
  if (!params || typeof params !== 'object') return ''
  const search = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return
    search.append(key, String(value))
  })
  const str = search.toString()
  return str ? `?${str}` : ''
}

export async function apiRequest(path, { method = 'GET', body, query, headers = {}, signal } = {}) {
  const token = getStoredToken()
  const requestHeaders = {
    Accept: 'application/json',
    ...headers,
  }

  if (body !== undefined && !(body instanceof FormData)) {
    requestHeaders['Content-Type'] = 'application/json'
  }
  if (token) {
    requestHeaders.Authorization = `Bearer ${token}`
  }

  const url = `${API_BASE}${path}${buildQueryString(query)}`
  let response
  try {
    response = await fetch(url, {
      method,
      headers: requestHeaders,
      body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
      signal,
    })
  } catch (networkErr) {
    if (networkErr?.name === 'AbortError') {
      throw networkErr
    }
    throw new ApiError({
      status: 0,
      error: 'NETWORK_ERROR',
      code: 'SERVER_UNREACHABLE',
      message: 'Unable to reach the InaThai Apparel server.',
      guidance: 'Check that the backend API server is running and reachable, then try again.',
    })
  }

  const rawText = await response.text()
  let parsed = null
  if (rawText) {
    try {
      parsed = JSON.parse(rawText)
    } catch {
      parsed = null
    }
  }

  if (!response.ok) {
    const isAuthEndpoint =
      path.startsWith('/auth/login') ||
      path.startsWith('/auth/register') ||
      path.startsWith('/auth/recover-password')

    if (response.status === 401 && !isAuthEndpoint && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('inathai:unauthorized'))
    }

    throw new ApiError({
      status: parsed?.status ?? response.status,
      error: parsed?.error ?? (response.status >= 400 && response.status < 500 ? 'DENIED' : 'ERROR'),
      code: parsed?.code ?? `HTTP_${response.status}`,
      message:
        parsed?.message ||
        (response.status === 401
          ? 'Your session has expired or credentials are invalid.'
          : response.status === 403
            ? 'You do not have permission to perform this action.'
            : `Request failed with status ${response.status}.`),
      guidance: parsed?.guidance || '',
      fieldErrors: parsed?.fieldErrors || null,
      timestamp: parsed?.timestamp || null,
    })
  }

  return parsed
}

/* ==========================================================================
   Domain API Modules (Matches Shared Contract Exactly)
   ========================================================================== */

export const authApi = {
  register: (payload) => apiRequest('/auth/register', { method: 'POST', body: payload }),
  login: (payload) => apiRequest('/auth/login', { method: 'POST', body: payload }),
  logout: () => apiRequest('/auth/logout', { method: 'POST' }),
  recoverPassword: (payload) =>
    apiRequest('/auth/recover-password', { method: 'POST', body: payload }),
}

export const accountApi = {
  getProfile: () => apiRequest('/account/profile'),
  updateProfile: (payload) => apiRequest('/account/profile', { method: 'PUT', body: payload }),
}

export const dashboardApi = {
  getSummary: () => apiRequest('/dashboard/summary'),
}

export const productsApi = {
  list: (params) => apiRequest('/products', { query: params }),
  getById: (id) => apiRequest(`/products/${id}`),
  create: (payload) => apiRequest('/products', { method: 'POST', body: payload }),
  update: (id, payload) => apiRequest(`/products/${id}`, { method: 'PUT', body: payload }),
  deactivate: (id) => apiRequest(`/products/${id}/deactivate`, { method: 'PATCH' }),
  activate: (id) => apiRequest(`/products/${id}/activate`, { method: 'PATCH' }),
  remove: (id) => apiRequest(`/products/${id}`, { method: 'DELETE' }),
}

export const stockMovementsApi = {
  list: (params) => apiRequest('/stock-movements', { query: params }),
  create: (payload) => apiRequest('/stock-movements', { method: 'POST', body: payload }),
}

export const ordersApi = {
  list: (params) => apiRequest('/orders', { query: params }),
  getById: (id) => apiRequest(`/orders/${id}`),
  create: (payload) => apiRequest('/orders', { method: 'POST', body: payload }),
  update: (id, payload) => apiRequest(`/orders/${id}`, { method: 'PUT', body: payload }),
  cancel: (id) => apiRequest(`/orders/${id}/cancel`, { method: 'POST' }),
}

export const paymentsApi = {
  list: (params) => apiRequest('/payments', { query: params }),
  create: (payload) => apiRequest('/payments', { method: 'POST', body: payload }),
  updateStatus: (id, statusOrPayload) => {
    const body =
      typeof statusOrPayload === 'string' ? { status: statusOrPayload } : statusOrPayload
    return apiRequest(`/payments/${id}/status`, { method: 'PATCH', body })
  },
}

export const receiptsApi = {
  getByPayment: (paymentId) => apiRequest(`/receipts/by-payment/${paymentId}`),
  getByOrder: (orderId) => apiRequest(`/receipts/by-order/${orderId}`),
}

export const timeSlotsApi = {
  list: (params) => apiRequest('/time-slots', { query: params }),
  create: (payload) => apiRequest('/time-slots', { method: 'POST', body: payload }),
  update: (id, payload) => apiRequest(`/time-slots/${id}`, { method: 'PUT', body: payload }),
  toggleClose: (id) => apiRequest(`/time-slots/${id}/toggle-close`, { method: 'PATCH' }),
}

export const appointmentsApi = {
  list: (params) => apiRequest('/appointments', { query: params }),
  create: (payload) => apiRequest('/appointments', { method: 'POST', body: payload }),
  reschedule: (id, slotOrPayload) => {
    const body =
      slotOrPayload && typeof slotOrPayload === 'object'
        ? slotOrPayload
        : { newSlotId: slotOrPayload }
    return apiRequest(`/appointments/${id}/reschedule`, { method: 'PUT', body })
  },
  cancel: (id) => apiRequest(`/appointments/${id}/cancel`, { method: 'POST' }),
  updateStatus: (id, statusOrPayload) => {
    const body =
      typeof statusOrPayload === 'string' ? { status: statusOrPayload } : statusOrPayload
    return apiRequest(`/appointments/${id}/status`, { method: 'PATCH', body })
  },
}

export const waitlistApi = {
  list: (params) => apiRequest('/waitlist', { query: params }),
  join: (productIdOrPayload) => {
    const body =
      productIdOrPayload && typeof productIdOrPayload === 'object'
        ? productIdOrPayload
        : { productId: productIdOrPayload }
    return apiRequest('/waitlist/join', { method: 'POST', body })
  },
  leave: (entryId) => apiRequest(`/waitlist/${entryId}/leave`, { method: 'POST' }),
  confirm: (entryId) => apiRequest(`/waitlist/${entryId}/confirm`, { method: 'POST' }),
  processExpirations: () => apiRequest('/waitlist/process-expirations', { method: 'POST' }),
}

export const waitlistBatchesApi = {
  list: (params) => apiRequest('/waitlist-batches', { query: params }),
  create: (payload) => apiRequest('/waitlist-batches', { method: 'POST', body: payload }),
}

export const api = {
  auth: authApi,
  account: accountApi,
  dashboard: dashboardApi,
  products: productsApi,
  stockMovements: stockMovementsApi,
  orders: ordersApi,
  payments: paymentsApi,
  receipts: receiptsApi,
  timeSlots: timeSlotsApi,
  appointments: appointmentsApi,
  waitlist: waitlistApi,
  waitlistBatches: waitlistBatchesApi,
}

export default api
