import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { useQuery } from '@tanstack/react-query'
import { Search, Shield, Brain, TrendingUp, Star, Zap, ChevronRight, ArrowRight } from 'lucide-react'
import { productsApi } from '@/lib/api/client'
import { ProductCard } from '@/components/product/ProductCard'
import { SkeletonCard } from '@/components/common/LoadingSpinner'
import type { Product } from '@/types'
import { useSearch } from '@/hooks/useAuth'

const FEATURES = [
  {
    icon: Brain,
    title: 'AI Sentiment Analysis',
    desc: 'DistilBERT-powered sentiment scoring on every review — positive, neutral, negative at a glance.',
    color: 'from-blue-500 to-cyan-500',
  },
  {
    icon: Shield,
    title: 'Fake Review Detection',
    desc: 'ML classifier flags suspicious reviews with 0–100% fake probability score and explanation.',
    color: 'from-purple-500 to-pink-500',
  },
  {
    icon: TrendingUp,
    title: 'Price Comparison',
    desc: 'Real-time price tracking across Amazon, Flipkart, and more. Always find the best deal.',
    color: 'from-amber-500 to-orange-500',
  },
  {
    icon: Star,
    title: 'Trust Score',
    desc: 'Weighted trust formula combining authenticity, sentiment, seller history, and review volume.',
    color: 'from-emerald-500 to-teal-500',
  },
]

const TICKER_ITEMS = [
  { name: 'Samsung Galaxy S24', score: 87 },
  { name: 'Sony WH-1000XM5', score: 92 },
  { name: 'Apple MacBook Pro M3', score: 95 },
  { name: 'Dell XPS 15', score: 78 },
  { name: 'Nike Air Max 270', score: 83 },
  { name: 'Instant Pot Duo', score: 91 },
  { name: 'Levi\'s 511 Slim', score: 76 },
  { name: 'LEGO Technic', score: 89 },
]

