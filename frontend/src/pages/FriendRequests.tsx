import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../api/axios'

interface Request {
  _id: string
  from: {
    _id: string
    username: string
    fullName: string
    profilePic?: string
    bio?: string
  }
  status: string
  createdAt: string
}

export default function FriendRequests() {
  const [requests, setRequests] = useState<Request[]>([])
  const [loading, setLoading] = useState(true)
  const [actionLoading, setActionLoading] = useState<string | null>(null)

  const fetchRequests = async () => {
    try {
      const res = await api.get('/social/friend-requests')
      setRequests(res.data.requests)
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchRequests()
  }, [])

  const handleAccept = async (id: string) => {
    setActionLoading(id)
    try {
      await api.post(`/social/friend-request/${id}/accept`)
      setRequests(prev => prev.filter(r => r._id !== id))
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to accept')
    } finally {
      setActionLoading(null)
    }
  }

  const handleReject = async (id: string) => {
    setActionLoading(id)
    try {
      await api.post(`/social/friend-request/${id}/reject`)
      setRequests(prev => prev.filter(r => r._id !== id))
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to reject')
    } finally {
      setActionLoading(null)
    }
  }

  if (loading) return <div className="text-center py-12 text-slate-400">Loading...</div>

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-white">Friend Requests</h1>

      {requests.length === 0 ? (
        <div className="bg-dark-300 rounded-2xl border border-dark-100 p-12 text-center text-slate-400">
          No pending friend requests
        </div>
      ) : (
        <div className="space-y-3">
          {requests.map((req) => (
            <div
              key={req._id}
              className="flex items-center gap-4 bg-dark-300 p-4 rounded-xl border border-dark-100"
            >
              <Link to={`/user/${req.from._id}`} className="flex items-center gap-4 flex-1">
                <div className="w-12 h-12 rounded-full bg-sky-100 flex items-center justify-center text-sky-600 font-bold text-lg">
                  {req.from.username.charAt(0).toUpperCase()}
                </div>
                <div>
                  <p className="font-semibold text-white">{req.from.fullName || req.from.username}</p>
                  <p className="text-sm text-slate-400">@{req.from.username}</p>
                </div>
              </Link>

              <div className="flex gap-2">
                <button
                  onClick={() => handleAccept(req._id)}
                  disabled={actionLoading === req._id}
                  className="px-4 py-2 bg-sky-500 hover:bg-sky-600 text-white text-sm font-medium rounded-lg transition disabled:opacity-50"
                >
                  Accept
                </button>
                <button
                  onClick={() => handleReject(req._id)}
                  disabled={actionLoading === req._id}
                  className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-slate-300 text-sm font-medium rounded-lg transition disabled:opacity-50"
                >
                  Reject
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
