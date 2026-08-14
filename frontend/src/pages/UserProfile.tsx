import { useEffect, useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import api from '../api/axios'
import { useAuth } from '../context/AuthContext'

export default function UserProfile() {
  const { id } = useParams()
  const { user: currentUser, refreshUser } = useAuth()
  const navigate = useNavigate()
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [actionLoading, setActionLoading] = useState(false)
  const [list, setList] = useState<any[] | null>(null)
  const [listType, setListType] = useState<'followers' | 'following' | null>(null)

  const fetchProfile = async () => {
    try {
      const res = await api.get(`/social/users/${id}`)
      setData(res.data)
    } catch (err) { console.error(err) }
    finally { setLoading(false) }
  }

  useEffect(() => { fetchProfile() }, [id])

  const handleFollow = async () => {
    setActionLoading(true)
    try {
      if (data.isFollowing) await api.post(`/social/unfollow/${id}`)
      else await api.post(`/social/follow/${id}`)
      await fetchProfile()
      await refreshUser()
    } catch (err: any) { alert(err.response?.data?.message || 'Failed') }
    finally { setActionLoading(false) }
  }

  const handleFriendRequest = async () => {
    setActionLoading(true)
    try {
      if (data.isIncomingRequest && data.friendRequestId) {
        await api.post(`/social/friend-request/${data.friendRequestId}/accept`)
      } else if (!data.friendStatus) {
        await api.post(`/social/friend-request/${id}`)
      }
      await fetchProfile()
    } catch (err: any) { alert(err.response?.data?.message || 'Failed') }
    finally { setActionLoading(false) }
  }

  const startChat = async () => {
    try {
      const res = await api.post('/chat/conversations', { userId: id })
      navigate(`/chat/${res.data.conversation._id}`)
    } catch (err: any) { alert(err.response?.data?.message || 'Failed') }
  }

  const openList = async (type: 'followers' | 'following') => {
    setListType(type)
    try {
      const res = await api.get(`/social/${type}/${id}`)
      setList(res.data[type] || [])
    } catch { setList([]) }
  }

  if (loading) return <div className="text-center py-12 text-slate-500">Loading...</div>
  if (!data) return <div className="text-center py-12 text-slate-500">User not found</div>

  const { user, isFollowing, friendStatus, isIncomingRequest } = data
  const isOwn = currentUser?.id === user._id

  return (
    <div className="max-w-md mx-auto p-6">
      <div className="bg-dark-300 rounded-2xl border border-dark-100 overflow-hidden">
        <div className="h-28 bg-gradient-to-r from-cyan-500 to-blue-600"></div>
        <div className="px-6 pb-6">
          <div className="relative -mt-12 mb-4">
            <div className="w-24 h-24 rounded-full bg-dark-300 border-4 border-dark-300 flex items-center justify-center text-3xl font-bold text-cyan-400">
              {user.username.charAt(0).toUpperCase()}
            </div>
          </div>
          <h1 className="text-2xl font-bold text-white">{user.fullName || user.username}</h1>
          <p className="text-slate-400">@{user.username}</p>
          {user.bio && <p className="mt-3 text-slate-300">{user.bio}</p>}

          <div className="mt-4 flex gap-6 text-sm">
            <button onClick={() => openList('followers')} className="hover:opacity-80 text-left">
              <span className="font-bold text-white">{user.followers?.length || 0}</span>
              <span className="text-slate-400 ml-1">Followers</span>
            </button>
            <button onClick={() => openList('following')} className="hover:opacity-80 text-left">
              <span className="font-bold text-white">{user.following?.length || 0}</span>
              <span className="text-slate-400 ml-1">Following</span>
            </button>
          </div>

          {!isOwn && (
            <div className="mt-6 space-y-3">
              <div className="flex gap-3">
                <button onClick={handleFollow} disabled={actionLoading}
                  className={`flex-1 py-2.5 rounded-xl font-medium transition ${isFollowing ? 'bg-dark-200 text-slate-300' : 'bg-cyan-500 text-white'}`}>
                  {isFollowing ? 'Unfollow' : 'Follow'}
                </button>
                {friendStatus === 'accepted' ? (
                  <button disabled className="flex-1 py-2.5 bg-green-500/10 text-green-400 rounded-xl font-medium">Friends ✓</button>
                ) : friendStatus === 'pending' && !isIncomingRequest ? (
                  <button disabled className="flex-1 py-2.5 bg-dark-200 text-slate-500 rounded-xl">Request Sent</button>
                ) : (
                  <button onClick={handleFriendRequest} disabled={actionLoading}
                    className="flex-1 py-2.5 bg-blue-500 text-white rounded-xl font-medium">
                    {isIncomingRequest ? 'Accept' : 'Add Friend'}
                  </button>
                )}
              </div>
              {(friendStatus === 'accepted' || isFollowing) && (
                <button onClick={startChat} className="w-full py-2.5 bg-indigo-500 hover:bg-indigo-600 text-white rounded-xl font-medium">
                  💬 Message
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {listType && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4" onClick={() => setListType(null)}>
          <div className="bg-dark-300 rounded-2xl w-full max-w-sm max-h-[70vh] overflow-hidden border border-dark-100" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center p-4 border-b border-dark-100">
              <h3 className="font-semibold text-white capitalize">{listType}</h3>
              <button onClick={() => setListType(null)} className="text-slate-400">✕</button>
            </div>
            <div className="overflow-y-auto max-h-80 p-2">
              {!list?.length ? (
                <p className="text-center text-slate-500 py-8">No {listType}</p>
              ) : list.map((u: any) => (
                <Link key={u._id} to={`/user/${u._id}`} onClick={() => setListType(null)}
                  className="flex items-center gap-3 p-3 hover:bg-dark-200 rounded-xl">
                  <div className="w-10 h-10 rounded-full bg-cyan-500/20 flex items-center justify-center text-cyan-400 font-bold">
                    {u.username?.[0]?.toUpperCase()}
                  </div>
                  <div>
                    <p className="text-white font-medium">{u.fullName || u.username}</p>
                    <p className="text-xs text-slate-400">@{u.username}</p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