export default function Home() {
  const navigate = useNavigate()
  const { query, setQuery, suggestions, setSuggestions } = useSearch()
  const [showSuggestions, setShowSuggestions] = useState(false)

  const { data: trending, isLoading } = useQuery({
    queryKey: ['trending'],
    queryFn: async () => {
      const { data } = await productsApi.trending(12)
      return data as Product[]
    },
    staleTime: 5 * 60 * 1000,
  })

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    if (query.trim()) {
      navigate(`/search?q=${encodeURIComponent(query.trim())}`)
      setSuggestions([])
    }
  }

  return (
    <div className="min-h-screen">
      {/* ── Trust score ticker ──────────────────────────────────────────────── */}
      <div className="border-b border-white/5 bg-slate-900/50 overflow-hidden">
        <div className="py-2 flex items-center">
          <span className="flex-shrink-0 px-4 text-xs font-semibold text-blue-400 uppercase tracking-wider">
            Live Trust
          </span>
          <div className="overflow-hidden flex-1">
            <div className="flex gap-8 animate-ticker whitespace-nowrap">
              {[...TICKER_ITEMS, ...TICKER_ITEMS].map((item, i) => (
                <span key={i} className="inline-flex items-center gap-2 text-xs text-slate-400">
                  <Shield className="w-3 h-3 text-emerald-400 flex-shrink-0" />
                  {item.name}
                  <span className="text-emerald-400 font-semibold">{item.score}</span>
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ── Hero section ────────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden pt-20 pb-28 px-4">
        {/* Background glow */}
        <div className="absolute inset-0 bg-hero-glow pointer-events-none" />
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-blue-600/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute top-1/3 right-1/4 w-64 h-64 bg-purple-600/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative mx-auto max-w-4xl text-center">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            {/* Badge */}
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-blue-500/30 bg-blue-500/10 text-blue-300 text-xs font-medium mb-6">
              <Zap className="w-3 h-3" />
              AI-Powered Product Intelligence
            </div>

            <h1 className="text-4xl sm:text-5xl md:text-6xl font-bold text-white mb-6 leading-tight">
              Shop Smarter with{' '}
              <span className="bg-gradient-to-r from-blue-400 via-purple-400 to-cyan-400 bg-clip-text text-transparent">
                AI-Powered
              </span>{' '}
              Insights
            </h1>
            <p className="text-lg text-slate-400 mb-10 max-w-2xl mx-auto leading-relaxed">
              Trust scores, fake review detection, sentiment analysis, and real-time price comparison —
              all powered by state-of-the-art machine learning.
            </p>
          </motion.div>

          {/* Search bar */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="relative max-w-2xl mx-auto"
          >
            <form onSubmit={handleSearch}>
              <div className="relative">
                <Search className="absolute left-5 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                <input
                  type="search"
                  value={query}
                  onChange={e => { setQuery(e.target.value); setShowSuggestions(true) }}
                  onFocus={() => setShowSuggestions(true)}
                  onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
                  placeholder="Search any product — iPhone, laptop, headphones..."
                  aria-label="Search products"
                  className="w-full pl-14 pr-32 py-4 rounded-2xl bg-white/8 border border-white/15 text-white placeholder-slate-500 text-base focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500/50 backdrop-blur-sm transition-all shadow-glass"
                />
                <button
                  type="submit"
                  className="absolute right-2 top-2 bottom-2 px-5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors flex items-center gap-1.5"
                >
                  Search <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </form>

            {/* Suggestions dropdown */}
            <AnimatePresence>
              {showSuggestions && suggestions.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 4 }}
                  className="absolute top-full mt-2 left-0 right-0 rounded-xl border border-white/10 bg-slate-900/95 backdrop-blur-xl shadow-xl z-50 overflow-hidden"
                >
                  {suggestions.map((s, i) => (
                    <button
                      key={i}
                      onMouseDown={() => {
                        navigate(`/search?q=${encodeURIComponent(s)}`)
                        setSuggestions([])
                      }}
                      className="w-full flex items-center gap-3 px-4 py-3 text-sm text-slate-300 hover:bg-white/5 hover:text-white transition-colors text-left"
                    >
                      <Search className="w-3.5 h-3.5 text-slate-500 flex-shrink-0" />
                      {s}
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>

          {/* Quick links */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.4 }}
            className="flex flex-wrap items-center justify-center gap-2 mt-6"
          >
            {['Electronics', 'Smartphones', 'Laptops', 'Footwear', 'Books'].map(cat => (
              <button
                key={cat}
                onClick={() => navigate(`/search?category=${cat.toLowerCase()}`)}
                className="px-3 py-1.5 rounded-full text-xs text-slate-400 border border-white/10 hover:border-white/20 hover:text-white bg-white/5 hover:bg-white/10 transition-all"
              >
                {cat}
              </button>
            ))}
          </motion.div>
        </div>
      </section>

      {/* ── Features section ─────────────────────────────────────────────────── */}
      <section className="py-16 px-4 bg-slate-900/30">
        <div className="mx-auto max-w-7xl">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-center mb-12"
          >
            <h2 className="text-2xl sm:text-3xl font-bold text-white mb-3">
              Powered by Real AI
            </h2>
            <p className="text-slate-400 max-w-xl mx-auto">
              Not just dashboards — actual machine learning models running inference on every product and review.
            </p>
          </motion.div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {FEATURES.map((feature, i) => (
              <motion.div
                key={feature.title}
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.1 }}
                className="group relative p-5 rounded-2xl border border-white/10 bg-white/5 hover:bg-white/8 transition-all hover:border-white/20 overflow-hidden"
              >
                <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500"
                  style={{ background: `radial-gradient(ellipse at top left, rgba(59,130,246,0.05), transparent)` }}
                />
                <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${feature.color} flex items-center justify-center mb-4`}>
                  <feature.icon className="w-5 h-5 text-white" />
                </div>
                <h3 className="text-sm font-semibold text-white mb-2">{feature.title}</h3>
                <p className="text-xs text-slate-400 leading-relaxed">{feature.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Trending section ─────────────────────────────────────────────────── */}
      <section className="py-16 px-4">
        <div className="mx-auto max-w-7xl">
          <div className="flex items-center justify-between mb-8">
            <div>
              <h2 className="text-2xl font-bold text-white mb-1">Trending Products</h2>
              <p className="text-sm text-slate-400">Most viewed and highest-trusted products right now</p>
            </div>
            <button
              onClick={() => navigate('/search?sort_by=trust')}
              className="flex items-center gap-1.5 text-sm text-blue-400 hover:text-blue-300 transition-colors"
            >
              View all <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {isLoading ? (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {Array.from({ length: 8 }).map((_, i) => <SkeletonCard key={i} />)}
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {(trending ?? []).slice(0, 8).map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ── Stats bar ────────────────────────────────────────────────────────── */}
      <section className="py-12 px-4 border-t border-white/5">
        <div className="mx-auto max-w-7xl">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 text-center">
            {[
              { label: 'Products Analyzed', value: '500+' },
              { label: 'Reviews Processed', value: '5,000+' },
              { label: 'Fake Reviews Caught', value: '1,200+' },
              { label: 'Trust Scores Computed', value: '500+' },
            ].map((stat, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.1 }}
              >
                <p className="text-2xl sm:text-3xl font-bold text-white mb-1">{stat.value}</p>
                <p className="text-xs text-slate-500">{stat.label}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>
    </div>
  )
}
