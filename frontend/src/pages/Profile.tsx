import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import api from '../api/axios'

export default function Profile() {
  const { user, refreshUser } = useAuth()
  const [list, setList] = useState<any[] | null>(null)
  const [listType, setListType] = useState<'followers' | 'following' | null>(null)
  const [loadingList, setLoadingList] = useState(false)

  useEffect(() => { refreshUser() }, [])

  if (!user) return null

  const picUrl = (path?: string) => {
    if (!path) return ''
    if (path.startsWith('http')) return path
    return `${window.location.protocol}//${window.location.hostname}:5000${path}`
  }

  const openList = async (type: 'followers' | 'following') => {
    setListType(type)
    setLoadingList(true)
    try {
      const res = await api.get(`/social/${type}/${user.id}`)
      setList(res.data[type] || [])
    } catch { setList([]) }
    finally { setLoadingList(false) }
  }

  return (
    <div className="max-w-md mx-auto p-6">
      <div className="bg-dark-300 rounded-2xl border border-dark-100 overflow-hidden">
        <div className="h-28 bg-gradient-to-r from-cyan-500 to-blue-600"></div>
        <div className="px-6 pb-6">
          <div className="relative -mt-12 mb-4">
            <div className="w-24 h-24 rounded-full bg-dark-300 border-4 border-dark-300 shadow-lg flex items-center justify-center text-3xl font-bold text-cyan-400 overflow-hidden">
              {user.profilePic ? (
                <img src={picUrl(user.profilePic)} alt="" className="w-full h-full object-cover" />
              ) : (
                user.username.charAt(0).toUpperCase()
              )}
            </div>
          </div>
          <div className="flex items-start justify-between">
            <div>
              <h1 className="text-2xl font-bold text-white">{user.fullName || user.username}</h1>
              <p className="text-slate-400">@{user.username}</p>
            </div>
            <Link to="/edit-profile"
              className="px-3 py-1.5 bg-dark-200 hover:bg-dark-100 text-cyan-400 text-sm rounded-lg transition">
              Edit
            </Link>
          </div>
          {user.bio && <p className="mt-3 text-slate-300">{user.bio}</p>}

          <div className="mt-4 flex gap-6 text-sm">
            <button onClick={() => openList('followers')} className="hover:opacity-80 text-left">
              <span className="font-bold text-white">{user.followersCount || 0}</span>
              <span className="text-slate-400 ml-1">Followers</span>
            </button>
            <button onClick={() => openList('following')} className="hover:opacity-80 text-left">
              <span className="font-bold text-white">{user.followingCount || 0}</span>
              <span className="text-slate-400 ml-1">Following</span>
            </button>
          </div>
          <p className="mt-4 text-sm text-slate-500">Email: {user.email}</p>
          <div className="mt-6 flex gap-3">
            <Link to="/friends" className="flex-1 text-center py-2.5 bg-cyan-500/10 text-cyan-400 rounded-xl font-medium">Friends</Link>
            <Link to="/requests" className="flex-1 text-center py-2.5 bg-dark-200 text-slate-300 rounded-xl font-medium">Requests</Link>
          </div>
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
              {loadingList ? <p className="text-center text-slate-500 py-8">Loading...</p>
                : !list?.length ? <p className="text-center text-slate-500 py-8">No {listType}</p>
                : list.map((u: any) => (
                  <Link key={u._id} to={`/user/${u._id}`} onClick={() => setListType(null)}
                    className="flex items-center gap-3 p-3 hover:bg-dark-200 rounded-xl">
                    <div className="w-10 h-10 rounded-full bg-cyan-500/20 flex items-center justify-center text-cyan-400 font-bold overflow-hidden">
                      {u.profilePic ? <img src={picUrl(u.profilePic)} className="w-full h-full object-cover" /> : u.username?.[0]?.toUpperCase()}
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
