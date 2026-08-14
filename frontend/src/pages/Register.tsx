import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function Register() {
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const { register } = useAuth()
  const navigate = useNavigate()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await register(username, email, password, fullName)
      navigate('/chats')
    } catch (err: any) {
      setError(err.response?.data?.message || 'Registration failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-login flex items-center justify-center p-4 relative overflow-hidden">
      <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-cyan-500/10 rounded-full blur-3xl"></div>
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl"></div>

      <div className="relative w-full max-w-md">
        <div className="glass rounded-3xl p-8 shadow-2xl border border-white/5">
          <div className="text-center mb-6">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-br from-cyan-400 to-blue-500 mb-3 shadow-lg shadow-cyan-500/30">
              <span className="text-white font-bold text-xl">C</span>
            </div>
            <h1 className="text-2xl font-bold text-white">Join Collab<span className="text-cyan-400">X</span></h1>
            <p className="text-sm text-slate-400 mt-1">Create your account</p>
          </div>

          {error && (
            <div className="bg-red-500/10 border border-red-500/20 text-red-400 text-sm px-4 py-3 rounded-xl mb-4">{error}</div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3">
            {[
              { val: username, set: setUsername, ph: 'Username', type: 'text' },
              { val: fullName, set: setFullName, ph: 'Full Name', type: 'text' },
              { val: email, set: setEmail, ph: 'Email', type: 'email' },
              { val: password, set: setPassword, ph: 'Password', type: 'password' },
            ].map((f, i) => (
              <input key={i} type={f.type} value={f.val} onChange={e => f.set(e.target.value)}
                required={f.ph !== 'Full Name'} placeholder={f.ph}
                className="w-full px-4 py-3 bg-dark-300 border border-dark-100 rounded-xl text-white placeholder-slate-500 outline-none focus:border-cyan-500/50 transition"
              />
            ))}
            <button type="submit" disabled={loading}
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-500 text-white font-semibold shadow-lg shadow-cyan-500/25 hover:opacity-90 transition disabled:opacity-50 mt-2">
              {loading ? 'Creating...' : 'Create Account'}
            </button>
          </form>

          <p className="text-center text-sm text-slate-400 mt-5">
            Already have an account? <Link to="/login" className="text-cyan-400 hover:underline font-medium">Login</Link>
          </p>
        </div>
      </div>
    </div>
  )
}
