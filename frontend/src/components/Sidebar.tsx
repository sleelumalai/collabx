import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useEffect, useState } from 'react'
import api from '../api/axios'
import { getSocket } from '../api/socket'

const navItems = [
  { to: '/chats', icon: '💬', label: 'Chats' },
  { to: '/feed', icon: '📝', label: 'Feed' },
  { to: '/search', icon: '🔍', label: 'Search' },
  { to: '/friends', icon: '👥', label: 'Contacts' },
  { to: '/requests', icon: '📨', label: 'Requests' },
  { to: '/notifications', icon: '🔔', label: 'Notifications' },
  { to: '/profile', icon: '⚙️', label: 'Settings' },
]

export default function Sidebar() {
  const { user, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [unread, setUnread] = useState(0)

  useEffect(() => {
    if (!user) return
    api.get('/notifications').then(res => setUnread(res.data.unreadCount || 0)).catch(() => {})
    const socket = getSocket()
    if (socket) {
      socket.on('new_notification', () => setUnread(p => p + 1))
      return () => { socket.off('new_notification') }
    }
  }, [user])

  if (!user) return null

  return (
    <aside className="w-64 min-h-screen bg-dark-400 border-r border-dark-100 flex flex-col shrink-0">
      {/* Logo */}
      <div className="p-5 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-400 to-blue-500 flex items-center justify-center text-white font-bold text-lg shadow-lg shadow-cyan-500/20">
          C
        </div>
        <div>
          <h1 className="text-lg font-bold text-white tracking-tight">CollabX</h1>
          <p className="text-[10px] text-slate-500 uppercase tracking-widest">Connect · Collaborate</p>
        </div>
      </div>

      {/* New Chat button */}
      <div className="px-4 mb-4">
        <Link to="/chats"
          className="flex items-center justify-center gap-2 w-full py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-500 text-white text-sm font-semibold shadow-lg shadow-cyan-500/20 hover:opacity-90 transition">
          + New Chat
        </Link>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 space-y-1">
        {navItems.map(item => {
          const active = location.pathname.startsWith(item.to)
          return (
            <Link key={item.to} to={item.to}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                active
                  ? 'bg-dark-200 text-cyan-400'
                  : 'text-slate-400 hover:bg-dark-200 hover:text-white'
              }`}>
              <span className="text-base">{item.icon}</span>
              <span className="flex-1">{item.label}</span>
              {item.to === '/notifications' && unread > 0 && (
                <span className="bg-red-500 text-white text-[10px] font-bold rounded-full min-w-[18px] h-[18px] flex items-center justify-center px-1">
                  {unread > 9 ? '9+' : unread}
                </span>
              )}
            </Link>
          )
        })}
      </nav>

      {/* User */}
      <div className="p-4 border-t border-dark-100">
        <div className="flex items-center gap-3">
          <div className="relative">
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-cyan-400 to-blue-500 flex items-center justify-center text-white font-bold overflow-hidden">
              {user.profilePic ? (
                <img src={user.profilePic.startsWith('http') ? user.profilePic : `${window.location.protocol}//${window.location.hostname}:5000${user.profilePic}`} className="w-full h-full object-cover" alt="" />
              ) : user.username[0].toUpperCase()}
            </div>
            <div className="absolute bottom-0 right-0 w-3 h-3 bg-green-400 rounded-full border-2 border-dark-400"></div>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-white truncate">{user.fullName || user.username}</p>
            <p className="text-xs text-green-400">Online</p>
          </div>
          <button onClick={() => { logout(); navigate('/login') }}
            className="text-slate-500 hover:text-red-400 text-xs transition">
            Logout
          </button>
        </div>
      </div>
    </aside>
  )
}
