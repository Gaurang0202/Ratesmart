// ── Auth ──────────────────────────────────────────────────────────────────────

export interface User {
  id: string
  email: string
  full_name: string
  role: 'user' | 'admin'
  avatar_url: string | null
  is_active: boolean
  is_verified: boolean
}

export interface AuthTokens {
  access_token: string
  token_type: string
  expires_in: number
  refresh_token: string
}

export interface LoginRequest {
  email: string
  password: string
}

export interface RegisterRequest {
  email: string
  password: string
  full_name: string
}

// ── Product ───────────────────────────────────────────────────────────────────

export interface Category {
  id: string
  name: string
  slug: string
  icon: string | null
}

export interface PriceComparisonRow {
  marketplace: string
  marketplace_url: string | null
  price: number
  shipping_cost: number
  total_price: number
  currency: string
  in_stock: boolean
  is_best_deal: boolean
}

export interface Product {
  id: string
  name: string
  description: string | null
  brand: string | null
  model: string | null
  base_price: number
  image_urls: string | null
  category: Category | null
  average_rating: number
  review_count: number
  view_count: number
  trust_score: number
  fake_review_probability: number
  sentiment_score: number
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface ProductDetail extends Product {
  price_comparison: PriceComparisonRow[]
}

export interface SearchResult {
  items: Product[]
  next_cursor: string | null
  has_more: boolean
}

// ── Review ────────────────────────────────────────────────────────────────────

export interface Review {
  id: string
  user_id: string
  product_id: string
  rating: number
  title: string | null
  content: string
  image_url: string | null
  sentiment_label: 'POSITIVE' | 'NEGATIVE' | 'NEUTRAL' | null
  sentiment_score: number | null
  fake_probability: number
  is_flagged: boolean
  is_verified_purchase: boolean
  created_at: string
  updated_at: string
  user_name: string | null
  user_avatar: string | null
}

export interface FakeScoreResponse {
  review_id: string
  fake_probability: number
  is_flagged: boolean
  explanation: string
}

export interface ReviewCreate {
  product_id: string
  rating: number
  title?: string
  content: string
  idempotency_key?: string
}

// ── Recommendation ────────────────────────────────────────────────────────────

export interface Recommendation {
  product_id: string
  name: string
  trust_score: number
  average_rating: number
  base_price: number
  score: number
  source: 'ncf' | 'content_based' | 'popularity'
}

// ── Dashboard ─────────────────────────────────────────────────────────────────

export interface UserStats {
  review_count: number
  favorites_count: number
  member_since: string
}

// ── Admin ─────────────────────────────────────────────────────────────────────

export interface AdminStats {
  total_users: number
  total_products: number
  total_reviews: number
  flagged_reviews: number
  average_trust_score: number
}

// ── Common ────────────────────────────────────────────────────────────────────

export interface ApiError {
  error: boolean
  detail: string
}

export type SortOption = 'price_asc' | 'price_desc' | 'rating' | 'trust' | 'newest'

export interface SearchParams {
  q?: string
  category?: string
  min_price?: number
  max_price?: number
  min_rating?: number
  min_trust?: number
  sort_by?: SortOption
  cursor?: string
  limit?: number
}
