import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { SlidersHorizontal, X, Search, ArrowUpDown } from 'lucide-react'
import { productsApi } from '@/lib/api/client'
import { ProductCard } from '@/components/product/ProductCard'
import { SkeletonGrid } from '@/components/common/LoadingSpinner'
import type { Product, SearchResult } from '@/types'
import { cn } from '@/lib/utils/helpers'
import { useInfiniteScroll } from '@/hooks/useAuth'

const SORT_OPTIONS = [
  { value: 'trust', label: 'Trust Score' },
  { value: 'rating', label: 'Rating' },
  { value: 'price_asc', label: 'Price: Low→High' },
  { value: 'price_desc', label: 'Price: High→Low' },
  { value: 'newest', label: 'Newest' },
]

export default function Search() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [filtersOpen, setFiltersOpen] = useState(false)

  // Extract params from URL
  const q = searchParams.get('q') ?? ''
  const category = searchParams.get('category') ?? ''
  const minPrice = searchParams.get('min_price') ? Number(searchParams.get('min_price')) : undefined
  const maxPrice = searchParams.get('max_price') ? Number(searchParams.get('max_price')) : undefined
  const minRating = searchParams.get('min_rating') ? Number(searchParams.get('min_rating')) : undefined
  const minTrust = searchParams.get('min_trust') ? Number(searchParams.get('min_trust')) : undefined
  const sortBy = searchParams.get('sort_by') ?? 'trust'

  // Local filter state (synced to URL on apply)
  const [localMinPrice, setLocalMinPrice] = useState(minPrice?.toString() ?? '')
  const [localMaxPrice, setLocalMaxPrice] = useState(maxPrice?.toString() ?? '')
  const [localMinRating, setLocalMinRating] = useState(minRating?.toString() ?? '')
  const [localMinTrust, setLocalMinTrust] = useState(minTrust?.toString() ?? '')

  const updateParam = (key: string, value: string | undefined) => {
    setSearchParams(prev => {
      const next = new URLSearchParams(prev)
      if (value) next.set(key, value)
      else next.delete(key)
      next.delete('cursor')
      return next
    })
  }

  const applyFilters = () => {
    setSearchParams(prev => {
      const next = new URLSearchParams(prev)
      if (localMinPrice) next.set('min_price', localMinPrice); else next.delete('min_price')
      if (localMaxPrice) next.set('max_price', localMaxPrice); else next.delete('max_price')
      if (localMinRating) next.set('min_rating', localMinRating); else next.delete('min_rating')
      if (localMinTrust) next.set('min_trust', localMinTrust); else next.delete('min_trust')
      next.delete('cursor')
      return next
    })
    setFiltersOpen(false)
  }

  const clearFilters = () => {
    setLocalMinPrice(''); setLocalMaxPrice(''); setLocalMinRating(''); setLocalMinTrust('')
    setSearchParams(prev => {
      const next = new URLSearchParams()
      if (prev.get('q')) next.set('q', prev.get('q')!)
      return next
    })
  }

  // Categories
  const { data: categoriesData } = useQuery({
    queryKey: ['categories'],
    queryFn: async () => { const { data } = await productsApi.getCategories(); return data },
    staleTime: 10 * 60 * 1000,
  })

  // Infinite query
  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
    isError,
  } = useInfiniteQuery({
    queryKey: ['search', q, category, minPrice, maxPrice, minRating, minTrust, sortBy],
    queryFn: async ({ pageParam }) => {
      const params: Record<string, unknown> = { limit: 20, sort_by: sortBy }
      if (q) params.q = q
      if (category) params.category = category
      if (minPrice) params.min_price = minPrice
      if (maxPrice) params.max_price = maxPrice
      if (minRating) params.min_rating = minRating
      if (minTrust) params.min_trust = minTrust
      if (pageParam) params.cursor = pageParam
      const { data } = await productsApi.search(params)
      return data as SearchResult
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.has_more ? lastPage.next_cursor ?? undefined : undefined,
    staleTime: 60 * 1000,
  })

  const products = data?.pages.flatMap(p => p.items) ?? []
  const totalLabel = isLoading ? '' : `${products.length} products found`

  // Infinite scroll sentinel
  const sentinelRef = useInfiniteScroll(
    useCallback(() => { if (hasNextPage && !isFetchingNextPage) fetchNextPage() }, [hasNextPage, isFetchingNextPage, fetchNextPage]),
    !!hasNextPage,
  )

  const hasActiveFilters = !!(minPrice || maxPrice || minRating || minTrust || category)

  return (
    <div className="min-h-screen px-4 py-8">
      <div className="mx-auto max-w-7xl">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            {q && <h1 className="text-xl font-semibold text-white">Results for "<span className="text-blue-400">{q}</span>"</h1>}
            {!q && <h1 className="text-xl font-semibold text-white">All Products</h1>}
            <p className="text-sm text-slate-400 mt-0.5">{totalLabel}</p>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            {/* Sort */}
            <div className="relative">
              <select
                value={sortBy}
                onChange={e => updateParam('sort_by', e.target.value)}
                aria-label="Sort products"
                className="appearance-none pl-9 pr-8 py-2 rounded-xl bg-white/5 border border-white/10 text-sm text-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500/40 cursor-pointer"
              >
                {SORT_OPTIONS.map(o => (
                  <option key={o.value} value={o.value} className="bg-slate-900">{o.label}</option>
                ))}
              </select>
              <ArrowUpDown className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
            </div>

            {/* Filter toggle */}
            <button
              onClick={() => setFiltersOpen(!filtersOpen)}
              className={cn(
                'flex items-center gap-2 px-3 py-2 rounded-xl text-sm border transition-all',
                hasActiveFilters
                  ? 'bg-blue-600/20 border-blue-500/40 text-blue-300'
                  : 'bg-white/5 border-white/10 text-slate-300 hover:border-white/20'
              )}
            >
              <SlidersHorizontal className="w-4 h-4" />
              Filters
              {hasActiveFilters && <span className="w-1.5 h-1.5 rounded-full bg-blue-400" />}
            </button>

            {hasActiveFilters && (
              <button onClick={clearFilters} className="p-2 rounded-xl text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition-all" aria-label="Clear filters">
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Filter drawer */}
        {filtersOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="mb-6 p-5 rounded-2xl border border-white/10 bg-white/5 backdrop-blur-sm"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Category */}
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">Category</label>
                <select
                  value={category}
                  onChange={e => updateParam('category', e.target.value || undefined)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-white/10 text-sm text-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                >
                  <option value="">All categories</option>
                  {(categoriesData?.categories ?? []).map((c: { slug: string; name: string; icon: string | null }) => (
                    <option key={c.slug} value={c.slug}>{c.icon} {c.name}</option>
                  ))}
                </select>
              </div>

              {/* Price range */}
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">Price Range (₹)</label>
                <div className="flex gap-2">
                  <input
                    type="number"
                    placeholder="Min"
                    value={localMinPrice}
                    onChange={e => setLocalMinPrice(e.target.value)}
                    className="w-1/2 px-3 py-2 rounded-xl bg-slate-800 border border-white/10 text-sm text-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                  />
                  <input
                    type="number"
                    placeholder="Max"
                    value={localMaxPrice}
                    onChange={e => setLocalMaxPrice(e.target.value)}
                    className="w-1/2 px-3 py-2 rounded-xl bg-slate-800 border border-white/10 text-sm text-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                  />
                </div>
              </div>

              {/* Min rating */}
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">Min Rating</label>
                <select
                  value={localMinRating}
                  onChange={e => setLocalMinRating(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-white/10 text-sm text-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                >
                  <option value="">Any rating</option>
                  {[1, 2, 3, 4].map(r => (
                    <option key={r} value={r}>{'⭐'.repeat(r)}+ ({r}+)</option>
                  ))}
                </select>
              </div>

              {/* Min trust */}
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">Min Trust Score</label>
                <select
                  value={localMinTrust}
                  onChange={e => setLocalMinTrust(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-white/10 text-sm text-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                >
                  <option value="">Any trust</option>
                  <option value="70">High (70+)</option>
                  <option value="50">Medium (50+)</option>
                  <option value="30">Low (30+)</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 mt-4">
              <button onClick={() => setFiltersOpen(false)} className="px-4 py-2 rounded-xl text-sm text-slate-400 hover:text-white transition-colors">
                Cancel
              </button>
              <button onClick={applyFilters} className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors">
                Apply Filters
              </button>
            </div>
          </motion.div>
        )}

        {/* Results */}
        {isLoading ? (
          <SkeletonGrid count={12} />
        ) : isError ? (
          <div className="text-center py-16 text-slate-500">
            <Search className="w-10 h-10 mx-auto mb-3 opacity-30" />
            <p>Failed to load products. Please try again.</p>
          </div>
        ) : products.length === 0 ? (
          <div className="text-center py-20">
            <Search className="w-12 h-12 mx-auto mb-4 text-slate-600" />
            <h3 className="text-lg font-medium text-slate-300 mb-2">No products found</h3>
            <p className="text-slate-500 text-sm">Try adjusting your search or filters.</p>
            {hasActiveFilters && (
              <button onClick={clearFilters} className="mt-4 px-4 py-2 rounded-xl border border-white/10 text-sm text-slate-400 hover:text-white transition-colors">
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {products.map(product => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>

            {/* Infinite scroll sentinel */}
            <div ref={sentinelRef} className="h-8" />

            {isFetchingNextPage && (
              <div className="flex justify-center py-6">
                <div className="w-6 h-6 rounded-full border-2 border-blue-500/30 border-t-blue-500 animate-spin" />
              </div>
            )}

            {!hasNextPage && products.length > 0 && (
              <p className="text-center text-sm text-slate-600 py-6">
                All {products.length} products loaded
              </p>
            )}
          </>
        )}
      </div>
    </div>
  )
}
