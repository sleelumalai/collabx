import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../api/axios'

interface Friend {
  _id: string
  username: string
  fullName: string
  profilePic?: string
}

export default function Friends() {
  const [friends, setFriends] = useState<Friend[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const fetchFriends = async () => {
      try {
        const res = await api.get('/social/friends')
        setFriends(res.data.friends)
      } catch (err) {
        console.error(err)
      } finally {
        setLoading(false)
      }
    }
    fetchFriends()
  }, [])

  if (loading) return <div className="text-center py-12 text-slate-400">Loading...</div>

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-white">Friends ({friends.length})</h1>

      {friends.length === 0 ? (
        <div className="bg-dark-300 rounded-2xl border border-dark-100 p-12 text-center text-slate-400">
          No friends yet. Search people and send friend requests!
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {friends.map((f) => (
            <Link
              key={f._id}
              to={`/user/${f._id}`}
              className="flex items-center gap-3 bg-dark-300 p-4 rounded-xl border border-dark-100 hover:shadow-md transition"
            >
              <div className="w-12 h-12 rounded-full bg-sky-100 flex items-center justify-center text-sky-600 font-bold text-lg">
                {f.username.charAt(0).toUpperCase()}
              </div>
              <div>
                <p className="font-semibold text-white">{f.fullName || f.username}</p>
                <p className="text-sm text-slate-400">@{f.username}</p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
