import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { motion } from 'framer-motion'
import { Star, Mail, Lock, Eye, EyeOff, User, ArrowRight } from 'lucide-react'
import { useState } from 'react'
import { loginSchema, registerSchema, type LoginFormData, type RegisterFormData } from '@/lib/validations/schemas'
import { useAuth } from '@/hooks/useAuth'
import { cn } from '@/lib/utils/helpers'

function AuthShell({ children, title, subtitle }: { children: React.ReactNode; title: string; subtitle: string }) {
  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-4 py-12">
      {/* Background glow */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/3 left-1/2 -translate-x-1/2 w-96 h-96 bg-blue-600/10 rounded-full blur-3xl" />
        <div className="absolute top-1/2 left-1/3 w-64 h-64 bg-purple-600/8 rounded-full blur-3xl" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative w-full max-w-md"
      >
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center mx-auto mb-4">
            <Star className="w-6 h-6 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-white">{title}</h1>
          <p className="text-sm text-slate-400 mt-1">{subtitle}</p>
        </div>

        <div className="p-7 rounded-2xl border border-white/10 bg-white/5 backdrop-blur-xl shadow-glass">
          {children}
        </div>
      </motion.div>
    </div>
  )
}

function InputField({
  label,
  id,
  error,
  icon: Icon,
  type = 'text',
  placeholder,
  registration,
}: {
  label: string
  id: string
  error?: string
  icon: React.ElementType
  type?: string
  placeholder?: string
  registration: object
}) {
  const [showPw, setShowPw] = useState(false)
  const isPassword = type === 'password'
  const inputType = isPassword ? (showPw ? 'text' : 'password') : type

  return (
    <div>
      <label htmlFor={id} className="block text-sm text-slate-300 mb-1.5 font-medium">{label}</label>
      <div className="relative">
        <Icon className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
        <input
          id={id}
          type={inputType}
          placeholder={placeholder}
          {...registration}
          className={cn(
            'w-full pl-10 pr-10 py-2.5 rounded-xl bg-slate-800/80 border text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500/40 transition-all',
            error ? 'border-red-500/50 focus:border-red-500/50' : 'border-white/10 focus:border-blue-500/50'
          )}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShowPw(!showPw)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition-colors"
            aria-label={showPw ? 'Hide password' : 'Show password'}
          >
            {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        )}
      </div>
      {error && <p className="text-xs text-red-400 mt-1">{error}</p>}
    </div>
  )
}

// ── Login ─────────────────────────────────────────────────────────────────────

export default function Login() {
  const { login, isLoggingIn } = useAuth()
  const { register, handleSubmit, formState: { errors } } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
  })

  return (
    <AuthShell title="Welcome back" subtitle="Sign in to your RateSmart account">
      <form onSubmit={handleSubmit(data => login(data))} className="space-y-4" noValidate>
        <InputField
          label="Email"
          id="email"
          icon={Mail}
          type="email"
          placeholder="you@example.com"
          error={errors.email?.message}
          registration={register('email')}
        />
        <InputField
          label="Password"
          id="password"
          icon={Lock}
          type="password"
          placeholder="Your password"
          error={errors.password?.message}
          registration={register('password')}
        />

        <div className="flex justify-end">
          <Link to="/forgot-password" className="text-xs text-blue-400 hover:text-blue-300 transition-colors">
            Forgot password?
          </Link>
        </div>

        <button
          type="submit"
          disabled={isLoggingIn}
          className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors mt-2"
        >
          {isLoggingIn ? (
            <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          ) : (
            <>Sign in <ArrowRight className="w-4 h-4" /></>
          )}
        </button>

        <p className="text-center text-sm text-slate-400 pt-2">
          Don't have an account?{' '}
          <Link to="/register" className="text-blue-400 hover:text-blue-300 font-medium transition-colors">
            Sign up
          </Link>
        </p>

        {/* Demo credentials */}
        <div className="mt-4 p-3 rounded-xl bg-white/5 border border-white/10">
          <p className="text-xs text-slate-500 mb-1.5 font-medium">Demo credentials:</p>
          <p className="text-xs text-slate-400">User: <span className="text-slate-300">demo@ratesmart.ai</span> / <span className="text-slate-300">Demo@1234!</span></p>
          <p className="text-xs text-slate-400">Admin: <span className="text-slate-300">admin@ratesmart.ai</span> / <span className="text-slate-300">Admin@123!</span></p>
        </div>
      </form>
    </AuthShell>
  )
}

// ── Register (exported separately so it can be lazy loaded) ───────────────────
export function Register() {
  const { register: signup, isRegistering } = useAuth()
  const { register, handleSubmit, formState: { errors } } = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
  })

  return (
    <AuthShell title="Create account" subtitle="Join RateSmart to track trusted products">
      <form onSubmit={handleSubmit(data => signup(data))} className="space-y-4" noValidate>
        <InputField
          label="Full Name"
          id="full_name"
          icon={User}
          placeholder="Arjun Sharma"
          error={errors.full_name?.message}
          registration={register('full_name')}
        />
        <InputField
          label="Email"
          id="email"
          icon={Mail}
          type="email"
          placeholder="you@example.com"
          error={errors.email?.message}
          registration={register('email')}
        />
        <InputField
          label="Password"
          id="password"
          icon={Lock}
          type="password"
          placeholder="Min 8 chars, 1 uppercase, 1 number, 1 special"
          error={errors.password?.message}
          registration={register('password')}
        />
        <InputField
          label="Confirm Password"
          id="confirmPassword"
          icon={Lock}
          type="password"
          placeholder="Repeat password"
          error={errors.confirmPassword?.message}
          registration={register('confirmPassword')}
        />

        <button
          type="submit"
          disabled={isRegistering}
          className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors mt-2"
        >
          {isRegistering ? (
            <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          ) : (
            <>Create account <ArrowRight className="w-4 h-4" /></>
          )}
        </button>

        <p className="text-center text-sm text-slate-400 pt-2">
          Already have an account?{' '}
          <Link to="/login" className="text-blue-400 hover:text-blue-300 font-medium transition-colors">
            Sign in
          </Link>
        </p>
      </form>
    </AuthShell>
  )
}
