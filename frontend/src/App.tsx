import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import { CallProvider } from './context/CallContext'
import Sidebar from './components/Sidebar'
import Home from './pages/Home'
import Login from './pages/Login'
import Register from './pages/Register'
import Profile from './pages/Profile'
import Search from './pages/Search'
import FriendRequests from './pages/FriendRequests'
import Friends from './pages/Friends'
import UserProfile from './pages/UserProfile'
import Chats from './pages/Chats'
import Chat from './pages/Chat'
import Notifications from './pages/Notifications'
import Feed from './pages/Feed'
import EditProfile from './pages/EditProfile'

function PrivateRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth()
  if (loading) return (
    <div className="flex items-center justify-center min-h-screen bg-dark-500">
      <div className="w-8 h-8 border-2 border-cyan-400 border-t-transparent rounded-full animate-spin"></div>
    </div>
  )
  return user ? <>{children}</> : <Navigate to="/login" />
}

function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen bg-dark-500">
      <Sidebar />
      <main className="flex-1 overflow-y-auto">
        {children}
      </main>
    </div>
  )
}

function AppRoutes() {
  const { user } = useAuth()

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/chats" /> : <Login />} />
      <Route path="/register" element={user ? <Navigate to="/chats" /> : <Register />} />
      <Route path="/" element={<PrivateRoute><AppLayout><Home /></AppLayout></PrivateRoute>} />
      <Route path="/feed" element={<PrivateRoute><AppLayout><Feed /></AppLayout></PrivateRoute>} />
      <Route path="/profile" element={<PrivateRoute><AppLayout><Profile /></AppLayout></PrivateRoute>} />
      <Route path="/edit-profile" element={<PrivateRoute><AppLayout><EditProfile /></AppLayout></PrivateRoute>} />
      <Route path="/search" element={<PrivateRoute><AppLayout><Search /></AppLayout></PrivateRoute>} />
      <Route path="/requests" element={<PrivateRoute><AppLayout><FriendRequests /></AppLayout></PrivateRoute>} />
      <Route path="/friends" element={<PrivateRoute><AppLayout><Friends /></AppLayout></PrivateRoute>} />
      <Route path="/user/:id" element={<PrivateRoute><AppLayout><UserProfile /></AppLayout></PrivateRoute>} />
      <Route path="/chats" element={<PrivateRoute><AppLayout><Chats /></AppLayout></PrivateRoute>} />
      <Route path="/chat/:id" element={<PrivateRoute><AppLayout><Chat /></AppLayout></PrivateRoute>} />
      <Route path="/notifications" element={<PrivateRoute><AppLayout><Notifications /></AppLayout></PrivateRoute>} />
    </Routes>
  )
}

function App() {
  return (
    <AuthProvider>
      <CallProvider>
        <Router>
          <AppRoutes />
        </Router>
      </CallProvider>
    </AuthProvider>
  )
}

export default App
