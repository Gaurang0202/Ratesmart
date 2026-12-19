import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { User } from '@/types'

// ── Auth Store ────────────────────────────────────────────────────────────────

interface AuthState {
  user: User | null
  accessToken: string | null
  refreshToken: string | null
  isAuthenticated: boolean
  setTokens: (access: string, refresh: string) => void
  setUser: (user: User) => void
  logout: () => void
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      accessToken: null,
      refreshToken: null,
      isAuthenticated: false,

      setTokens: (access, refresh) => {
        localStorage.setItem('access_token', access)
        localStorage.setItem('refresh_token', refresh)
        set({ accessToken: access, refreshToken: refresh, isAuthenticated: true })
      },

      setUser: (user) => set({ user }),

      logout: () => {
        localStorage.removeItem('access_token')
        localStorage.removeItem('refresh_token')
        set({ user: null, accessToken: null, refreshToken: null, isAuthenticated: false })
      },
    }),
    {
      name: 'auth-storage',
      partialize: (state) => ({
        user: state.user,
        accessToken: state.accessToken,
        refreshToken: state.refreshToken,
        isAuthenticated: state.isAuthenticated,
      }),
    },
  ),
)

// ── Filter Store ──────────────────────────────────────────────────────────────

interface FilterState {
  query: string
  category: string
  minPrice: number | undefined
  maxPrice: number | undefined
  minRating: number | undefined
  minTrust: number | undefined
  sortBy: string
  setQuery: (q: string) => void
  setCategory: (c: string) => void
  setPriceRange: (min: number | undefined, max: number | undefined) => void
  setMinRating: (r: number | undefined) => void
  setMinTrust: (t: number | undefined) => void
  setSortBy: (s: string) => void
  reset: () => void
}

const defaultFilters = {
  query: '',
  category: '',
  minPrice: undefined,
  maxPrice: undefined,
  minRating: undefined,
  minTrust: undefined,
  sortBy: 'trust',
}

export const useFilterStore = create<FilterState>()((set) => ({
  ...defaultFilters,
  setQuery: (q) => set({ query: q }),
  setCategory: (c) => set({ category: c }),
  setPriceRange: (min, max) => set({ minPrice: min, maxPrice: max }),
  setMinRating: (r) => set({ minRating: r }),
  setMinTrust: (t) => set({ minTrust: t }),
  setSortBy: (s) => set({ sortBy: s }),
  reset: () => set(defaultFilters),
}))

// ── UI Store ──────────────────────────────────────────────────────────────────

interface UIState {
  theme: 'dark' | 'light'
  sidebarOpen: boolean
  toggleTheme: () => void
  toggleSidebar: () => void
}

export const useUIStore = create<UIState>()(
  persist(
    (set) => ({
      theme: 'dark',
      sidebarOpen: false,
      toggleTheme: () =>
        set((s) => {
          const newTheme = s.theme === 'dark' ? 'light' : 'dark'
          document.documentElement.classList.toggle('dark', newTheme === 'dark')
          return { theme: newTheme }
        }),
      toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
    }),
    { name: 'ui-storage', partialize: (s) => ({ theme: s.theme }) },
  ),
)
