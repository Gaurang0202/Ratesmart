import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { Link } from 'react-router-dom'
import { Star, Heart, BarChart3, Calendar, Trash2, Edit3 } from 'lucide-react'
import { toast } from 'sonner'
import { dashboardApi, reviewsApi } from '@/lib/api/client'
import { useAuthStore } from '@/store/authStore'
import { ProductCard } from '@/components/product/ProductCard'
import LoadingSpinner from '@/components/common/LoadingSpinner'
import type { Review, Product, UserStats } from '@/types'
import { formatDate, formatRelativeTime, cn } from '@/lib/utils/helpers'

function StatCard({ icon: Icon, label, value, color }: { icon: React.ElementType; label: string; value: string | number; color: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className="p-5 rounded-2xl border border-white/10 bg-white/5 flex items-center gap-4"
    >
      <div className={cn('w-11 h-11 rounded-xl flex items-center justify-center', color)}>
        <Icon className="w-5 h-5 text-white" />
      </div>
      <div>
        <p className="text-2xl font-bold text-white">{value}</p>
        <p className="text-xs text-slate-400">{label}</p>
      </div>
    </motion.div>
  )
}

export default function Dashboard() {
  const { user } = useAuthStore()
  const queryClient = useQueryClient()

  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ['dashboard-stats'],
    queryFn: async () => { const { data } = await dashboardApi.stats(); return data as UserStats },
  })

  const { data: myReviews, isLoading: reviewsLoading } = useQuery({
    queryKey: ['my-reviews'],
    queryFn: async () => { const { data } = await dashboardApi.myReviews({ limit: 10 }); return data as Review[] },
  })

  const { data: favoritesData, isLoading: favsLoading } = useQuery({
    queryKey: ['favorites'],
    queryFn: async () => { const { data } = await dashboardApi.favorites(); return data.favorites as Product[] },
  })

  const deleteReviewMutation = useMutation({
    mutationFn: (id: string) => reviewsApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-reviews'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] })
      toast.success('Review deleted.')
    },
    onError: () => toast.error('Failed to delete review.'),
  })

  const memberSince = stats?.member_since
    ? new Date(stats.member_since).getFullYear()
    : user?.role === 'user' ? '2024' : '2024'

  return (
    <div className="min-h-screen px-4 py-8">
      <div className="mx-auto max-w-6xl space-y-8">
        {/* Header */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <h1 className="text-2xl font-bold text-white">
            Welcome back, <span className="text-blue-400">{user?.full_name?.split(' ')[0]}</span> 👋
          </h1>
          <p className="text-slate-400 text-sm mt-1">Member since {memberSince}</p>
        </motion.div>

        {/* Stats row */}
        {statsLoading ? (
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-20 rounded-2xl bg-white/5 animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            <StatCard icon={Star} label="Reviews Written" value={stats?.review_count ?? 0} color="bg-amber-500/20" />
            <StatCard icon={Heart} label="Saved Products" value={stats?.favorites_count ?? 0} color="bg-red-500/20" />
            <StatCard icon={Calendar} label="Member Since" value={memberSince} color="bg-blue-500/20" />
          </div>
        )}

        {/* Favorites */}
        <section>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-white flex items-center gap-2">
              <Heart className="w-5 h-5 text-red-400" />
              Saved Products
            </h2>
            <Link to="/search" className="text-sm text-blue-400 hover:text-blue-300 transition-colors">
              Browse more
            </Link>
          </div>

          {favsLoading ? (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-64 rounded-2xl bg-white/5 animate-pulse" />)}
            </div>
          ) : !favoritesData || favoritesData.length === 0 ? (
            <div className="text-center py-10 rounded-2xl border border-white/10 bg-white/5">
              <Heart className="w-8 h-8 text-slate-600 mx-auto mb-2" />
              <p className="text-slate-500 text-sm">No saved products yet</p>
              <Link to="/search" className="mt-3 inline-block text-sm text-blue-400 hover:text-blue-300">
                Discover products →
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {favoritesData.map(product => (
                <ProductCard key={product.id} product={product} isFavorited />
              ))}
            </div>
          )}
        </section>

        {/* My reviews */}
        <section>
          <h2 className="text-lg font-semibold text-white flex items-center gap-2 mb-4">
            <BarChart3 className="w-5 h-5 text-blue-400" />
            My Reviews
          </h2>

          {reviewsLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, i) => <div key={i} className="h-24 rounded-2xl bg-white/5 animate-pulse" />)}
            </div>
          ) : !myReviews || myReviews.length === 0 ? (
            <div className="text-center py-10 rounded-2xl border border-white/10 bg-white/5">
              <Star className="w-8 h-8 text-slate-600 mx-auto mb-2" />
              <p className="text-slate-500 text-sm">You haven't reviewed any products yet</p>
              <Link to="/search" className="mt-3 inline-block text-sm text-blue-400 hover:text-blue-300">
                Browse products →
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {myReviews.map((review, i) => (
                <motion.div
                  key={review.id}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.05 }}
                  className="flex items-start gap-4 p-4 rounded-2xl border border-white/10 bg-white/5 hover:bg-white/8 transition-colors"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <div className="flex">
                        {Array.from({ length: 5 }).map((_, j) => (
                          <Star key={j} className={cn('w-3.5 h-3.5', j < review.rating ? 'text-amber-400 fill-amber-400' : 'text-slate-600')} />
                        ))}
                      </div>
                      {review.title && <span className="text-sm font-medium text-slate-200 truncate">{review.title}</span>}
                    </div>
                    <p className="text-sm text-slate-400 truncate">{review.content}</p>
                    <div className="flex items-center gap-3 mt-1.5">
                      <span className="text-xs text-slate-500">{formatRelativeTime(review.created_at)}</span>
                      {review.sentiment_label && (
                        <span className={cn('text-xs px-1.5 py-0.5 rounded-full', {
                          'text-emerald-400 bg-emerald-500/10': review.sentiment_label === 'POSITIVE',
                          'text-red-400 bg-red-500/10': review.sentiment_label === 'NEGATIVE',
                          'text-slate-400 bg-slate-500/10': review.sentiment_label === 'NEUTRAL',
                        })}>
                          {review.sentiment_label}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 flex-shrink-0">
                    <Link
                      to={`/product/${review.product_id}`}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-blue-400 hover:bg-blue-500/10 transition-all"
                      aria-label="View product"
                    >
                      <Edit3 className="w-4 h-4" />
                    </Link>
                    <button
                      onClick={() => {
                        if (window.confirm('Delete this review?')) deleteReviewMutation.mutate(review.id)
                      }}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-red-400 hover:bg-red-500/10 transition-all"
                      aria-label="Delete review"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
