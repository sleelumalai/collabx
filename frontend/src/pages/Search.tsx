import { useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../api/axios'

interface UserResult {
  _id: string
  username: string
  fullName: string
  profilePic?: string
  bio?: string
}

export default function Search() {
  const [query, setQuery] = useState('')
  const [users, setUsers] = useState<UserResult[]>([])
  const [loading, setLoading] = useState(false)

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!query.trim()) return
    setLoading(true)
    try {
      const res = await api.get(`/social/users/search?q=${encodeURIComponent(query)}`)
      setUsers(res.data.users)
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-white">Search People</h1>

      <form onSubmit={handleSearch} className="flex gap-2">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by username or name..."
          className="flex-1 px-4 py-2.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-sky-500 focus:border-sky-500 outline-none"
        />
        <button
          type="submit"
          disabled={loading}
          className="px-6 py-2.5 bg-sky-500 hover:bg-sky-600 text-white font-medium rounded-xl transition disabled:opacity-50"
        >
          {loading ? '...' : 'Search'}
        </button>
      </form>

      <div className="space-y-3">
        {users.map((u) => (
          <Link
            key={u._id}
            to={`/user/${u._id}`}
            className="flex items-center gap-4 bg-dark-300 p-4 rounded-xl border border-dark-100 hover:shadow-md transition"
          >
            <div className="w-12 h-12 rounded-full bg-sky-100 flex items-center justify-center text-sky-600 font-bold text-lg">
              {u.username.charAt(0).toUpperCase()}
            </div>
            <div className="flex-1">
              <p className="font-semibold text-white">{u.fullName || u.username}</p>
              <p className="text-sm text-slate-400">@{u.username}</p>
              {u.bio && <p className="text-sm text-gray-600 mt-0.5 line-clamp-1">{u.bio}</p>}
            </div>
          </Link>
        ))}
        {!loading && users.length === 0 && query && (
          <p className="text-center text-slate-400 py-8">No users found</p>
        )}
      </div>
    </div>
  )
}
