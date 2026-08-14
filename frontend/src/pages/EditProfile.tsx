import { useState, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import api from '../api/axios'

export default function EditProfile() {
  const { user, updateUser } = useAuth()
  const navigate = useNavigate()
  const [fullName, setFullName] = useState(user?.fullName || '')
  const [bio, setBio] = useState(user?.bio || '')
  const [preview, setPreview] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [loading, setLoading] = useState(false)
  const [msg, setMsg] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  if (!user) return null

  const picUrl = (path?: string) => {
    if (!path) return ''
    if (path.startsWith('http')) return path
    return `${window.location.protocol}//${window.location.hostname}:5000${path}`
  }

  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (f) {
      setFile(f)
      setPreview(URL.createObjectURL(f))
    }
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setMsg('')
    try {
      const form = new FormData()
      form.append('fullName', fullName)
      form.append('bio', bio)
      if (file) form.append('profilePic', file)
      const res = await api.put('/auth/profile', form, {
        headers: { 'Content-Type': 'multipart/form-data' }
      })
      updateUser(res.data.user)
      setMsg('Profile updated!')
      setTimeout(() => navigate('/profile'), 800)
    } catch (err: any) {
      setMsg(err.response?.data?.message || 'Update failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="max-w-md mx-auto p-6">
      <h1 className="text-2xl font-bold text-white mb-6">Edit Profile</h1>
      <form onSubmit={handleSave} className="bg-dark-300 rounded-2xl border border-dark-100 p-6 space-y-5">
        {/* Avatar */}
        <div className="flex flex-col items-center gap-3">
          <div className="w-24 h-24 rounded-full bg-cyan-500/20 flex items-center justify-center text-3xl font-bold text-cyan-400 overflow-hidden">
            {preview || user.profilePic ? (
              <img src={preview || picUrl(user.profilePic)} alt="" className="w-full h-full object-cover" />
            ) : (
              user.username[0].toUpperCase()
            )}
          </div>
          <input type="file" ref={fileRef} accept="image/*" onChange={onFile} className="hidden" />
          <button type="button" onClick={() => fileRef.current?.click()}
            className="text-sm text-cyan-400 hover:underline">
            Change Photo
          </button>
        </div>

        <div>
          <label className="text-xs text-slate-400 mb-1 block">Full Name</label>
          <input value={fullName} onChange={e => setFullName(e.target.value)}
            className="w-full px-4 py-2.5 bg-dark-400 border border-dark-100 rounded-xl text-white outline-none focus:border-cyan-500/40" />
        </div>

        <div>
          <label className="text-xs text-slate-400 mb-1 block">Bio</label>
          <textarea value={bio} onChange={e => setBio(e.target.value)} maxLength={200} rows={3}
            className="w-full px-4 py-2.5 bg-dark-400 border border-dark-100 rounded-xl text-white outline-none focus:border-cyan-500/40 resize-none" />
          <p className="text-[10px] text-slate-500 mt-1">{bio.length}/200</p>
        </div>

        {msg && <p className={`text-sm ${msg.includes('fail') || msg.includes('Fail') ? 'text-red-400' : 'text-green-400'}`}>{msg}</p>}

        <div className="flex gap-3">
          <button type="button" onClick={() => navigate('/profile')}
            className="flex-1 py-2.5 bg-dark-200 text-slate-300 rounded-xl font-medium">Cancel</button>
          <button type="submit" disabled={loading}
            className="flex-1 py-2.5 bg-gradient-to-r from-cyan-500 to-blue-500 text-white rounded-xl font-medium disabled:opacity-50">
            {loading ? 'Saving...' : 'Save'}
          </button>
        </div>
      </form>
    </div>
  )
}
