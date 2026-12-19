import { motion } from 'framer-motion'
import { Link } from 'react-router-dom'
import { Star, Shield, Heart, TrendingUp } from 'lucide-react'
import type { Product, PriceComparisonRow } from '@/types'
import { formatPrice, trustScoreColor, trustScoreLabel, cn, getProductImages } from '@/lib/utils/helpers'

// ── ProductCard ───────────────────────────────────────────────────────────────

interface ProductCardProps {
  product: Product
  onFavorite?: (id: string) => void
  isFavorited?: boolean
}

export function ProductCard({ product, onFavorite, isFavorited }: ProductCardProps) {
  const images = getProductImages(product.image_urls)
  const trustColor = trustScoreColor(product.trust_score)

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -4 }}
      transition={{ duration: 0.2 }}
      className="group relative rounded-2xl border border-white/10 bg-white/5 backdrop-blur-sm overflow-hidden hover:border-blue-500/30 transition-all duration-300 hover:shadow-lg hover:shadow-blue-500/5"
    >
      {/* Image */}
      <div className="relative aspect-square bg-slate-800/50 overflow-hidden">
        <img
          src={images[0]}
          alt={product.name}
          loading="lazy"
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
          onError={e => { (e.target as HTMLImageElement).src = '/placeholder-product.svg' }}
        />
        {/* Favorite button */}
        {onFavorite && (
          <button
            onClick={e => { e.preventDefault(); onFavorite(product.id) }}
            aria-label={isFavorited ? 'Remove from favorites' : 'Add to favorites'}
            className="absolute top-2 right-2 p-1.5 rounded-full bg-black/50 backdrop-blur-sm opacity-0 group-hover:opacity-100 transition-opacity hover:scale-110"
          >
            <Heart
              className={cn('w-4 h-4 transition-colors', isFavorited ? 'fill-red-500 text-red-500' : 'text-white')}
            />
          </button>
        )}
        {/* Trust badge */}
        <div className={cn(
          'absolute top-2 left-2 flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium backdrop-blur-sm',
          product.trust_score >= 70 ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/20' :
          product.trust_score >= 40 ? 'bg-amber-500/20 text-amber-300 border border-amber-500/20' :
          'bg-red-500/20 text-red-300 border border-red-500/20'
        )}>
          <Shield className="w-3 h-3" />
          {Math.round(product.trust_score)}
        </div>
      </div>

      <Link to={`/product/${product.id}`} className="block p-4">
        {/* Category */}
        {product.category && (
          <p className="text-xs text-slate-500 mb-1">{product.category.name}</p>
        )}
        {/* Name */}
        <h3 className="text-sm font-medium text-slate-200 line-clamp-2 mb-2 group-hover:text-white transition-colors">
          {product.name}
        </h3>
        {/* Rating */}
        <div className="flex items-center gap-1 mb-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Star
              key={i}
              className={cn(
                'w-3.5 h-3.5',
                i < Math.round(product.average_rating) ? 'text-amber-400 fill-amber-400' : 'text-slate-600'
              )}
            />
          ))}
          <span className="text-xs text-slate-400 ml-1">({product.review_count})</span>
        </div>
        {/* Price and trust */}
        <div className="flex items-center justify-between">
          <span className="text-base font-bold text-white">{formatPrice(product.base_price)}</span>
          <span className={cn('text-xs font-medium', trustColor)}>
            {trustScoreLabel(product.trust_score)}
          </span>
        </div>
      </Link>
    </motion.div>
  )
}

// ── TrustMeter ────────────────────────────────────────────────────────────────

interface TrustMeterProps {
  score: number
  fakeProbability: number
  sentimentScore: number
  reviewCount: number
  size?: 'sm' | 'md' | 'lg'
}

