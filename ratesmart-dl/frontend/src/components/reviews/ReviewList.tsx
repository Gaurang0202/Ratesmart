import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts'
import { Star, ThumbsUp, AlertTriangle, CheckCircle, User } from 'lucide-react'
import { reviewsApi } from '@/lib/api/client'
import type { Review } from '@/types'
import { cn, formatRelativeTime, sentimentColor } from '@/lib/utils/helpers'

// ── SentimentChart ────────────────────────────────────────────────────────────

interface SentimentChartProps {
  reviews: Review[]
}

export function SentimentChart({ reviews }: SentimentChartProps) {
  const counts = reviews.reduce(
    (acc, r) => {
      const label = r.sentiment_label ?? 'NEUTRAL'
      acc[label] = (acc[label] ?? 0) + 1
      return acc
    },
    {} as Record<string, number>,
  )

  const data = [
    { label: 'Positive', count: counts.POSITIVE ?? 0, color: '#22c55e' },
    { label: 'Neutral', count: counts.NEUTRAL ?? 0, color: '#94a3b8' },
    { label: 'Negative', count: counts.NEGATIVE ?? 0, color: '#ef4444' },
  ]

  const total = reviews.length || 1
  const positivePercent = Math.round(((counts.POSITIVE ?? 0) / total) * 100)

  return (
    <div className="space-y-4">
      {/* Summary pill */}
      <div className="flex items-center gap-3 p-3 rounded-xl bg-white/5 border border-white/10">
        <div className={cn(
          'w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0',
          positivePercent >= 70 ? 'bg-emerald-500/20' : positivePercent >= 40 ? 'bg-amber-500/20' : 'bg-red-500/20'
        )}>
          <ThumbsUp className={cn('w-5 h-5', positivePercent >= 70 ? 'text-emerald-400' : positivePercent >= 40 ? 'text-amber-400' : 'text-red-400')} />
        </div>
        <div>
          <p className="text-sm font-medium text-white">{positivePercent}% positive sentiment</p>
          <p className="text-xs text-slate-400">Based on {total} reviews</p>
        </div>
      </div>

      {/* Bar chart */}
      <div className="h-40" aria-label="Sentiment distribution chart">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 4, right: 0, left: -20, bottom: 0 }}>
            <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
            <Tooltip
              contentStyle={{ background: 'rgba(15,23,42,0.95)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px', color: '#f1f5f9' }}
              labelStyle={{ color: '#94a3b8' }}
            />
            <Bar dataKey="count" radius={[4, 4, 0, 0]}>
              {data.map((d, i) => <Cell key={i} fill={d.color} fillOpacity={0.8} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

// ── ReviewList ────────────────────────────────────────────────────────────────

interface ReviewListProps {
  productId: string
}

export function ReviewList({ productId }: ReviewListProps) {
  const [page, setPage] = useState(0)
  const limit = 10

  const { data: reviews, isLoading, isError } = useQuery({
    queryKey: ['reviews', productId, page],
    queryFn: async () => {
      const { data } = await reviewsApi.getForProduct(productId, { limit, offset: page * limit })
      return data as Review[]
    },
    staleTime: 2 * 60 * 1000,
  })

  if (isLoading) {
    return (
      <div className="space-y-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="h-28 rounded-xl bg-white/5 animate-pulse" />
        ))}
      </div>
    )
  }

  if (isError || !reviews) {
    return <p className="text-slate-500 text-sm">Failed to load reviews.</p>
  }

  if (reviews.length === 0) {
    return (
      <div className="text-center py-8">
        <Star className="w-8 h-8 text-slate-600 mx-auto mb-2" />
        <p className="text-slate-500">No reviews yet. Be the first!</p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {reviews.map((review, i) => (
        <motion.div
          key={review.id}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: i * 0.05 }}
          className="p-4 rounded-xl border border-white/10 bg-white/5 space-y-3"
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center text-xs font-semibold text-white flex-shrink-0">
                {review.user_name?.charAt(0).toUpperCase() ?? <User className="w-4 h-4" />}
              </div>
              <div>
                <p className="text-sm font-medium text-slate-200">{review.user_name ?? 'Anonymous'}</p>
                <p className="text-xs text-slate-500">{formatRelativeTime(review.created_at)}</p>
              </div>
            </div>
            {/* Rating stars */}
            <div className="flex items-center gap-0.5 flex-shrink-0">
              {Array.from({ length: 5 }).map((_, i) => (
                <Star
                  key={i}
                  className={cn('w-3.5 h-3.5', i < review.rating ? 'text-amber-400 fill-amber-400' : 'text-slate-600')}
                />
              ))}
            </div>
          </div>

          {/* Title */}
          {review.title && (
            <p className="text-sm font-semibold text-slate-200">{review.title}</p>
          )}

          {/* Content */}
          <p className="text-sm text-slate-400 leading-relaxed">{review.content}</p>

          {/* Footer badges */}
          <div className="flex flex-wrap items-center gap-2">
            {review.sentiment_label && (
              <span className={cn('text-xs px-2 py-0.5 rounded-full border', {
                'text-emerald-400 bg-emerald-500/10 border-emerald-500/20': review.sentiment_label === 'POSITIVE',
                'text-red-400 bg-red-500/10 border-red-500/20': review.sentiment_label === 'NEGATIVE',
                'text-slate-400 bg-slate-500/10 border-slate-500/20': review.sentiment_label === 'NEUTRAL',
              })}>
                {review.sentiment_label.charAt(0) + review.sentiment_label.slice(1).toLowerCase()}
              </span>
            )}
            {review.is_verified_purchase && (
              <span className="flex items-center gap-1 text-xs text-blue-400 bg-blue-500/10 border border-blue-500/20 px-2 py-0.5 rounded-full">
                <CheckCircle className="w-3 h-3" />
                Verified
              </span>
            )}
            {review.is_flagged && (
              <span className="flex items-center gap-1 text-xs text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded-full">
                <AlertTriangle className="w-3 h-3" />
                Flagged
              </span>
            )}
            <span className="text-xs text-slate-600 ml-auto">
              Authenticity: {Math.round((1 - review.fake_probability) * 100)}%
            </span>
          </div>
        </motion.div>
      ))}

      {/* Pagination */}
      {reviews.length === limit && (
        <button
          onClick={() => setPage(p => p + 1)}
          className="w-full py-2.5 rounded-xl border border-white/10 text-sm text-slate-400 hover:text-white hover:border-white/20 transition-all"
        >
          Load more reviews
        </button>
      )}
    </div>
  )
}
