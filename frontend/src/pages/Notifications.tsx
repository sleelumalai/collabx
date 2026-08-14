import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../api/axios'
import { getSocket } from '../api/socket'

interface Notif {
  _id: string
  type: string
  message: string
  link: string
  read: boolean
  createdAt: string
  sender?: {
    username: string
    fullName: string
  }
}

export default function Notifications() {
  const [notifications, setNotifications] = useState<Notif[]>([])
  const [loading, setLoading] = useState(true)

  const load = async () => {
    try {
      const res = await api.get('/notifications')
      setNotifications(res.data.notifications)
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    const socket = getSocket()
    if (socket) {
      socket.on('new_notification', (notif: Notif) => {
        setNotifications(prev => [notif, ...prev])
      })
      return () => { socket.off('new_notification') }
    }
  }, [])

  const markAllRead = async () => {
    try {
      await api.patch('/notifications/read-all')
      setNotifications(prev => prev.map(n => ({ ...n, read: true })))
    } catch (err) {
      console.error(err)
    }
  }

  const markRead = async (id: string) => {
    try {
      await api.patch(`/notifications/${id}/read`)
      setNotifications(prev => prev.map(n => n._id === id ? { ...n, read: true } : n))
    } catch (err) {
      console.error(err)
    }
  }

  if (loading) return <div className="text-center py-12 text-slate-400">Loading...</div>

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-white">Notifications</h1>
        {notifications.some(n => !n.read) && (
          <button onClick={markAllRead} className="text-sm text-sky-600 hover:underline">
            Mark all read
          </button>
        )}
      </div>

      {notifications.length === 0 ? (
        <div className="bg-dark-300 rounded-2xl border border-dark-100 p-12 text-center text-slate-400">
          No notifications yet
        </div>
      ) : (
        <div className="bg-dark-300 rounded-2xl border border-dark-100 divide-y divide-gray-50">
          {notifications.map((n) => (
            <Link
              key={n._id}
              to={n.link || '#'}
              onClick={() => !n.read && markRead(n._id)}
              className={`flex items-start gap-3 p-4 hover:bg-dark-400 transition ${!n.read ? 'bg-sky-50' : ''}`}
            >
              <div className={`w-2 h-2 mt-2 rounded-full ${!n.read ? 'bg-sky-500' : 'bg-transparent'}`} />
              <div className="flex-1">
                <p className="text-sm text-white">{n.message}</p>
                <p className="text-xs text-gray-400 mt-1">
                  {new Date(n.createdAt).toLocaleString()}
                </p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