export function TrustMeter({ score, fakeProbability, sentimentScore, reviewCount, size = 'md' }: TrustMeterProps) {
  const radius = size === 'lg' ? 54 : size === 'md' ? 44 : 32
  const strokeWidth = size === 'lg' ? 8 : 6
  const circumference = 2 * Math.PI * radius
  const progress = (score / 100) * circumference * 0.75 // 270deg arc

  const color = score >= 70 ? '#22c55e' : score >= 40 ? '#f59e0b' : '#ef4444'
  const svgSize = (radius + strokeWidth) * 2

  return (
    <div className="flex flex-col items-center gap-3">
      {/* Radial gauge */}
      <div className="relative">
        <svg
          width={svgSize}
          height={svgSize}
          viewBox={`0 0 ${svgSize} ${svgSize}`}
          className="rotate-[135deg]"
          aria-label={`Trust score: ${Math.round(score)} out of 100`}
        >
          {/* Background track */}
          <circle
            cx={svgSize / 2}
            cy={svgSize / 2}
            r={radius}
            fill="none"
            stroke="rgba(255,255,255,0.08)"
            strokeWidth={strokeWidth}
            strokeDasharray={`${circumference * 0.75} ${circumference * 0.25}`}
            strokeLinecap="round"
          />
          {/* Progress */}
          <circle
            cx={svgSize / 2}
            cy={svgSize / 2}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeDasharray={`${progress} ${circumference - progress}`}
            strokeLinecap="round"
            style={{ transition: 'stroke-dasharray 1s ease' }}
          />
        </svg>
        {/* Score text */}
        <div className="absolute inset-0 flex flex-col items-center justify-center -rotate-0">
          <span className="text-2xl font-bold text-white" style={{ color }}>
            {Math.round(score)}
          </span>
          <span className="text-xs text-slate-400">/ 100</span>
        </div>
      </div>

      {/* Breakdown bars */}
      <div className="w-full space-y-2">
        <BreakdownBar label="Authenticity" value={(1 - fakeProbability) * 100} color="blue" />
        <BreakdownBar label="Sentiment" value={sentimentScore * 100} color="purple" />
        <BreakdownBar label="Volume" value={Math.min(100, reviewCount)} color="emerald" />
      </div>
    </div>
  )
}

function BreakdownBar({ label, value, color }: { label: string; value: number; color: string }) {
  const colorMap: Record<string, string> = {
    blue: 'bg-blue-500',
    purple: 'bg-purple-500',
    emerald: 'bg-emerald-500',
  }
  return (
    <div>
      <div className="flex justify-between text-xs mb-1">
        <span className="text-slate-400">{label}</span>
        <span className="text-slate-300">{Math.round(value)}%</span>
      </div>
      <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${Math.min(100, Math.round(value))}%` }}
          transition={{ duration: 0.8, ease: 'easeOut' }}
          className={cn('h-full rounded-full', colorMap[color] ?? 'bg-blue-500')}
        />
      </div>
    </div>
  )
}

// ── PriceComparisonTable ──────────────────────────────────────────────────────

interface PriceComparisonTableProps {
  rows: PriceComparisonRow[]
}

export function PriceComparisonTable({ rows }: PriceComparisonTableProps) {
  if (rows.length === 0) {
    return (
      <div className="text-center py-8 text-slate-500">
        <TrendingUp className="w-8 h-8 mx-auto mb-2 opacity-30" />
        <p>Price data unavailable</p>
      </div>
    )
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-white/10">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-white/10 bg-white/5">
            <th className="text-left px-4 py-3 text-slate-400 font-medium">Marketplace</th>
            <th className="text-right px-4 py-3 text-slate-400 font-medium">Price</th>
            <th className="text-right px-4 py-3 text-slate-400 font-medium">Shipping</th>
            <th className="text-right px-4 py-3 text-slate-400 font-medium">Total</th>
            <th className="text-center px-4 py-3 text-slate-400 font-medium">Stock</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr
              key={`${row.marketplace}-${i}`}
              className={cn(
                'border-b border-white/5 transition-colors hover:bg-white/5',
                row.is_best_deal && 'bg-emerald-500/5',
              )}
            >
              <td className="px-4 py-3">
                <div className="flex items-center gap-2">
                  {row.is_best_deal && (
                    <span className="px-1.5 py-0.5 text-xs rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/20 font-medium">
                      Best
                    </span>
                  )}
                  {row.marketplace_url ? (
                    <a
                      href={row.marketplace_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-400 hover:text-blue-300 transition-colors"
                    >
                      {row.marketplace}
                    </a>
                  ) : (
                    <span className="text-slate-300">{row.marketplace}</span>
                  )}
                </div>
              </td>
              <td className="px-4 py-3 text-right text-slate-200">{formatPrice(row.price)}</td>
              <td className="px-4 py-3 text-right text-slate-400">
                {row.shipping_cost === 0 ? <span className="text-emerald-400 text-xs">Free</span> : formatPrice(row.shipping_cost)}
              </td>
              <td className={cn('px-4 py-3 text-right font-semibold', row.is_best_deal ? 'text-emerald-400' : 'text-white')}>
                {formatPrice(row.total_price)}
              </td>
              <td className="px-4 py-3 text-center">
                <span className={cn('px-2 py-0.5 rounded-full text-xs font-medium', row.in_stock ? 'bg-emerald-500/10 text-emerald-400' : 'bg-red-500/10 text-red-400')}>
                  {row.in_stock ? 'In Stock' : 'Out'}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
