import { useEffect, useRef, useState } from 'react'
import { getSocket } from '../api/socket'
import { useAuth } from '../context/AuthContext'

interface PeerInfo {
  id: string
  username: string
  fullName?: string
  stream?: MediaStream
}

interface Props {
  conversationId: string
  callType: 'voice' | 'video'
  participants: { _id: string; username: string; fullName?: string }[]
  isHost: boolean
  onClose: () => void
}

const iceServers = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' }
  ]
}

export default function GroupCallModal({ conversationId, callType, participants, isHost, onClose }: Props) {
  const { user } = useAuth()
  const [peers, setPeers] = useState<Map<string, PeerInfo>>(new Map())
  const [status, setStatus] = useState(isHost ? 'Starting group call...' : 'Joining...')
  const [muted, setMuted] = useState(false)
  const localVideoRef = useRef<HTMLVideoElement>(null)
  const localStreamRef = useRef<MediaStream | null>(null)
  const pcsRef = useRef<Map<string, RTCPeerConnection>>(new Map())
  const ringtoneStopRef = useRef<(() => void) | null>(null)

  const others = participants.filter(p => p._id !== user?.id)
  const participantIds = participants.map(p => p._id)

  const startRingtone = () => {
    try {
      const ctx = new AudioContext()
      const ring = () => {
        const o = ctx.createOscillator()
        const g = ctx.createGain()
        o.connect(g); g.connect(ctx.destination)
        o.frequency.value = 440; g.gain.value = 0.12
        o.start(); g.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.35)
        o.stop(ctx.currentTime + 0.35)
      }
      ring()
      const iv = setInterval(ring, 1800)
      ringtoneStopRef.current = () => { clearInterval(iv); ctx.close() }
    } catch {}
  }
  const stopRingtone = () => { ringtoneStopRef.current?.(); ringtoneStopRef.current = null }

  const getMedia = async () => {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: callType === 'video'
    })
    localStreamRef.current = stream
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = stream
      localVideoRef.current.muted = true
    }
    return stream
  }

  const createPC = (peerId: string) => {
    if (pcsRef.current.has(peerId)) return pcsRef.current.get(peerId)!
    const pc = new RTCPeerConnection(iceServers)
    localStreamRef.current?.getTracks().forEach(t => pc.addTrack(t, localStreamRef.current!))
    pc.onicecandidate = (e) => {
      if (e.candidate) {
        getSocket()?.emit('group_ice_candidate', {
          to: peerId,
          candidate: e.candidate,
          conversationId
        })
      }
    }
    pc.ontrack = (e) => {
      setPeers(prev => {
        const next = new Map(prev)
        const existing = next.get(peerId) || { id: peerId, username: 'User' }
        next.set(peerId, { ...existing, stream: e.streams[0] })
        return next
      })
    }
    pcsRef.current.set(peerId, pc)
    return pc
  }

  const cleanup = () => {
    stopRingtone()
    localStreamRef.current?.getTracks().forEach(t => t.stop())
    pcsRef.current.forEach(pc => pc.close())
    pcsRef.current.clear()
    getSocket()?.emit('group_call_leave', { conversationId, participantIds })
  }

  useEffect(() => {
    let cancelled = false
    const start = async () => {
      try {
        if (!isHost) startRingtone()
        await getMedia()
        if (cancelled) return

        if (isHost) {
          setStatus('Calling group members...')
          getSocket()?.emit('group_call_start', {
            conversationId,
            callType,
            fromUser: { id: user?.id, username: user?.username, fullName: user?.fullName },
            participantIds
          })
          // Host waits for others to send offers when they join
          setStatus('In call')
        } else {
          // Joiner: create offer to host and each other later via signals
          setStatus('Connecting...')
          stopRingtone()
        }
      } catch (e) {
        setStatus('Camera/Mic access denied')
        setTimeout(() => { cleanup(); onClose() }, 2000)
      }
    }
    start()

    const socket = getSocket()
    if (!socket) return

    const onPeerOffer = async (data: any) => {
      if (data.conversationId !== conversationId) return
      const pc = createPC(data.from)
      await pc.setRemoteDescription(new RTCSessionDescription(data.offer))
      const answer = await pc.createAnswer()
      await pc.setLocalDescription(answer)
      socket.emit('group_call_answer', { to: data.from, answer, conversationId })
      setPeers(prev => {
        const next = new Map(prev)
        next.set(data.from, {
          id: data.from,
          username: data.fromUser?.username || 'User',
          fullName: data.fromUser?.fullName
        })
        return next
      })
      setStatus('In call')
    }

    const onPeerAnswer = async (data: any) => {
      if (data.conversationId !== conversationId) return
      const pc = pcsRef.current.get(data.from)
      if (pc) await pc.setRemoteDescription(new RTCSessionDescription(data.answer))
      setStatus('In call')
    }

    const onIce = async (data: any) => {
      if (data.conversationId !== conversationId) return
      const pc = pcsRef.current.get(data.from)
      if (pc && data.candidate) {
        try { await pc.addIceCandidate(new RTCIceCandidate(data.candidate)) } catch {}
      }
    }

    const onLeft = (data: any) => {
      if (data.conversationId !== conversationId) return
      pcsRef.current.get(data.from)?.close()
      pcsRef.current.delete(data.from)
      setPeers(prev => {
        const next = new Map(prev)
        next.delete(data.from)
        return next
      })
    }

    // When someone joins after invite, they should offer to existing members
    const onInvite = async (data: any) => {
      // handled at App level for showing join UI - if already in this modal as joiner, connect to host
    }

    socket.on('group_peer_offer', onPeerOffer)
    socket.on('group_peer_answer', onPeerAnswer)
    socket.on('group_ice_candidate', onIce)
    socket.on('group_peer_left', onLeft)

    // Joiner: send offers to all other participants
    const joinAndOffer = async () => {
      if (isHost) return
      await new Promise(r => setTimeout(r, 500))
      for (const p of others) {
        try {
          const pc = createPC(p._id)
          const offer = await pc.createOffer()
          await pc.setLocalDescription(offer)
          socket.emit('group_call_join', {
            conversationId,
            to: p._id,
            offer,
            fromUser: { id: user?.id, username: user?.username, fullName: user?.fullName }
          })
        } catch (e) { console.error(e) }
      }
      setStatus('In call')
      stopRingtone()
    }
    if (!isHost) joinAndOffer()

    return () => {
      cancelled = true
      socket.off('group_peer_offer', onPeerOffer)
      socket.off('group_peer_answer', onPeerAnswer)
      socket.off('group_ice_candidate', onIce)
      socket.off('group_peer_left', onLeft)
    }
  }, [])

  const endCall = () => {
    cleanup()
    onClose()
  }

  const toggleMute = () => {
    localStreamRef.current?.getAudioTracks().forEach(t => { t.enabled = muted })
    setMuted(!muted)
  }

  const peerList = Array.from(peers.values())

  return (
    <div className="fixed inset-0 z-[100] bg-dark-500 flex flex-col">
      <div className="p-4 text-center">
        <h2 className="text-white font-bold text-lg">Group {callType === 'video' ? 'Video' : 'Voice'} Call</h2>
        <p className="text-cyan-400 text-sm">{status} · {peerList.length + 1} in call</p>
      </div>

      <div className={`flex-1 grid gap-2 p-3 ${callType === 'video' ? 'grid-cols-2' : 'grid-cols-1 place-items-center'}`}>
        {/* Local */}
        <div className="relative bg-dark-300 rounded-xl overflow-hidden aspect-video flex items-center justify-center">
          {callType === 'video' ? (
            <video ref={localVideoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
          ) : (
            <div className="w-20 h-20 rounded-full bg-cyan-500/30 flex items-center justify-center text-2xl text-cyan-400 font-bold">
              {user?.username?.[0]?.toUpperCase()}
            </div>
          )}
          <span className="absolute bottom-2 left-2 text-xs text-white bg-black/50 px-2 py-0.5 rounded">You</span>
        </div>

        {peerList.map(peer => (
          <div key={peer.id} className="relative bg-dark-300 rounded-xl overflow-hidden aspect-video flex items-center justify-center">
            {callType === 'video' && peer.stream ? (
              <video
                autoPlay playsInline
                ref={el => { if (el && peer.stream) el.srcObject = peer.stream }}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-20 h-20 rounded-full bg-blue-500/30 flex items-center justify-center text-2xl text-blue-400 font-bold">
                {peer.username?.[0]?.toUpperCase() || '?'}
              </div>
            )}
            <span className="absolute bottom-2 left-2 text-xs text-white bg-black/50 px-2 py-0.5 rounded">
              {peer.fullName || peer.username}
            </span>
          </div>
        ))}
      </div>

      <div className="p-6 flex justify-center gap-4">
        <button onClick={toggleMute}
          className={`w-14 h-14 rounded-full flex items-center justify-center text-xl ${muted ? 'bg-red-500' : 'bg-white/20'} text-white`}>
          {muted ? '🔇' : '🎤'}
        </button>
        <button onClick={endCall}
          className="w-16 h-16 rounded-full bg-red-500 hover:bg-red-600 flex items-center justify-center text-2xl text-white">
          📞
        </button>
      </div>
    </div>
  )
}
