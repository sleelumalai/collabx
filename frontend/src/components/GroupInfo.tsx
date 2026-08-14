import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../api/axios'
import { useAuth } from '../context/AuthContext'

interface Props {
  conversationId: string
  onClose: () => void
  onUpdated?: () => void
}

export default function GroupInfo({ conversationId, onClose, onUpdated }: Props) {
  const { user } = useAuth()
  const [info, setInfo] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState('')
  const [showAdd, setShowAdd] = useState(false)
  const [friends, setFriends] = useState<any[]>([])
  const [selected, setSelected] = useState<string[]>([])

  const load = async () => {
    try {
      const res = await api.get(`/chat/conversations/${conversationId}/info`)
      setInfo(res.data.conversation)
      setName(res.data.conversation.groupName || '')
    } catch (e) { console.error(e) }
    finally { setLoading(false) }
  }

  useEffect(() => { load() }, [conversationId])

  const isAdmin = info?.groupAdmin?._id === user?.id || info?.groupAdmin === user?.id

  const saveName = async () => {
    try {
      await api.patch(`/chat/groups/${conversationId}`, { name })
      setEditing(false)
      load()
      onUpdated?.()
    } catch (e: any) { alert(e.response?.data?.message || 'Failed') }
  }

  const removeMember = async (userId: string) => {
    if (!confirm('Remove this member?')) return
    try {
      await api.delete(`/chat/groups/${conversationId}/members/${userId}`)
      load()
      onUpdated?.()
    } catch (e: any) { alert(e.response?.data?.message || 'Failed') }
  }

  const leaveGroup = async () => {
    if (!confirm('Leave this group?')) return
    try {
      await api.post(`/chat/groups/${conversationId}/leave`)
      onClose()
      window.location.href = '/chats'
    } catch (e: any) { alert(e.response?.data?.message || 'Failed') }
  }

  const openAdd = async () => {
    const res = await api.get('/social/friends')
    const memberIds = info?.participants?.map((p: any) => p._id) || []
    setFriends(res.data.friends.filter((f: any) => !memberIds.includes(f._id)))
    setSelected([])
    setShowAdd(true)
  }

  const addMembers = async () => {
    if (!selected.length) return
    try {
      await api.post(`/chat/groups/${conversationId}/members`, { memberIds: selected })
      setShowAdd(false)
      load()
      onUpdated?.()
    } catch (e: any) { alert(e.response?.data?.message || 'Failed') }
  }

  const pic = (p?: string) => {
    if (!p) return null
    return p.startsWith('http') ? p : `${window.location.protocol}//${window.location.hostname}:5000${p}`
  }

  if (loading) return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center">
      <div className="text-slate-400">Loading...</div>
    </div>
  )

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={onClose}>
      <div className="bg-dark-300 w-full sm:max-w-md sm:rounded-2xl rounded-t-2xl max-h-[85vh] overflow-hidden border border-dark-100 flex flex-col"
        onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="p-5 border-b border-dark-100 text-center relative">
          <button onClick={onClose} className="absolute right-4 top-4 text-slate-400">✕</button>
          <div className="w-16 h-16 mx-auto rounded-full bg-indigo-500/30 flex items-center justify-center text-2xl text-indigo-400 font-bold mb-2">
            {(info?.groupName || 'G')[0].toUpperCase()}
          </div>
          {editing ? (
            <div className="flex gap-2 justify-center mt-2">
              <input value={name} onChange={e => setName(e.target.value)}
                className="px-3 py-1.5 bg-dark-400 border border-dark-100 rounded-lg text-white text-sm outline-none" />
              <button onClick={saveName} className="px-3 py-1.5 bg-cyan-500 text-white rounded-lg text-sm">Save</button>
            </div>
          ) : (
            <>
              <h2 className="text-xl font-bold text-white">{info?.groupName}</h2>
              <p className="text-xs text-slate-400 mt-1">{info?.participants?.length || 0} members</p>
              {isAdmin && (
                <button onClick={() => setEditing(true)} className="text-xs text-cyan-400 mt-2 hover:underline">
                  Edit name
                </button>
              )}
            </>
          )}
        </div>

        {/* Admin */}
        {info?.groupAdmin && (
          <div className="px-4 py-2 border-b border-dark-100">
            <p className="text-xs text-slate-500 mb-1">Admin</p>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-cyan-500/20 flex items-center justify-center text-cyan-400 text-sm font-bold overflow-hidden">
                {info.groupAdmin.profilePic ? (
                  <img src={pic(info.groupAdmin.profilePic)!} className="w-full h-full object-cover" />
                ) : (info.groupAdmin.username?.[0] || 'A').toUpperCase()}
              </div>
              <span className="text-sm text-white">@{info.groupAdmin.username}</span>
            </div>
          </div>
        )}

        {/* Members */}
        <div className="flex-1 overflow-y-auto p-4">
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs text-slate-500 uppercase tracking-wide">Members</p>
            {isAdmin && (
              <button onClick={openAdd} className="text-xs text-cyan-400 hover:underline">+ Add</button>
            )}
          </div>
          <div className="space-y-1">
            {info?.participants?.map((m: any) => {
              const adminId = info.groupAdmin?._id || info.groupAdmin
              const isMemberAdmin = m._id === adminId
              return (
                <div key={m._id} className="flex items-center gap-3 p-2 rounded-xl hover:bg-dark-200">
                  <Link to={`/user/${m._id}`} className="flex items-center gap-3 flex-1 min-w-0">
                    <div className="relative">
                      <div className="w-10 h-10 rounded-full bg-cyan-500/20 flex items-center justify-center text-cyan-400 font-bold overflow-hidden">
                        {m.profilePic ? (
                          <img src={pic(m.profilePic)!} className="w-full h-full object-cover" />
                        ) : (m.username?.[0] || '?').toUpperCase()}
                      </div>
                      {m.isOnline && (
                        <div className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-green-400 rounded-full border-2 border-dark-300" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm text-white font-medium truncate">
                        {m.fullName || m.username}
                        {m._id === user?.id && <span className="text-slate-500"> (You)</span>}
                      </p>
                      <p className="text-xs text-slate-400">
                        @{m.username}{isMemberAdmin ? ' · Admin' : ''}
                      </p>
                    </div>
                  </Link>
                  {isAdmin && !isMemberAdmin && m._id !== user?.id && (
                    <button onClick={() => removeMember(m._id)}
                      className="text-xs text-red-400 hover:underline px-2">
                      Remove
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        </div>

        {/* Actions */}
        <div className="p-4 border-t border-dark-100 space-y-2">
          <button onClick={leaveGroup}
            className="w-full py-2.5 text-red-400 bg-red-500/10 hover:bg-red-500/20 rounded-xl text-sm font-medium transition">
            Leave Group
          </button>
        </div>
      </div>

      {/* Add members modal */}
      {showAdd && (
        <div className="fixed inset-0 z-[60] bg-black/70 flex items-center justify-center p-4" onClick={() => setShowAdd(false)}>
          <div className="bg-dark-300 rounded-2xl w-full max-w-sm max-h-[70vh] overflow-hidden border border-dark-100 flex flex-col" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between p-4 border-b border-dark-100">
              <h3 className="text-white font-semibold">Add Members</h3>
              <button onClick={() => setShowAdd(false)} className="text-slate-400">✕</button>
            </div>
            <div className="overflow-y-auto flex-1 p-2">
              {friends.length === 0 ? (
                <p className="text-center text-slate-500 py-8 text-sm">No friends to add</p>
              ) : friends.map(f => (
                <button key={f._id}
                  onClick={() => setSelected(s => s.includes(f._id) ? s.filter(x => x !== f._id) : [...s, f._id])}
                  className={`w-full flex items-center gap-3 p-3 rounded-xl text-left ${selected.includes(f._id) ? 'bg-cyan-500/10' : 'hover:bg-dark-200'}`}>
                  <div className={`w-5 h-5 rounded border-2 flex items-center justify-center text-xs ${selected.includes(f._id) ? 'bg-cyan-500 border-cyan-500 text-white' : 'border-slate-600'}`}>
                    {selected.includes(f._id) && '✓'}
                  </div>
                  <span className="text-white text-sm">{f.fullName || f.username}</span>
                </button>
              ))}
            </div>
            <div className="p-4 border-t border-dark-100">
              <button onClick={addMembers} disabled={!selected.length}
                className="w-full py-2.5 bg-cyan-500 text-white rounded-xl font-medium disabled:opacity-40">
                Add ({selected.length})
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
