import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const { login } = useAuth()
  const navigate = useNavigate()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await login(email, password)
      navigate('/chats')
    } catch (err: any) {
      setError(err.response?.data?.message || 'Login failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-login flex items-center justify-center p-4 relative overflow-hidden">
      {/* Glow effects */}
      <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-cyan-500/10 rounded-full blur-3xl"></div>
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl"></div>

      <div className="relative w-full max-w-md">
        <div className="glass rounded-3xl p-8 shadow-2xl shadow-cyan-500/5 border border-white/5">
          {/* Logo */}
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-cyan-400 to-blue-500 mb-4 shadow-lg shadow-cyan-500/30">
              <svg className="w-8 h-8 text-white" fill="currentColor" viewBox="0 0 24 24">
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 14H9V8h2v8zm4 0h-2V8h2v8z"/>
                <circle cx="12" cy="12" r="3" fill="white" opacity="0.9"/>
              </svg>
            </div>
            <h1 className="text-3xl font-bold text-white tracking-tight">
              Collab<span className="text-cyan-400">X</span>
            </h1>
            <p className="text-xs text-slate-500 uppercase tracking-[0.2em] mt-1">
              Connect · Collaborate · Create
            </p>
          </div>

          <h2 className="text-xl font-semibold text-white text-center mb-1">Welcome Back!</h2>
          <p className="text-sm text-slate-400 text-center mb-6">Login to continue your collaboration</p>

          {error && (
            <div className="bg-red-500/10 border border-red-500/20 text-red-400 text-sm px-4 py-3 rounded-xl mb-4">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500">👤</span>
                <input
                  type="email" value={email} onChange={e => setEmail(e.target.value)} required
                  placeholder="Email or Username"
                  className="w-full pl-11 pr-4 py-3 bg-dark-300 border border-dark-100 rounded-xl text-white placeholder-slate-500 outline-none focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/30 transition"
                />
              </div>
            </div>
            <div>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500">🔒</span>
                <input
                  type="password" value={password} onChange={e => setPassword(e.target.value)} required
                  placeholder="Password"
                  className="w-full pl-11 pr-4 py-3 bg-dark-300 border border-dark-100 rounded-xl text-white placeholder-slate-500 outline-none focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/30 transition"
                />
              </div>
            </div>

            <button type="submit" disabled={loading}
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-500 text-white font-semibold shadow-lg shadow-cyan-500/25 hover:opacity-90 transition disabled:opacity-50">
              {loading ? 'Logging in...' : 'Login'}
            </button>
          </form>

          <div className="flex items-center gap-3 my-6">
            <div className="flex-1 h-px bg-dark-100"></div>
            <span className="text-xs text-slate-500">or continue with</span>
            <div className="flex-1 h-px bg-dark-100"></div>
          </div>

          <div className="flex justify-center gap-4">
            {['G', 'M', 'A'].map((l, i) => (
              <button key={i} className="w-12 h-12 rounded-full bg-dark-300 border border-dark-100 flex items-center justify-center text-slate-400 hover:border-cyan-500/30 hover:text-white transition text-sm font-bold">
                {l}
              </button>
            ))}
          </div>

          <p className="text-center text-sm text-slate-400 mt-6">
            Don't have an account?{' '}
            <Link to="/register" className="text-cyan-400 hover:underline font-medium">Sign Up</Link>
          </p>
        </div>
      </div>
    </div>
  )
}
