import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import api from '../api/axios'
import { useAuth } from '../context/AuthContext'

export default function Chats() {
  const { user } = useAuth()
  const [conversations, setConversations] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<'all' | 'direct' | 'groups'>('all')
  const [showNew, setShowNew] = useState(false)
  const [showGroup, setShowGroup] = useState(false)
  const [friends, setFriends] = useState<any[]>([])
  const [groupName, setGroupName] = useState('')
  const [selectedMembers, setSelectedMembers] = useState<string[]>([])
  const [search, setSearch] = useState('')
  const navigate = useNavigate()

  useEffect(() => {
    api.get('/chat/conversations').then(res => setConversations(res.data.conversations)).catch(console.error).finally(() => setLoading(false))
  }, [])

  const openNew = async () => {
    const res = await api.get('/social/friends')
    setFriends(res.data.friends)
    setShowNew(true)
  }

  const openGroup = async () => {
    const res = await api.get('/social/friends')
    setFriends(res.data.friends)
    setSelectedMembers([])
    setGroupName('')
    setShowGroup(true)
  }

  const startChat = async (friendId: string) => {
    const res = await api.post('/chat/conversations', { userId: friendId })
    navigate(`/chat/${res.data.conversation._id}`)
  }

  const createGroup = async () => {
    if (!groupName.trim()) return alert('Enter group name')
    const res = await api.post('/chat/groups', { name: groupName.trim(), memberIds: selectedMembers })
    setShowGroup(false)
    navigate(`/chat/${res.data.conversation._id}`)
  }

  const getName = (conv: any) => {
    if (conv.isGroup) return conv.groupName || 'Group'
    const other = conv.participants.find((p: any) => p._id !== user?.id)
    return other?.fullName || other?.username || 'User'
  }

  const getInitial = (conv: any) => getName(conv).charAt(0).toUpperCase()

  const colors = ['bg-blue-500', 'bg-green-500', 'bg-purple-500', 'bg-orange-500', 'bg-pink-500', 'bg-cyan-500']
  const getColor = (id: string) => colors[id.charCodeAt(0) % colors.length]

  const filtered = conversations.filter(c => {
    if (filter === 'direct' && c.isGroup) return false
    if (filter === 'groups' && !c.isGroup) return false
    if (search && !getName(c).toLowerCase().includes(search.toLowerCase())) return false
    return true
  })

  if (loading) return <div className="flex items-center justify-center h-full text-slate-500">Loading...</div>

  return (
    <div className="h-screen flex flex-col">
      {/* Header */}
      <div className="p-5 border-b border-dark-100">
        <div className="flex items-center justify-between mb-4">
          <h1 className="text-2xl font-bold text-white">Chats</h1>
          <div className="flex gap-2">
            <button onClick={openGroup} className="px-3 py-1.5 bg-dark-200 hover:bg-dark-100 text-slate-300 text-sm rounded-lg transition">+ Group</button>
            <button onClick={openNew} className="px-3 py-1.5 bg-gradient-to-r from-cyan-500 to-blue-500 text-white text-sm font-medium rounded-lg transition">+ Chat</button>
          </div>
        </div>
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search..."
          className="w-full px-4 py-2.5 bg-dark-300 border border-dark-100 rounded-xl text-white placeholder-slate-500 outline-none focus:border-cyan-500/40 text-sm" />
        <div className="flex gap-2 mt-3">
          {(['all', 'direct', 'groups'] as const).map(f => (
            <button key={f} onClick={() => setFilter(f)}
              className={`px-3 py-1 rounded-full text-xs font-medium transition ${
                filter === f ? 'bg-cyan-500/20 text-cyan-400' : 'bg-dark-200 text-slate-400 hover:text-white'
              }`}>
              {f.charAt(0).toUpperCase() + f.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto">
        {filtered.length === 0 ? (
          <div className="text-center text-slate-500 py-16">No conversations yet</div>
        ) : filtered.map(conv => (
          <Link key={conv._id} to={`/chat/${conv._id}`}
            className="flex items-center gap-3 px-5 py-3.5 hover:bg-dark-200/50 transition border-b border-dark-100/50">
            <div className={`w-12 h-12 rounded-full ${getColor(conv._id)} flex items-center justify-center text-white font-bold text-lg shrink-0`}>
              {getInitial(conv)}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between">
                <p className="font-semibold text-white truncate">
                  {getName(conv)}
                  {conv.isGroup && <span className="ml-1.5 text-[10px] text-cyan-400 font-normal">Group</span>}
                </p>
                <span className="text-[11px] text-slate-500 shrink-0 ml-2">
                  {conv.lastMessageAt ? new Date(conv.lastMessageAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                </span>
              </div>
              <p className="text-sm text-slate-400 truncate mt-0.5">
                {conv.lastMessage?.content || (conv.lastMessage?.type ? `[${conv.lastMessage.type}]` : 'No messages yet')}
              </p>
            </div>
          </Link>
        ))}
      </div>

      {/* Modals */}
      {showNew && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4" onClick={() => setShowNew(false)}>
          <div className="bg-dark-300 rounded-2xl w-full max-w-md max-h-[70vh] overflow-hidden border border-dark-100" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center p-4 border-b border-dark-100">
              <h2 className="font-semibold text-white">New Chat</h2>
              <button onClick={() => setShowNew(false)} className="text-slate-400">✕</button>
            </div>
            <div className="overflow-y-auto max-h-80 p-2">
              {friends.map(f => (
                <button key={f._id} onClick={() => startChat(f._id)}
                  className="w-full flex items-center gap-3 p-3 hover:bg-dark-200 rounded-xl text-left transition">
                  <div className="w-10 h-10 rounded-full bg-cyan-500/20 flex items-center justify-center text-cyan-400 font-bold">{f.username[0].toUpperCase()}</div>
                  <div>
                    <p className="text-white font-medium">{f.fullName || f.username}</p>
                    <p className="text-xs text-slate-400">@{f.username}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {showGroup && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4" onClick={() => setShowGroup(false)}>
          <div className="bg-dark-300 rounded-2xl w-full max-w-md max-h-[80vh] overflow-hidden border border-dark-100 flex flex-col" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center p-4 border-b border-dark-100">
              <h2 className="font-semibold text-white">Create Group</h2>
              <button onClick={() => setShowGroup(false)} className="text-slate-400">✕</button>
            </div>
            <div className="p-4 border-b border-dark-100">
              <input value={groupName} onChange={e => setGroupName(e.target.value)} placeholder="Group name..."
                className="w-full px-4 py-2.5 bg-dark-400 border border-dark-100 rounded-xl text-white placeholder-slate-500 outline-none focus:border-cyan-500/40" />
            </div>
            <div className="overflow-y-auto flex-1 p-2">
              {friends.map(f => (
                <button key={f._id} onClick={() => setSelectedMembers(p => p.includes(f._id) ? p.filter(x => x !== f._id) : [...p, f._id])}
                  className={`w-full flex items-center gap-3 p-3 rounded-xl text-left transition ${selectedMembers.includes(f._id) ? 'bg-cyan-500/10' : 'hover:bg-dark-200'}`}>
                  <div className={`w-5 h-5 rounded border-2 flex items-center justify-center text-xs ${selectedMembers.includes(f._id) ? 'bg-cyan-500 border-cyan-500 text-white' : 'border-slate-600'}`}>
                    {selectedMembers.includes(f._id) && '✓'}
                  </div>
                  <div className="w-10 h-10 rounded-full bg-cyan-500/20 flex items-center justify-center text-cyan-400 font-bold">{f.username[0].toUpperCase()}</div>
                  <p className="text-white font-medium">{f.fullName || f.username}</p>
                </button>
              ))}
            </div>
            <div className="p-4 border-t border-dark-100">
              <button onClick={createGroup}
                className="w-full py-3 bg-gradient-to-r from-cyan-500 to-blue-500 text-white font-semibold rounded-xl">
                Create Group ({selectedMembers.length})
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
