import axios, { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from 'axios'

const BASE_URL = import.meta.env.VITE_API_URL ?? '/api/v1'

let isRefreshing = false
let failedQueue: Array<{ resolve: (v: string) => void; reject: (e: unknown) => void }> = []

const processQueue = (error: unknown, token: string | null = null) => {
  failedQueue.forEach(p => (token ? p.resolve(token) : p.reject(error)))
  failedQueue = []
}

export const apiClient: AxiosInstance = axios.create({
  baseURL: BASE_URL,
  timeout: 15_000,
  headers: { 'Content-Type': 'application/json' },
})

// ── Request interceptor — attach access token ─────────────────────────────────
apiClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = localStorage.getItem('access_token')
  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// ── Response interceptor — silent refresh on 401 ─────────────────────────────
apiClient.interceptors.response.use(
  response => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & { _retry?: boolean }

    if (error.response?.status === 401 && !originalRequest._retry) {
      const refreshToken = localStorage.getItem('refresh_token')
      if (!refreshToken) {
        _logout()
        return Promise.reject(error)
      }

      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject })
        })
          .then(token => {
            originalRequest.headers!.Authorization = `Bearer ${token}`
            return apiClient(originalRequest)
          })
          .catch(err => Promise.reject(err))
      }

      originalRequest._retry = true
      isRefreshing = true

      try {
        const { data } = await axios.post(`${BASE_URL}/auth/refresh`, {
          refresh_token: refreshToken,
        })
        const { access_token, refresh_token: newRefresh } = data
        localStorage.setItem('access_token', access_token)
        localStorage.setItem('refresh_token', newRefresh)
        apiClient.defaults.headers.common.Authorization = `Bearer ${access_token}`
        processQueue(null, access_token)
        originalRequest.headers!.Authorization = `Bearer ${access_token}`
        return apiClient(originalRequest)
      } catch (refreshError) {
        processQueue(refreshError, null)
        _logout()
        return Promise.reject(refreshError)
      } finally {
        isRefreshing = false
      }
    }

    return Promise.reject(error)
  },
)

function _logout() {
  localStorage.removeItem('access_token')
  localStorage.removeItem('refresh_token')
  window.location.href = '/login'
}

// ── Typed API helpers ─────────────────────────────────────────────────────────

export const authApi = {
  register: (data: { email: string; password: string; full_name: string }) =>
    apiClient.post('/auth/register', data),

  login: (data: { email: string; password: string }) =>
    apiClient.post<{
      access_token: string
      refresh_token: string
      expires_in: number
    }>('/auth/login', data),

  logout: (refresh_token: string) =>
    apiClient.post('/auth/logout', { refresh_token }),

  me: () => apiClient.get('/auth/me'),

  updateMe: (data: { full_name?: string; avatar_url?: string }) =>
    apiClient.patch('/auth/me', data),

  requestPasswordReset: (email: string) =>
    apiClient.post('/auth/password-reset/request', { email }),

  confirmPasswordReset: (token: string, new_password: string) =>
    apiClient.post('/auth/password-reset/confirm', { token, new_password }),
}

export const productsApi = {
  search: (params: Record<string, unknown>) =>
    apiClient.get('/products/search', { params }),

  trending: (limit = 12) =>
    apiClient.get('/products/trending', { params: { limit } }),

  getById: (id: string) => apiClient.get(`/products/${id}`),

  create: (data: unknown) => apiClient.post('/products', data),

  update: (id: string, data: unknown) => apiClient.patch(`/products/${id}`, data),

  delete: (id: string) => apiClient.delete(`/products/${id}`),

  toggleFavorite: (id: string) => apiClient.post(`/products/${id}/favorite`),

  getSuggestions: (q: string) =>
    apiClient.get('/search/suggestions', { params: { q } }),

  getCategories: () => apiClient.get('/search/categories'),
}

export const reviewsApi = {
  getForProduct: (productId: string, params?: { limit?: number; offset?: number }) =>
    apiClient.get(`/reviews/product/${productId}`, { params }),

  create: (data: unknown) => apiClient.post('/reviews', data),

  update: (id: string, data: unknown) => apiClient.patch(`/reviews/${id}`, data),

  delete: (id: string) => apiClient.delete(`/reviews/${id}`),

  getFakeScore: (id: string) => apiClient.get(`/reviews/${id}/fake-score`),
}

export const recommendationsApi = {
  get: (params?: { product_id?: string; limit?: number }) =>
    apiClient.get('/recommendations', { params }),

  logClick: (productId: string) =>
    apiClient.post(`/recommendations/${productId}/click`),
}

export const dashboardApi = {
  myReviews: (params?: { limit?: number; offset?: number }) =>
    apiClient.get('/dashboard/my-reviews', { params }),

  favorites: () => apiClient.get('/dashboard/favorites'),

  stats: () => apiClient.get('/dashboard/stats'),
}

export const adminApi = {
  stats: () => apiClient.get('/admin/stats'),

  users: (params?: { limit?: number; offset?: number; search?: string }) =>
    apiClient.get('/admin/users', { params }),

  suspendUser: (id: string) => apiClient.patch(`/admin/users/${id}/suspend`),

  toggleAdmin: (id: string) => apiClient.patch(`/admin/users/${id}/toggle-admin`),

  flaggedReviews: (params?: { limit?: number; offset?: number }) =>
    apiClient.get('/admin/reviews/flagged', { params }),

  hideReview: (id: string) => apiClient.patch(`/admin/reviews/${id}/hide`),

  topProducts: (limit?: number) =>
    apiClient.get('/admin/top-products', { params: { limit } }),
}
