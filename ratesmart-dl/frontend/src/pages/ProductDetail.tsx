import { useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Star, Shield, Heart, ChevronLeft, AlertTriangle, ExternalLink } from 'lucide-react'
import { toast } from 'sonner'
import { productsApi, reviewsApi, recommendationsApi } from '@/lib/api/client'
import { TrustMeter, PriceComparisonTable } from '@/components/product/ProductCard'
import { SentimentChart, ReviewList } from '@/components/reviews/ReviewList'
import LoadingSpinner from '@/components/common/LoadingSpinner'
import { useAuthStore } from '@/store/authStore'
import { reviewSchema, type ReviewFormData } from '@/lib/validations/schemas'
import type { ProductDetail, Review, Recommendation } from '@/types'
import { cn, formatPrice, formatDate, getProductImages, generateIdempotencyKey, trustScoreColor } from '@/lib/utils/helpers'

export default function ProductDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { isAuthenticated } = useAuthStore()
  const [selectedImage, setSelectedImage] = useState(0)
  const [isFavorited, setIsFavorited] = useState(false)
  const [hoverRating, setHoverRating] = useState(0)

  // ── Product query ───────────────────────────────────────────────────────────
  const { data: product, isLoading, isError } = useQuery({
    queryKey: ['product', id],
    queryFn: async () => {
      const { data } = await productsApi.getById(id!)
      return data as ProductDetail
    },
    enabled: !!id,
    staleTime: 5 * 60 * 1000,
  })

  // ── Recommendations query ───────────────────────────────────────────────────
  const { data: recsData } = useQuery({
    queryKey: ['recommendations', id],
    queryFn: async () => {
      const { data } = await recommendationsApi.get({ product_id: id, limit: 6 })
      return data.recommendations as Recommendation[]
    },
    enabled: !!id,
    staleTime: 5 * 60 * 1000,
  })

  // ── Reviews query (for sentiment chart) ────────────────────────────────────
  const { data: reviews } = useQuery({
    queryKey: ['reviews', id, 0],
    queryFn: async () => {
      const { data } = await reviewsApi.getForProduct(id!, { limit: 100 })
      return data as Review[]
    },
    enabled: !!id,
    staleTime: 2 * 60 * 1000,
  })

  // ── Favorite mutation ───────────────────────────────────────────────────────
  const favMutation = useMutation({
    mutationFn: () => productsApi.toggleFavorite(id!),
    onSuccess: ({ data }) => {
      setIsFavorited(data.favorited)
      toast.success(data.message)
    },
  })

  // ── Review form ─────────────────────────────────────────────────────────────
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors },
  } = useForm<ReviewFormData>({
    resolver: zodResolver(reviewSchema),
    defaultValues: { rating: 0, title: '', content: '' },
  })

  const ratingValue = watch('rating')

  const reviewMutation = useMutation({
    mutationFn: (data: ReviewFormData) =>
      reviewsApi.create({
        product_id: id!,
        rating: data.rating,
        title: data.title || undefined,
        content: data.content,
        idempotency_key: generateIdempotencyKey(),
      }),
    onSuccess: () => {
      toast.success('Review submitted! AI analysis running in background.')
      reset()
      queryClient.invalidateQueries({ queryKey: ['reviews', id] })
      queryClient.invalidateQueries({ queryKey: ['product', id] })
    },
    onError: (error: { response?: { data?: { detail?: string } } }) => {
      toast.error(error?.response?.data?.detail ?? 'Failed to submit review.')
    },
  })

  const images = getProductImages(product?.image_urls ?? null)

  if (isLoading) return <LoadingSpinner />
  if (isError || !product) {
    return (
      <div className="text-center py-20 px-4">
        <AlertTriangle className="w-10 h-10 text-red-400 mx-auto mb-3" />
        <h2 className="text-xl font-semibold text-white mb-2">Product not found</h2>
        <button onClick={() => navigate(-1)} className="text-blue-400 hover:text-blue-300 text-sm">
          ← Go back
        </button>
      </div>
    )
  }

  return (
    <div className="min-h-screen px-4 py-8">
      <div className="mx-auto max-w-7xl">
        {/* Breadcrumb */}
        <nav className="flex items-center gap-2 text-sm text-slate-500 mb-6">
          <button onClick={() => navigate(-1)} className="flex items-center gap-1 hover:text-slate-300 transition-colors">
            <ChevronLeft className="w-4 h-4" />
            Back
          </button>
          <span>/</span>
          {product.category && <Link to={`/search?category=${product.category.slug}`} className="hover:text-slate-300 transition-colors">{product.category.name}</Link>}
          <span>/</span>
          <span className="text-slate-400 truncate max-w-xs">{product.name}</span>
        </nav>

        {/* Main grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-12">
          {/* ── Left: Images + Price comparison ─────────────────────────────── */}
          <div className="lg:col-span-2 space-y-6">
            {/* Image gallery */}
            <div className="space-y-3">
              <div className="aspect-[4/3] relative rounded-2xl overflow-hidden border border-white/10 bg-slate-800/50">
                <motion.img
                  key={selectedImage}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  src={images[selectedImage]}
                  alt={product.name}
                  className="w-full h-full object-contain p-4"
                  onError={e => { (e.target as HTMLImageElement).src = '/placeholder-product.svg' }}
                />
                {/* Favorite button */}
                {isAuthenticated && (
                  <button
                    onClick={() => favMutation.mutate()}
                    className="absolute top-4 right-4 p-2.5 rounded-xl bg-black/40 backdrop-blur-sm hover:bg-black/60 transition-all"
                    aria-label={isFavorited ? 'Remove from favorites' : 'Add to favorites'}
                  >
                    <Heart className={cn('w-5 h-5 transition-colors', isFavorited ? 'fill-red-500 text-red-500' : 'text-white')} />
                  </button>
                )}
              </div>

              {/* Thumbnails */}
              {images.length > 1 && (
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {images.map((img, i) => (
                    <button
                      key={i}
                      onClick={() => setSelectedImage(i)}
                      className={cn(
                        'flex-shrink-0 w-16 h-16 rounded-xl border overflow-hidden transition-all',
                        selectedImage === i ? 'border-blue-500 ring-2 ring-blue-500/30' : 'border-white/10 hover:border-white/30'
                      )}
                    >
                      <img src={img} alt="" className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Price comparison */}
            <section aria-labelledby="price-comparison-heading">
              <h2 id="price-comparison-heading" className="text-lg font-semibold text-white mb-3 flex items-center gap-2">
                <ExternalLink className="w-5 h-5 text-blue-400" />
                Price Comparison
              </h2>
              <PriceComparisonTable rows={product.price_comparison ?? []} />
            </section>

            {/* Sentiment chart */}
            <section aria-labelledby="sentiment-heading">
              <h2 id="sentiment-heading" className="text-lg font-semibold text-white mb-3">
                Review Sentiment
              </h2>
              <div className="p-5 rounded-2xl border border-white/10 bg-white/5">
                <SentimentChart reviews={reviews ?? []} />
              </div>
            </section>
          </div>

          {/* ── Right: Product info + Trust meter ───────────────────────────── */}
          <div className="space-y-5">
            {/* Product info card */}
            <div className="p-5 rounded-2xl border border-white/10 bg-white/5 space-y-4">
              {product.category && (
                <span className="inline-block px-2.5 py-0.5 rounded-full text-xs text-blue-300 bg-blue-500/10 border border-blue-500/20">
                  {product.category.icon} {product.category.name}
                </span>
              )}
              <h1 className="text-xl font-bold text-white leading-snug">{product.name}</h1>

              {product.brand && (
                <p className="text-sm text-slate-400">by <span className="text-slate-200">{product.brand}</span></p>
              )}

              {/* Rating row */}
              <div className="flex items-center gap-2">
                <div className="flex">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star key={i} className={cn('w-4 h-4', i < Math.round(product.average_rating) ? 'text-amber-400 fill-amber-400' : 'text-slate-600')} />
                  ))}
                </div>
                <span className="text-sm font-medium text-white">{product.average_rating.toFixed(1)}</span>
                <span className="text-sm text-slate-400">({product.review_count} reviews)</span>
              </div>

              {/* Price */}
              <div>
                <p className="text-3xl font-bold text-white">{formatPrice(product.base_price)}</p>
                <p className="text-xs text-slate-500 mt-0.5">Base price • compare above for best deal</p>
              </div>

              {/* Fake review indicator */}
              {product.fake_review_probability > 0.3 && (
                <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20">
                  <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
                  <p className="text-xs text-amber-300">
                    {Math.round(product.fake_review_probability * 100)}% of reviews flagged as potentially fake
                  </p>
                </div>
              )}

              {product.description && (
                <p className="text-sm text-slate-400 leading-relaxed">{product.description}</p>
              )}

              <div className="text-xs text-slate-600 pt-2 border-t border-white/5">
                Listed {formatDate(product.created_at)} · {product.view_count.toLocaleString()} views
              </div>
            </div>

            {/* Trust score card */}
            <div className="p-5 rounded-2xl border border-white/10 bg-white/5">
              <h2 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
                <Shield className="w-4 h-4 text-blue-400" />
                Trust Score Breakdown
              </h2>
              <TrustMeter
                score={product.trust_score}
                fakeProbability={product.fake_review_probability}
                sentimentScore={product.sentiment_score}
                reviewCount={product.review_count}
                size="lg"
              />
            </div>

            {/* Recommendations sidebar */}
            {recsData && recsData.length > 0 && (
              <div className="p-5 rounded-2xl border border-white/10 bg-white/5">
                <h2 className="text-sm font-semibold text-white mb-3">Similar Products</h2>
                <div className="space-y-3">
                  {recsData.slice(0, 4).map(rec => (
                    <Link
                      key={rec.product_id}
                      to={`/product/${rec.product_id}`}
                      className="flex items-center gap-3 p-2.5 rounded-xl hover:bg-white/5 transition-colors group"
                    >
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-slate-300 group-hover:text-white truncate transition-colors">{rec.name}</p>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="text-xs text-slate-500">{formatPrice(rec.base_price)}</span>
                          <span className={cn('text-xs font-medium', trustScoreColor(rec.trust_score))}>
                            {Math.round(rec.trust_score)}
                          </span>
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ── Reviews section ──────────────────────────────────────────────── */}
        <section aria-labelledby="reviews-heading" className="space-y-6">
          <h2 id="reviews-heading" className="text-xl font-bold text-white">Customer Reviews</h2>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Review form */}
            <div>
              {isAuthenticated ? (
                <div className="p-5 rounded-2xl border border-white/10 bg-white/5 space-y-4">
                  <h3 className="text-sm font-semibold text-white">Write a Review</h3>
                  <form onSubmit={handleSubmit(data => reviewMutation.mutate(data))} className="space-y-4">
                    {/* Star rating picker */}
                    <div>
                      <label className="block text-xs text-slate-400 mb-2">Your Rating *</label>
                      <div className="flex gap-1" role="group" aria-label="Rate this product">
                        {[1, 2, 3, 4, 5].map(star => (
                          <button
                            key={star}
                            type="button"
                            onClick={() => setValue('rating', star, { shouldValidate: true })}
                            onMouseEnter={() => setHoverRating(star)}
                            onMouseLeave={() => setHoverRating(0)}
                            aria-label={`${star} star${star > 1 ? 's' : ''}`}
                          >
                            <Star className={cn('w-7 h-7 transition-colors', (hoverRating || ratingValue) >= star ? 'text-amber-400 fill-amber-400' : 'text-slate-600')} />
                          </button>
                        ))}
                      </div>
                      {errors.rating && <p className="text-xs text-red-400 mt-1">Please select a rating</p>}
                    </div>

                    {/* Title */}
                    <div>
                      <label htmlFor="review-title" className="block text-xs text-slate-400 mb-1.5">Title</label>
                      <input
                        id="review-title"
                        {...register('title')}
                        placeholder="Summarize your experience"
                        className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-white/10 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                      />
                    </div>

                    {/* Content */}
                    <div>
                      <label htmlFor="review-content" className="block text-xs text-slate-400 mb-1.5">Review *</label>
                      <textarea
                        id="review-content"
                        {...register('content')}
                        rows={4}
                        placeholder="Share your experience with this product..."
                        className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-white/10 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500/40 resize-none"
                      />
                      {errors.content && <p className="text-xs text-red-400 mt-1">{errors.content.message}</p>}
                    </div>

                    <button
                      type="submit"
                      disabled={reviewMutation.isPending}
                      className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-medium transition-colors"
                    >
                      {reviewMutation.isPending ? 'Submitting...' : 'Submit Review'}
                    </button>
                  </form>
                </div>
              ) : (
                <div className="p-5 rounded-2xl border border-white/10 bg-white/5 text-center">
                  <Star className="w-8 h-8 text-slate-600 mx-auto mb-3" />
                  <p className="text-sm text-slate-400 mb-4">Sign in to write a review</p>
                  <Link
                    to="/login"
                    className="inline-block px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors"
                  >
                    Log in
                  </Link>
                </div>
              )}
            </div>

            {/* Review list */}
            <div className="lg:col-span-2">
              <ReviewList productId={id!} />
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
