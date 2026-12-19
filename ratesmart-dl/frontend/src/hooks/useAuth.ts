import { useCallback, useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { authApi, productsApi } from '@/lib/api/client'
import { useAuthStore } from '@/store/authStore'
import type { LoginFormData, RegisterFormData } from '@/lib/validations/schemas'
import type { User } from '@/types'

// ── useAuth ───────────────────────────────────────────────────────────────────

export function useAuth() {
  const { user, isAuthenticated, setTokens, setUser, logout: storeLogout } = useAuthStore()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  // Fetch current user on mount if authenticated
  const { isLoading: isFetchingUser } = useQuery({
    queryKey: ['current-user'],
    queryFn: async () => {
      const { data } = await authApi.me()
      setUser(data as User)
      return data as User
    },
    enabled: isAuthenticated,
    staleTime: 5 * 60 * 1000,
    retry: false,
  })

  const loginMutation = useMutation({
    mutationFn: (data: LoginFormData) => authApi.login(data),
    onSuccess: ({ data }) => {
      setTokens(data.access_token, data.refresh_token)
      queryClient.invalidateQueries({ queryKey: ['current-user'] })
      toast.success('Welcome back!')
      navigate('/')
    },
    onError: (error: { response?: { data?: { detail?: string } } }) => {
      toast.error(error?.response?.data?.detail ?? 'Login failed.')
    },
  })

  const registerMutation = useMutation({
    mutationFn: (data: RegisterFormData) =>
      authApi.register({ email: data.email, password: data.password, full_name: data.full_name }),
    onSuccess: () => {
      toast.success('Account created! Please log in.')
      navigate('/login')
    },
    onError: (error: { response?: { data?: { detail?: string } } }) => {
      toast.error(error?.response?.data?.detail ?? 'Registration failed.')
    },
  })

  const logout = useCallback(async () => {
    const refresh = localStorage.getItem('refresh_token')
    if (refresh) {
      try {
        await authApi.logout(refresh)
      } catch { /* ignore */ }
    }
    storeLogout()
    queryClient.clear()
    navigate('/login')
    toast.success('Logged out successfully.')
  }, [storeLogout, queryClient, navigate])

  return {
    user,
    isAuthenticated,
    isFetchingUser,
    isAdmin: user?.role === 'admin',
    login: loginMutation.mutate,
    isLoggingIn: loginMutation.isPending,
    register: registerMutation.mutate,
    isRegistering: registerMutation.isPending,
    logout,
  }
}

// ── useSearch ─────────────────────────────────────────────────────────────────

export function useSearch() {
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [suggestions, setSuggestions] = useState<string[]>([])
  const timerRef = useRef<ReturnType<typeof setTimeout>>()

  useEffect(() => {
    clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => {
      setDebouncedQuery(query)
    }, 300)
    return () => clearTimeout(timerRef.current)
  }, [query])

  useEffect(() => {
    if (debouncedQuery.length < 2) {
      setSuggestions([])
      return
    }
    productsApi.getSuggestions(debouncedQuery)
      .then(({ data }) => setSuggestions(data.suggestions ?? []))
      .catch(() => setSuggestions([]))
  }, [debouncedQuery])

  return { query, setQuery, debouncedQuery, suggestions, setSuggestions }
}

// ── useInfiniteScroll ─────────────────────────────────────────────────────────

export function useInfiniteScroll(callback: () => void, enabled: boolean) {
  const observerRef = useRef<IntersectionObserver | null>(null)

  const sentinelRef = useCallback(
    (node: HTMLDivElement | null) => {
      if (!enabled) return
      if (observerRef.current) observerRef.current.disconnect()
      if (!node) return
      observerRef.current = new IntersectionObserver(
        ([entry]) => { if (entry.isIntersecting) callback() },
        { rootMargin: '200px' },
      )
      observerRef.current.observe(node)
    },
    [callback, enabled],
  )

  return sentinelRef
}

// ── useLocalStorage ───────────────────────────────────────────────────────────

export function useLocalStorage<T>(key: string, initialValue: T) {
  const [storedValue, setStoredValue] = useState<T>(() => {
    try {
      const item = window.localStorage.getItem(key)
      return item ? (JSON.parse(item) as T) : initialValue
    } catch {
      return initialValue
    }
  })

  const setValue = (value: T | ((val: T) => T)) => {
    try {
      const valueToStore = value instanceof Function ? value(storedValue) : value
      setStoredValue(valueToStore)
      window.localStorage.setItem(key, JSON.stringify(valueToStore))
    } catch (error) {
      console.error(error)
    }
  }

  return [storedValue, setValue] as const
}
