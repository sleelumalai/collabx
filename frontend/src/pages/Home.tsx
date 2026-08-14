import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import api from '../api/axios'
import { Link } from 'react-router-dom'

export default function Home() {
  const { user } = useAuth()
  const [health, setHealth] = useState<any>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api.get('/health').then(res => setHealth(res.data)).catch(() => setError('Backend not connected'))
  }, [])

  return (
    <div className="space-y-6">
      <div className="bg-dark-300 rounded-2xl shadow-sm border border-dark-100 p-8 text-center">
        <h1 className="text-3xl font-bold text-white mb-2">Welcome to CollabX 🚀</h1>
        <p className="text-gray-600 mb-6">Your collaborative social media platform</p>
        {user ? (
          <div className="space-y-3">
            <div className="bg-sky-50 rounded-xl p-4 inline-block">
              <p className="text-sky-800">Logged in as <strong>@{user.username}</strong></p>
            </div>
            <div>
              <Link to="/feed" className="inline-block px-6 py-3 bg-sky-500 hover:bg-sky-600 text-white font-medium rounded-xl transition">
                Go to Feed →
              </Link>
            </div>
          </div>
        ) : (
          <div className="flex gap-3 justify-center">
            <Link to="/register" className="px-6 py-3 bg-sky-500 hover:bg-sky-600 text-white font-medium rounded-xl">Get Started</Link>
            <Link to="/login" className="px-6 py-3 border border-gray-300 rounded-xl">Login</Link>
          </div>
        )}
      </div>

      {error ? (
        <div className="bg-red-50 text-red-700 px-4 py-3 rounded-lg text-sm">❌ {error}</div>
      ) : health && (
        <div className="bg-green-50 text-green-700 px-4 py-3 rounded-lg text-sm">
          ✅ Backend running · MongoDB: {health.mongodb}
        </div>
      )}

      {user && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            { to: '/feed', icon: '📝', label: 'Feed' },
            { to: '/chats', icon: '💬', label: 'Chats' },
            { to: '/search', icon: '🔍', label: 'Search' },
            { to: '/notifications', icon: '🔔', label: 'Notifs' },
          ].map(i => (
            <Link key={i.to} to={i.to} className="bg-dark-300 rounded-xl border p-4 text-center hover:shadow-md transition">
              <div className="text-2xl mb-1">{i.icon}</div>
              <p className="text-sm font-medium">{i.label}</p>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
