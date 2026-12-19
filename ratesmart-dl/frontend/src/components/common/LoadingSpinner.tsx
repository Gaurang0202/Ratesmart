import { motion } from 'framer-motion'
import { AlertTriangle, RefreshCw } from 'lucide-react'
import type { FallbackProps } from 'react-error-boundary'

// ── LoadingSpinner ─────────────────────────────────────────────────────────────

export default function LoadingSpinner({ fullScreen = false }: { fullScreen?: boolean }) {
  if (fullScreen) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm z-50" role="status" aria-label="Loading">
        <SpinnerSvg />
      </div>
    )
  }
  return (
    <div className="flex items-center justify-center py-12" role="status" aria-label="Loading">
      <SpinnerSvg />
    </div>
  )
}

function SpinnerSvg() {
  return (
    <motion.div
      animate={{ rotate: 360 }}
      transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
      className="w-10 h-10 rounded-full border-2 border-blue-500/20 border-t-blue-500"
    />
  )
}

// ── ErrorFallback ─────────────────────────────────────────────────────────────

export function ErrorFallback({ error, resetErrorBoundary }: FallbackProps) {
  return (
    <div className="flex flex-col items-center justify-center py-24 px-4 text-center" role="alert">
      <div className="w-14 h-14 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center mb-4">
        <AlertTriangle className="w-7 h-7 text-red-400" />
      </div>
      <h2 className="text-xl font-semibold text-white mb-2">Something went wrong</h2>
      <p className="text-sm text-slate-400 mb-6 max-w-sm">{error?.message ?? 'An unexpected error occurred.'}</p>
      <button
        onClick={resetErrorBoundary}
        className="flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm transition-colors"
      >
        <RefreshCw className="w-4 h-4" />
        Try again
      </button>
    </div>
  )
}

// ── SkeletonCard ──────────────────────────────────────────────────────────────

export function SkeletonCard() {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/5 overflow-hidden animate-pulse" aria-hidden="true">
      <div className="aspect-square bg-white/5" />
      <div className="p-4 space-y-3">
        <div className="h-3 bg-white/5 rounded w-1/3" />
        <div className="h-4 bg-white/5 rounded w-3/4" />
        <div className="h-4 bg-white/5 rounded w-1/2" />
        <div className="h-5 bg-white/5 rounded w-1/4" />
      </div>
    </div>
  )
}

export function SkeletonGrid({ count = 8 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4" aria-label="Loading products" aria-busy="true">
      {Array.from({ length: count }).map((_, i) => <SkeletonCard key={i} />)}
    </div>
  )
}


