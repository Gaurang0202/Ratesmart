import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts'
import { Shield, Users, Package, Flag, TrendingUp, Ban, Crown, EyeOff, Search } from 'lucide-react'
import { toast } from 'sonner'
import { adminApi } from '@/lib/api/client'
import type { AdminStats, User, Review } from '@/types'
import { cn, formatDate, formatRelativeTime } from '@/lib/utils/helpers'

type Tab = 'overview' | 'users' | 'reviews' | 'products'

function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'px-4 py-2 rounded-xl text-sm font-medium transition-all',
        active ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white hover:bg-white/5'
      )}
    >
      {children}
    </button>
  )
}

export default function AdminPanel() {
  const [tab, setTab] = useState<Tab>('overview')
  const [userSearch, setUserSearch] = useState('')
  const queryClient = useQueryClient()

  // ── Stats ───────────────────────────────────────────────────────────────────
  const { data: stats } = useQuery({
    queryKey: ['admin-stats'],
    queryFn: async () => { const { data } = await adminApi.stats(); return data as AdminStats },
    staleTime: 60 * 1000,
  })

  // ── Users ───────────────────────────────────────────────────────────────────
  const { data: users, isLoading: usersLoading } = useQuery({
    queryKey: ['admin-users', userSearch],
    queryFn: async () => {
      const { data } = await adminApi.users({ limit: 50, search: userSearch || undefined })
      return data as User[]
    },
    enabled: tab === 'users',
    staleTime: 60 * 1000,
  })

  const suspendMutation = useMutation({
    mutationFn: (id: string) => adminApi.suspendUser(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['admin-users'] }); toast.success('User status updated.') },
  })

  const adminToggleMutation = useMutation({
    mutationFn: (id: string) => adminApi.toggleAdmin(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['admin-users'] }); toast.success('User role updated.') },
  })

  // ── Flagged reviews ─────────────────────────────────────────────────────────
  const { data: flaggedReviews, isLoading: reviewsLoading } = useQuery({
    queryKey: ['admin-flagged-reviews'],
    queryFn: async () => { const { data } = await adminApi.flaggedReviews({ limit: 50 }); return data as Review[] },
    enabled: tab === 'reviews',
    staleTime: 60 * 1000,
  })

  const hideReviewMutation = useMutation({
    mutationFn: (id: string) => adminApi.hideReview(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['admin-flagged-reviews'] }); toast.success('Review hidden.') },
  })

  // Chart data
  const chartData = stats ? [
    { name: 'Users', value: stats.total_users, color: '#3b82f6' },
    { name: 'Products', value: stats.total_products, color: '#8b5cf6' },
    { name: 'Reviews', value: stats.total_reviews, color: '#10b981' },
    { name: 'Flagged', value: stats.flagged_reviews, color: '#f59e0b' },
  ] : []

  return (
    <div className="min-h-screen px-4 py-8">
      <div className="mx-auto max-w-7xl space-y-6">
        {/* Header */}
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
          <div className="flex items-center gap-3 mb-1">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center">
              <Shield className="w-5 h-5 text-white" />
            </div>
            <h1 className="text-2xl font-bold text-white">Admin Panel</h1>
          </div>
          <p className="text-slate-400 text-sm">Manage products, users, and review moderation</p>
        </motion.div>

        {/* Tabs */}
        <div className="flex gap-2 p-1.5 rounded-xl bg-white/5 border border-white/10 w-fit">
          <TabButton active={tab === 'overview'} onClick={() => setTab('overview')}>Overview</TabButton>
          <TabButton active={tab === 'users'} onClick={() => setTab('users')}>Users</TabButton>
          <TabButton active={tab === 'reviews'} onClick={() => setTab('reviews')}>Flagged Reviews</TabButton>
        </div>

        {/* ── Overview tab ──────────────────────────────────────────────────── */}
        {tab === 'overview' && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
            {/* Stat cards */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
              {[
                { icon: Users, label: 'Total Users', value: stats?.total_users ?? '—', color: 'bg-blue-500/20' },
                { icon: Package, label: 'Products', value: stats?.total_products ?? '—', color: 'bg-purple-500/20' },
                { icon: TrendingUp, label: 'Reviews', value: stats?.total_reviews ?? '—', color: 'bg-emerald-500/20' },
                { icon: Flag, label: 'Flagged', value: stats?.flagged_reviews ?? '—', color: 'bg-amber-500/20' },
                { icon: Shield, label: 'Avg Trust', value: stats ? `${stats.average_trust_score}` : '—', color: 'bg-cyan-500/20' },
              ].map((s, i) => (
                <motion.div
                  key={s.label}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.08 }}
                  className="p-4 rounded-2xl border border-white/10 bg-white/5"
                >
                  <div className={cn('w-9 h-9 rounded-xl flex items-center justify-center mb-3', s.color)}>
                    <s.icon className="w-4.5 h-4.5 text-white w-[18px] h-[18px]" />
                  </div>
                  <p className="text-xl font-bold text-white">{s.value.toLocaleString()}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{s.label}</p>
                </motion.div>
              ))}
            </div>

            {/* Analytics chart */}
            <div className="p-6 rounded-2xl border border-white/10 bg-white/5">
              <h2 className="text-sm font-semibold text-white mb-4">Platform Overview</h2>
              <div className="h-52" aria-label="Platform statistics chart">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 4, right: 0, left: -16, bottom: 0 }}>
                    <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{ background: 'rgba(15,23,42,0.95)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px', color: '#f1f5f9' }}
                    />
                    <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                      {chartData.map((d, i) => <Cell key={i} fill={d.color} fillOpacity={0.85} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </motion.div>
        )}

        {/* ── Users tab ─────────────────────────────────────────────────────── */}
        {tab === 'users' && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4">
            <div className="relative max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
              <input
                type="search"
                placeholder="Search by email..."
                value={userSearch}
                onChange={e => setUserSearch(e.target.value)}
                className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-sm text-slate-300 placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
              />
            </div>

            {usersLoading ? (
              <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-16 rounded-xl bg-white/5 animate-pulse" />)}</div>
            ) : (
              <div className="rounded-2xl border border-white/10 overflow-hidden">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-white/10 bg-white/5">
                      <th className="text-left px-4 py-3 text-xs text-slate-400 font-medium">User</th>
                      <th className="text-left px-4 py-3 text-xs text-slate-400 font-medium hidden md:table-cell">Role</th>
                      <th className="text-left px-4 py-3 text-xs text-slate-400 font-medium hidden lg:table-cell">Joined</th>
                      <th className="text-left px-4 py-3 text-xs text-slate-400 font-medium">Status</th>
                      <th className="text-right px-4 py-3 text-xs text-slate-400 font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(users ?? []).map(user => (
                      <tr key={user.id} className="border-b border-white/5 hover:bg-white/5 transition-colors">
                        <td className="px-4 py-3">
                          <div>
                            <p className="text-slate-200 font-medium truncate max-w-[180px]">{user.full_name}</p>
                            <p className="text-xs text-slate-500 truncate max-w-[180px]">{user.email}</p>
                          </div>
                        </td>
                        <td className="px-4 py-3 hidden md:table-cell">
                          <span className={cn('px-2 py-0.5 rounded-full text-xs font-medium', user.role === 'admin' ? 'bg-purple-500/15 text-purple-300 border border-purple-500/20' : 'bg-slate-500/15 text-slate-400')}>
                            {user.role}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500 hidden lg:table-cell">—</td>
                        <td className="px-4 py-3">
                          <span className={cn('px-2 py-0.5 rounded-full text-xs', user.is_active ? 'text-emerald-400 bg-emerald-500/10' : 'text-red-400 bg-red-500/10')}>
                            {user.is_active ? 'Active' : 'Suspended'}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={() => suspendMutation.mutate(user.id)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-amber-400 hover:bg-amber-500/10 transition-all"
                              title={user.is_active ? 'Suspend user' : 'Unsuspend user'}
                            >
                              <Ban className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => adminToggleMutation.mutate(user.id)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-purple-400 hover:bg-purple-500/10 transition-all"
                              title={user.role === 'admin' ? 'Remove admin' : 'Make admin'}
                            >
                              <Crown className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </motion.div>
        )}

        {/* ── Flagged reviews tab ───────────────────────────────────────────── */}
        {tab === 'reviews' && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-3">
            <p className="text-sm text-slate-400">
              Reviews flagged by the AI fake detection model (fake probability &gt; 70%)
            </p>

            {reviewsLoading ? (
              <div className="space-y-2">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-24 rounded-xl bg-white/5 animate-pulse" />)}</div>
            ) : !flaggedReviews || flaggedReviews.length === 0 ? (
              <div className="text-center py-12 rounded-2xl border border-white/10 bg-white/5">
                <Flag className="w-8 h-8 text-slate-600 mx-auto mb-2" />
                <p className="text-slate-500 text-sm">No flagged reviews at this time</p>
              </div>
            ) : (
              flaggedReviews.map((review, i) => (
                <motion.div
                  key={review.id}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.04 }}
                  className="flex items-start gap-4 p-4 rounded-2xl border border-amber-500/20 bg-amber-500/5"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-xs px-2 py-0.5 rounded-full bg-red-500/20 text-red-300 border border-red-500/20 font-medium">
                        {Math.round(review.fake_probability * 100)}% fake
                      </span>
                      <div className="flex">
                        {Array.from({ length: 5 }).map((_, j) => (
                          <span key={j} className={cn('text-xs', j < review.rating ? 'text-amber-400' : 'text-slate-700')}>★</span>
                        ))}
                      </div>
                      <span className="text-xs text-slate-500">{formatRelativeTime(review.created_at)}</span>
                    </div>
                    <p className="text-sm text-slate-300 line-clamp-2">{review.content}</p>
                  </div>
                  <button
                    onClick={() => hideReviewMutation.mutate(review.id)}
                    className="flex-shrink-0 p-2 rounded-xl text-slate-400 hover:text-amber-400 hover:bg-amber-500/10 transition-all"
                    title="Hide review"
                  >
                    <EyeOff className="w-4 h-4" />
                  </button>
                </motion.div>
              ))
            )}
          </motion.div>
        )}
      </div>
    </div>
  )
}
