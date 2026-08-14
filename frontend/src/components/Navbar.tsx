import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import api from '../api/axios'
import { getSocket } from '../api/socket'

export default function Navbar() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [unread, setUnread] = useState(0)

  useEffect(() => {
    if (!user) return
    const load = async () => {
      try {
        const res = await api.get('/notifications')
        setUnread(res.data.unreadCount || 0)
      } catch {}
    }
    load()
    const socket = getSocket()
    if (socket) {
      socket.on('new_notification', () => setUnread(prev => prev + 1))
      return () => { socket.off('new_notification') }
    }
  }, [user])

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  return (
    <nav className="bg-white shadow-sm border-b border-gray-200 sticky top-0 z-50">
      <div className="container mx-auto px-4 max-w-4xl">
        <div className="flex items-center justify-between h-16">
          <Link to="/" className="text-2xl font-bold bg-gradient-to-r from-sky-500 to-blue-600 bg-clip-text text-transparent">
            CollabX
          </Link>
          <div className="flex items-center gap-3 text-sm">
            {user ? (
              <>
                <Link to="/feed" className="text-gray-600 hover:text-sky-600 font-medium">Feed</Link>
                <Link to="/search" className="text-gray-600 hover:text-sky-600 font-medium">Search</Link>
                <Link to="/chats" className="text-gray-600 hover:text-sky-600 font-medium">Chats</Link>
                <Link to="/notifications" className="relative text-gray-600 hover:text-sky-600 font-medium">
                  Notifs
                  {unread > 0 && (
                    <span className="absolute -top-2 -right-3 bg-red-500 text-white text-[10px] font-bold rounded-full w-4 h-4 flex items-center justify-center">
                      {unread > 9 ? '9+' : unread}
                    </span>
                  )}
                </Link>
                <Link to="/profile" className="text-gray-700 hover:text-sky-600 font-medium">@{user.username}</Link>
                <button onClick={handleLogout} className="px-3 py-1.5 text-white bg-sky-500 hover:bg-sky-600 rounded-lg transition">
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className="text-gray-700 hover:text-sky-600 font-medium">Login</Link>
                <Link to="/register" className="px-4 py-2 text-white bg-sky-500 hover:bg-sky-600 rounded-lg">Sign Up</Link>
              </>
            )}
          </div>
        </div>
      </div>
    </nav>
  )
}
