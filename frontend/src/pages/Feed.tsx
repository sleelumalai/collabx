import { useEffect, useState, useRef } from 'react'
import { Link } from 'react-router-dom'
import api from '../api/axios'
import { useAuth } from '../context/AuthContext'

interface Post {
  _id: string
  content: string
  image?: string
  author: { _id: string; username: string; fullName: string }
  likes: any[]
  comments: any[]
  views: any[]
  createdAt: string
  expiresAt: string
}

export default function Feed() {
  const { user } = useAuth()
  const [posts, setPosts] = useState<Post[]>([])
  const [loading, setLoading] = useState(true)
  const [showCreate, setShowCreate] = useState(false)
  const [content, setContent] = useState('')
  const [image, setImage] = useState<File | null>(null)
  const [preview, setPreview] = useState('')
  const [posting, setPosting] = useState(false)
  const [commentText, setCommentText] = useState<{ [key: string]: string }>({})
  const [showLikes, setShowLikes] = useState<string | null>(null)
  const [showViews, setShowViews] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const loadFeed = async () => {
    try {
      const res = await api.get('/posts/feed')
      setPosts(res.data.posts)
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { loadFeed() }, [])

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!content.trim() && !image) return
    setPosting(true)
    try {
      const form = new FormData()
      form.append('content', content)
      if (image) form.append('image', image)
      await api.post('/posts', form, { headers: { 'Content-Type': 'multipart/form-data' } })
      setContent('')
      setImage(null)
      setPreview('')
      setShowCreate(false)
      loadFeed()
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to post')
    } finally {
      setPosting(false)
    }
  }

  const onImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      setImage(file)
      setPreview(URL.createObjectURL(file))
    }
  }

  const toggleLike = async (postId: string) => {
    try {
      const res = await api.post(`/posts/${postId}/like`)
      setPosts(prev => prev.map(p => {
        if (p._id !== postId) return p
        return { ...p, likes: res.data.likes }
      }))
    } catch (err) { console.error(err) }
  }

  const addComment = async (postId: string) => {
    const text = commentText[postId]?.trim()
    if (!text) return
    try {
      const res = await api.post(`/posts/${postId}/comment`, { text })
      setPosts(prev => prev.map(p => p._id === postId ? { ...p, comments: res.data.comments } : p))
      setCommentText(prev => ({ ...prev, [postId]: '' }))
    } catch (err) { console.error(err) }
  }

  const deletePost = async (postId: string) => {
    if (!confirm('Delete this post?')) return
    try {
      await api.delete(`/posts/${postId}`)
      setPosts(prev => prev.filter(p => p._id !== postId))
    } catch (err) { console.error(err) }
  }

  const isLiked = (post: Post) => post.likes?.some((l: any) => l._id === user?.id || l === user?.id)

  const timeLeft = (expiresAt: string) => {
    const diff = new Date(expiresAt).getTime() - Date.now()
    if (diff <= 0) return 'Expired'
    const h = Math.floor(diff / 3600000)
    const m = Math.floor((diff % 3600000) / 60000)
    return `${h}h ${m}m left`
  }

  const imgUrl = (path: string) => path?.startsWith('http') ? path : `${window.location.protocol}//${window.location.hostname}:5000${path}`

  if (loading) return <div className="text-center py-12 text-slate-400">Loading feed...</div>

  return (
    <div className="space-y-6 max-w-xl mx-auto">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-white">Feed</h1>
        <button onClick={() => setShowCreate(true)}
          className="px-4 py-2 bg-sky-500 hover:bg-sky-600 text-white text-sm font-medium rounded-xl transition">
          + Create Post
        </button>
      </div>

      {/* Create Modal */}
      {showCreate && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-dark-300 rounded-2xl w-full max-w-md p-6 space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="font-semibold text-lg">Create Post</h2>
              <button onClick={() => setShowCreate(false)}>✕</button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3">
              <textarea value={content} onChange={e => setContent(e.target.value)}
                placeholder="What's on your mind?" rows={3}
                className="w-full px-4 py-3 border border-dark-100 rounded-xl outline-none focus:ring-2 focus:ring-sky-500 resize-none" />
              {preview && <img src={preview} alt="" className="w-full rounded-xl max-h-48 object-cover" />}
              <div className="flex gap-2">
                <input type="file" ref={fileRef} accept="image/*" onChange={onImageChange} className="hidden" />
                <button type="button" onClick={() => fileRef.current?.click()}
                  className="px-4 py-2 bg-dark-200 rounded-xl text-sm">📷 Image</button>
                <button type="submit" disabled={posting}
                  className="flex-1 py-2 bg-sky-500 hover:bg-sky-600 text-white rounded-xl font-medium disabled:opacity-50">
                  {posting ? 'Posting...' : 'Post'}
                </button>
              </div>
              <p className="text-xs text-gray-400">Posts auto-delete after 24 hours</p>
            </form>
          </div>
        </div>
      )}

      {/* Likes Modal */}
      {showLikes && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4" onClick={() => setShowLikes(null)}>
          <div className="bg-dark-300 rounded-2xl w-full max-w-sm p-4 max-h-80 overflow-y-auto" onClick={e => e.stopPropagation()}>
            <h3 className="font-semibold mb-3">Liked by</h3>
            {posts.find(p => p._id === showLikes)?.likes.map((l: any) => (
              <div key={l._id} className="flex items-center gap-2 py-2">
                <div className="w-8 h-8 rounded-full bg-sky-100 flex items-center justify-center text-sky-600 font-bold text-sm">
                  {l.username?.[0]?.toUpperCase()}
                </div>
                <span className="text-sm">@{l.username}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Views Modal */}
      {showViews && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4" onClick={() => setShowViews(null)}>
          <div className="bg-dark-300 rounded-2xl w-full max-w-sm p-4 max-h-80 overflow-y-auto" onClick={e => e.stopPropagation()}>
            <h3 className="font-semibold mb-3">Viewed by</h3>
            {posts.find(p => p._id === showViews)?.views.map((v: any) => (
              <div key={v._id} className="flex items-center gap-2 py-2">
                <div className="w-8 h-8 rounded-full bg-sky-100 flex items-center justify-center text-sky-600 font-bold text-sm">
                  {v.username?.[0]?.toUpperCase()}
                </div>
                <span className="text-sm">@{v.username}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Posts */}
      {posts.length === 0 ? (
        <div className="bg-dark-300 rounded-2xl border p-12 text-center text-slate-400">
          No posts yet. Follow people or create your first post!
        </div>
      ) : posts.map(post => (
        <div key={post._id} className="bg-dark-300 rounded-2xl border border-dark-100 overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between p-4">
            <Link to={`/user/${post.author._id}`} className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-sky-100 flex items-center justify-center text-sky-600 font-bold">
                {post.author.username[0].toUpperCase()}
              </div>
              <div>
                <p className="font-semibold text-sm">{post.author.fullName || post.author.username}</p>
                <p className="text-xs text-gray-400">@{post.author.username} · {timeLeft(post.expiresAt)}</p>
              </div>
            </Link>
            {(post.author._id === user?.id) && (
              <button onClick={() => deletePost(post._id)} className="text-red-500 text-sm hover:underline">Delete</button>
            )}
          </div>

          {/* Content */}
          {post.content && <p className="px-4 pb-3 text-white whitespace-pre-wrap">{post.content}</p>}
          {post.image && (
            <img src={imgUrl(post.image)} alt="" className="w-full max-h-96 object-cover" />
          )}

          {/* Actions */}
          <div className="px-4 py-3 flex items-center gap-4 text-sm">
            <button onClick={() => toggleLike(post._id)} className={`font-medium ${isLiked(post) ? 'text-red-500' : 'text-gray-600'}`}>
              {isLiked(post) ? '❤️' : '🤍'} {post.likes?.length || 0}
            </button>
            <button onClick={() => setShowLikes(post._id)} className="text-slate-400 hover:underline text-xs">
              View likes
            </button>
            <button onClick={() => setShowViews(post._id)} className="text-slate-400 hover:underline text-xs">
              👁 {post.views?.length || 0} views
            </button>
          </div>

          {/* Comments */}
          <div className="px-4 pb-3 space-y-2">
            {post.comments?.slice(-3).map((c: any, i: number) => (
              <p key={i} className="text-sm">
                <span className="font-semibold">@{c.user?.username}</span> {c.text}
              </p>
            ))}
            {post.comments?.length > 3 && (
              <p className="text-xs text-gray-400">View all {post.comments.length} comments</p>
            )}
            <div className="flex gap-2 pt-1">
              <input
                value={commentText[post._id] || ''}
                onChange={e => setCommentText(prev => ({ ...prev, [post._id]: e.target.value }))}
                placeholder="Add a comment..."
                className="flex-1 text-sm px-3 py-1.5 border border-dark-100 rounded-full outline-none focus:ring-1 focus:ring-sky-400"
                onKeyDown={e => e.key === 'Enter' && addComment(post._id)}
              />
              <button onClick={() => addComment(post._id)} className="text-sky-500 text-sm font-medium">Post</button>
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}
