import { useEffect, useState, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import api from '../api/axios'
import { getSocket } from '../api/socket'
import { useAuth } from '../context/AuthContext'
import { useCall } from '../context/CallContext'
import GroupInfo from '../components/GroupInfo'

interface Message {
  _id: string
  content: string
  type: string
  mediaUrl?: string
  sender: { _id: string; username: string; fullName: string }
  createdAt: string
  edited?: boolean
  deleted?: boolean
  forwarded?: boolean
  readBy?: string[]
}

export default function Chat() {
  const { id } = useParams()
  const { user } = useAuth()
  const { startCall, startGroupCall } = useCall()
  const navigate = useNavigate()
  const [messages, setMessages] = useState<Message[]>([])
  const [conversation, setConversation] = useState<any>(null)
  const [text, setText] = useState('')
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [recording, setRecording] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editText, setEditText] = useState('')
  const [menuId, setMenuId] = useState<string | null>(null)
  const [forwardMsgId, setForwardMsgId] = useState<string | null>(null)
  const [forwardList, setForwardList] = useState<any[]>([])
  const [showGroupInfo, setShowGroupInfo] = useState(false)
  const [otherOnline, setOtherOnline] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])

  const otherUser = conversation?.participants?.find(
    (p: any) => p._id !== user?.id && p._id !== (user as any)?._id
  )

  useEffect(() => {
    if (!id) return
    const load = async () => {
      try {
        const convRes = await api.get('/chat/conversations')
        setConversation(convRes.data.conversations.find((c: any) => c._id === id) || null)
        const msgRes = await api.get(`/chat/conversations/${id}/messages`)
        setMessages(msgRes.data.messages)
        // Mark messages as seen
        const socket = getSocket()
        if (socket) socket.emit('mark_seen', { conversationId: id })
      } catch (err) { console.error(err) }
      finally { setLoading(false) }
    }
    load()
  }, [id])

  useEffect(() => {
    const socket = getSocket()
    if (!socket) return
    const onReceive = (data: any) => {
      if (data.conversationId === id) {
        setMessages(prev => prev.some(m => m._id === data.message._id) ? prev : [...prev, data.message])
      }
    }
    const onEdit = (data: any) => {
      setMessages(prev => prev.map(m => m._id === data.message._id ? data.message : m))
    }
    const onDelete = (data: any) => {
      if (data.conversationId === id) {
        setMessages(prev => prev.map(m => m._id === data.messageId ? { ...m, deleted: true, content: 'This message was deleted', mediaUrl: '' } : m))
      }
    }
    socket.on('receive_message', onReceive)
    socket.on('message_edited', onEdit)
    socket.on('message_deleted', onDelete)
    const onSeen = (data: any) => {
      if (data.conversationId === id) {
        setMessages(prev => prev.map(m => {
          if (m.sender._id === user?.id || m.sender._id === (user as any)?._id) {
            return { ...m, readBy: [...(m as any).readBy || [], data.seenBy] }
          }
          return m
        }))
      }
    }
    const onOnline = (data: any) => {
      if (otherUser && data.userId === otherUser._id) setOtherOnline(true)
    }
    const onOffline = (data: any) => {
      if (otherUser && data.userId === otherUser._id) setOtherOnline(false)
    }
    socket.on('messages_seen', onSeen)
    socket.on('user_online', onOnline)
    socket.on('user_offline', onOffline)
    // Also mark seen when receiving new messages while in chat
    const onReceiveAndSeen = (data: any) => {
      onReceive(data)
      if (data.conversationId === id) socket.emit('mark_seen', { conversationId: id })
    }
    socket.off('receive_message', onReceive)
    socket.on('receive_message', onReceiveAndSeen)
    return () => {
      socket.off('receive_message', onReceiveAndSeen)
      socket.off('message_edited', onEdit)
      socket.off('message_deleted', onDelete)
      socket.off('messages_seen', onSeen)
      socket.off('user_online', onOnline)
      socket.off('user_offline', onOffline)
    }
  }, [id])

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [messages])

  const sendText = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!text.trim() || !id) return
    const content = text.trim()
    setText('')
    const socket = getSocket()
    if (socket) socket.emit('send_message', { conversationId: id, content, type: 'text' })
    else {
      const res = await api.post(`/chat/conversations/${id}/messages`, { content })
      setMessages(prev => [...prev, res.data.message])
    }
  }

  const sendFile = async (file: File) => {
    if (!id) return
    setUploading(true)
    try {
      const form = new FormData()
      form.append('file', file)
      const res = await api.post(`/chat/conversations/${id}/media`, form)
      setMessages(prev => prev.some(m => m._id === res.data.message._id) ? prev : [...prev, res.data.message])
    } catch (err: any) { alert(err.response?.data?.message || 'Upload failed') }
    finally { setUploading(false) }
  }

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const recorder = new MediaRecorder(stream)
      chunksRef.current = []
      recorder.ondataavailable = e => chunksRef.current.push(e.data)
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' })
        sendFile(new File([blob], `voice-${Date.now()}.webm`, { type: 'audio/webm' }))
        stream.getTracks().forEach(t => t.stop())
      }
      mediaRecorderRef.current = recorder
      recorder.start()
      setRecording(true)
    } catch { alert('Microphone access denied') }
  }

  const saveEdit = async () => {
    if (!editingId || !editText.trim()) return
    try {
      await api.patch(`/chat/messages/${editingId}`, { content: editText.trim() })
      setEditingId(null)
    } catch (err) { console.error(err) }
  }

  const deleteMsg = async (msgId: string) => {
    if (!confirm('Delete this message?')) return
    try {
      await api.delete(`/chat/messages/${msgId}`)
      setMenuId(null)
    } catch (err) { console.error(err) }
  }

  const openForward = async (msgId: string) => {
    setMenuId(null)
    try {
      const res = await api.get('/chat/conversations')
      const others = res.data.conversations.filter((c: any) => c._id !== id)
      if (others.length === 0) return alert('No other chats to forward to')
      setForwardList(others)
      setForwardMsgId(msgId)
    } catch (err) { console.error(err) }
  }

  const doForward = async (conversationId: string) => {
    if (!forwardMsgId) return
    try {
      await api.post(`/chat/messages/${forwardMsgId}/forward`, { conversationId })
      setForwardMsgId(null)
      alert('Message forwarded!')
    } catch (err) { console.error(err) }
  }

  const getConvName = (conv: any) => {
    if (conv.isGroup) return conv.groupName || 'Group'
    const other = conv.participants?.find((p: any) => p._id !== user?.id)
    return other?.fullName || other?.username || 'Chat'
  }

  const renderMedia = (msg: Message) => {
    if (!msg.mediaUrl || msg.deleted) return null
    const url = msg.mediaUrl.startsWith('http') ? msg.mediaUrl : `${window.location.protocol}//${window.location.hostname}:5000${msg.mediaUrl}`
    if (msg.type === 'image') return <img src={url} alt="" className="max-w-full rounded-lg max-h-60 object-cover mt-1" />
    if (msg.type === 'video') return <video src={url} controls className="max-w-full rounded-lg max-h-60 mt-1" />
    if (msg.type === 'voice') return <audio src={url} controls className="mt-1 w-48" />
    return null
  }

  const isMe = (msg: Message) => msg.sender._id === user?.id || msg.sender._id === (user as any)?._id

  if (loading) return <div className="text-center py-12 text-slate-400">Loading chat...</div>

  return (
    <div className="flex flex-col h-[calc(100vh-8rem)] bg-dark-400 rounded-2xl border overflow-hidden">
      <div className="flex items-center gap-3 px-4 py-3 border-b bg-dark-300">
        <button onClick={() => navigate('/chats')} className="text-sky-600 font-medium">← Back</button>
        <div className="w-10 h-10 rounded-full bg-sky-100 flex items-center justify-center text-sky-600 font-bold">
          {conversation?.isGroup ? (conversation.groupName?.[0] || 'G').toUpperCase() : (otherUser?.username?.[0] || '?').toUpperCase()}
        </div>
        <div>
          <p className="font-semibold">{conversation?.isGroup ? conversation.groupName : otherUser?.fullName || otherUser?.username}</p>
          {conversation?.isGroup && <p className="text-xs text-slate-400">{conversation.participants?.length} members</p>}
        </div>
      
        
        {conversation?.isGroup && (
          <div className="ml-auto flex gap-2">
            <button
              onClick={() => setShowGroupInfo(true)}
              className="w-9 h-9 rounded-full bg-dark-200 text-slate-300 flex items-center justify-center hover:bg-dark-100 transition"
              title="Group Info"
            >ℹ️</button>
            <button
              onClick={() => startGroupCall(conversation._id, conversation.participants, 'voice')}
              className="w-9 h-9 rounded-full bg-green-500/20 text-green-400 flex items-center justify-center hover:bg-green-500/30 transition"
              title="Group Voice Call"
            >📞</button>
            <button
              onClick={() => startGroupCall(conversation._id, conversation.participants, 'video')}
              className="w-9 h-9 rounded-full bg-cyan-500/20 text-cyan-400 flex items-center justify-center hover:bg-cyan-500/30 transition"
              title="Group Video Call"
            >📹</button>
          </div>
        )}

        {!conversation?.isGroup && otherUser && (
          <div className="ml-auto flex gap-2">
            <button
              onClick={() => startCall({ id: otherUser._id, username: otherUser.username, fullName: otherUser.fullName, profilePic: otherUser.profilePic }, 'voice')}
              className="w-9 h-9 rounded-full bg-green-500/20 text-green-400 flex items-center justify-center hover:bg-green-500/30 transition"
              title="Voice Call"
            >📞</button>
            <button
              onClick={() => startCall({ id: otherUser._id, username: otherUser.username, fullName: otherUser.fullName, profilePic: otherUser.profilePic }, 'video')}
              className="w-9 h-9 rounded-full bg-cyan-500/20 text-cyan-400 flex items-center justify-center hover:bg-cyan-500/30 transition"
              title="Video Call"
            >📹</button>
          </div>
        )}

      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.map(msg => (
          <div key={msg._id} className={`flex ${isMe(msg) ? 'justify-end' : 'justify-start'} relative`}>
            <div
              className={`max-w-[75%] px-4 py-2 rounded-2xl text-sm ${
                isMe(msg) ? 'bg-sky-500 text-white rounded-br-md' : 'bg-dark-200 text-white rounded-bl-md'
              } ${msg.deleted ? 'opacity-60 italic' : ''}`}
              onContextMenu={e => { e.preventDefault(); if (isMe(msg) && !msg.deleted) setMenuId(msg._id) }}
              onClick={() => menuId && setMenuId(null)}
            >
              {!isMe(msg) && conversation?.isGroup && (
                <p className="text-xs font-medium text-sky-600 mb-0.5">{msg.sender.username}</p>
              )}
              {msg.forwarded && <p className="text-[10px] opacity-70 mb-0.5">Forwarded</p>}
              {editingId === msg._id ? (
                <div className="flex gap-1">
                  <input value={editText} onChange={e => setEditText(e.target.value)}
                    className="flex-1 px-2 py-1 rounded text-white text-sm" autoFocus />
                  <button onClick={saveEdit} className="text-xs underline">Save</button>
                  <button onClick={() => setEditingId(null)} className="text-xs underline">Cancel</button>
                </div>
              ) : (
                <>
                  {msg.content && <p>{msg.content}</p>}
                  {renderMedia(msg)}
                  <p className={`text-[10px] mt-1 ${isMe(msg) ? 'text-sky-100' : 'text-gray-400'}`}>
                    {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    {msg.edited && ' · edited'}
                    {isMe(msg) && !msg.deleted && (
                      <span className="ml-1">{(msg.readBy && msg.readBy.length > 1) ? '✓✓' : '✓'}</span>
                    )}
                  </p>
                </>
              )}
            </div>

            {/* Context menu */}
            {menuId === msg._id && (
              <div className="absolute right-0 top-0 bg-dark-400 shadow-lg rounded-xl border text-sm z-10 py-1 min-w-[120px]">
                <button onClick={() => { setEditingId(msg._id); setEditText(msg.content); setMenuId(null) }}
                  className="w-full text-left px-4 py-2 hover:bg-dark-300 text-slate-300">Edit</button>
                <button onClick={() => openForward(msg._id)}
                  className="w-full text-left px-4 py-2 hover:bg-dark-300 text-slate-300">Forward</button>
                <button onClick={() => deleteMsg(msg._id)}
                  className="w-full text-left px-4 py-2 hover:bg-dark-300 text-red-500">Delete</button>
              </div>
            )}
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      <div className="border-t p-3">
        <form onSubmit={sendText} className="flex gap-2 items-center">
          <input type="file" ref={fileRef} onChange={e => e.target.files?.[0] && sendFile(e.target.files[0])} accept="image/*,video/*,audio/*" className="hidden" />
          <button type="button" onClick={() => fileRef.current?.click()} className="p-2 text-slate-400 hover:text-sky-600">📎</button>
          <button type="button" onClick={recording ? () => { mediaRecorderRef.current?.stop(); setRecording(false) } : startRecording}
            className={`p-2 ${recording ? 'text-red-500 animate-pulse' : 'text-slate-400 hover:text-sky-600'}`}>🎤</button>
          <input type="text" value={text} onChange={e => setText(e.target.value)}
            placeholder={uploading ? 'Uploading...' : recording ? 'Recording...' : 'Type a message...'}
            disabled={uploading || recording}
            className="flex-1 px-4 py-2.5 border rounded-full outline-none focus:ring-2 focus:ring-sky-500 text-sm" />
          <button type="submit" disabled={!text.trim() || uploading}
            className="px-5 py-2.5 bg-sky-500 hover:bg-sky-600 disabled:bg-sky-300 text-white rounded-full text-sm">Send</button>
        </form>
        <p className="text-[10px] text-gray-400 mt-1 text-center">Right-click your message for Edit / Delete / Forward</p>
      
      
      {showGroupInfo && conversation && (
        <GroupInfo
          conversationId={conversation._id}
          onClose={() => setShowGroupInfo(false)}
          onUpdated={async () => {
            const convRes = await api.get('/chat/conversations')
            setConversation(convRes.data.conversations.find((c: any) => c._id === id) || conversation)
          }}
        />
      )}

      {/* Forward picker modal */}
      {forwardMsgId && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4" onClick={() => setForwardMsgId(null)}>
          <div className="bg-dark-300 rounded-2xl w-full max-w-sm max-h-[70vh] overflow-hidden border border-dark-100" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center p-4 border-b border-dark-100">
              <h3 className="font-semibold text-white">Forward to...</h3>
              <button onClick={() => setForwardMsgId(null)} className="text-slate-400">✕</button>
            </div>
            <div className="overflow-y-auto max-h-80 p-2">
              {forwardList.map((c: any) => (
                <button key={c._id} onClick={() => doForward(c._id)}
                  className="w-full flex items-center gap-3 p-3 hover:bg-dark-200 rounded-xl text-left transition">
                  <div className="w-10 h-10 rounded-full bg-cyan-500/20 flex items-center justify-center text-cyan-400 font-bold">
                    {getConvName(c).charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <p className="text-white font-medium">{getConvName(c)}</p>
                    {c.isGroup && <p className="text-xs text-cyan-400">Group</p>}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

</div>
    </div>
  )
}
