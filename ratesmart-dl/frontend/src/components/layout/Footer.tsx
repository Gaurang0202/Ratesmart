import { Link } from 'react-router-dom'
import { Star, Github, Twitter } from 'lucide-react'

export default function Footer() {
  return (
    <footer className="mt-auto border-t border-white/10 bg-slate-950/80 backdrop-blur-sm">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-md bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center">
              <Star className="w-3 h-3 text-white" />
            </div>
            <span className="text-sm font-semibold text-white">
              Rate<span className="text-blue-400">Smart</span>-DL
            </span>
          </div>

          <p className="text-xs text-slate-500 order-last sm:order-none">
            © {new Date().getFullYear()} RateSmart-DL · AI-powered product intelligence
          </p>

          <div className="flex items-center gap-4 text-xs text-slate-500">
            <Link to="/search" className="hover:text-slate-300 transition-colors">Search</Link>
            <a
              href="/api/v1/docs"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-slate-300 transition-colors"
            >
              API Docs
            </a>
            <a
              href="https://github.com"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="GitHub"
              className="hover:text-slate-300 transition-colors"
            >
              <Github className="w-4 h-4" />
            </a>
          </div>
        </div>
      </div>
    </footer>
  )
}
