import { useEffect, useRef, useState } from 'react'
import { getSocket } from '../api/socket'
import { useAuth } from '../context/AuthContext'

interface CallModalProps {
  mode: 'incoming' | 'outgoing' | 'active' | null
  callType: 'voice' | 'video'
  remoteUser: { id: string; username: string; fullName?: string; profilePic?: string } | null
  onClose: () => void
  // for outgoing we create offer; for incoming we have offer
  incomingOffer?: RTCSessionDescriptionInit | null
}

export default function CallModal({ mode, callType, remoteUser, onClose, incomingOffer }: CallModalProps) {
  const { user } = useAuth()
  const localVideoRef = useRef<HTMLVideoElement>(null)
  const remoteVideoRef = useRef<HTMLVideoElement>(null)
  const pcRef = useRef<RTCPeerConnection | null>(null)
  const localStreamRef = useRef<MediaStream | null>(null)
  const ringtoneRef = useRef<{ stop: () => void } | null>(null)
  const [status, setStatus] = useState(mode === 'incoming' ? 'Incoming call...' : 'Calling...')
  const [muted, setMuted] = useState(false)
  const [camOff, setCamOff] = useState(false)

  const iceServers = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' }
    ]
  }

  // Ringtone using Web Audio API (pleasant double-ring tone)
  const startRingtone = () => {
    try {
      const ctx = new AudioContext()
      const playRing = () => {
        if (!ringtoneRef.current) return
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.connect(gain)
        gain.connect(ctx.destination)
        osc.frequency.value = 440
        gain.gain.value = 0.15
        osc.start()
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.4)
        osc.stop(ctx.currentTime + 0.4)
        setTimeout(() => {
          const osc2 = ctx.createOscillator()
          const gain2 = ctx.createGain()
          osc2.connect(gain2)
          gain2.connect(ctx.destination)
          osc2.frequency.value = 480
          gain2.gain.value = 0.15
          osc2.start()
          gain2.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.4)
          osc2.stop(ctx.currentTime + 0.4)
        }, 200)
      }
      playRing()
      const interval = setInterval(playRing, 2000)
      ;(ringtoneRef as any).current = { stop: () => { clearInterval(interval); ctx.close() } }
    } catch (e) {
      console.error('Ringtone error', e)
    }
  }

  const stopRingtone = () => {
    try {
      ;(ringtoneRef as any).current?.stop?.()
      ringtoneRef.current = null
    } catch {}
  }

  const cleanup = () => {
    stopRingtone()
    localStreamRef.current?.getTracks().forEach(t => t.stop())
    pcRef.current?.close()
    pcRef.current = null
    localStreamRef.current = null
  }

  const createPC = () => {
    const pc = new RTCPeerConnection(iceServers)
    pc.onicecandidate = (e) => {
      if (e.candidate && remoteUser) {
        getSocket()?.emit('ice_candidate', {
          to: remoteUser.id,
          candidate: e.candidate
        })
      }
    }
    pc.ontrack = (e) => {
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = e.streams[0]
      }
    }
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') setStatus('Connected')
      if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') {
        setStatus('Call ended')
        setTimeout(() => { cleanup(); onClose() }, 1000)
      }
    }
    pcRef.current = pc
    return pc
  }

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

  // Outgoing call
  useEffect(() => {
    if (mode !== 'outgoing' || !remoteUser || !user) return
    let cancelled = false

    const start = async () => {
      try {
        startRingtone()
        const stream = await getMedia()
        if (cancelled) return
        const pc = createPC()
        stream.getTracks().forEach(track => pc.addTrack(track, stream))
        const offer = await pc.createOffer()
        await pc.setLocalDescription(offer)
        getSocket()?.emit('call_user', {
          to: remoteUser.id,
          offer,
          callType,
          fromUser: {
            id: user.id,
            username: user.username,
            fullName: user.fullName,
            profilePic: user.profilePic
          }
        })
        setStatus('Ringing...')
      } catch (err) {
        console.error(err)
        setStatus('Could not access camera/mic')
        setTimeout(() => { cleanup(); onClose() }, 2000)
      }
    }
    start()
    return () => { cancelled = true }
  }, [mode])

  // Incoming call - wait for accept
  useEffect(() => {
    if (mode === 'incoming') {
      startRingtone()
      return () => stopRingtone()
    }
  }, [mode])

  // Socket listeners for call lifecycle
  useEffect(() => {
    const socket = getSocket()
    if (!socket) return

    const onAnswered = async (data: any) => {
      stopRingtone()
      setStatus('Connecting...')
      if (pcRef.current && data.answer) {
        await pcRef.current.setRemoteDescription(new RTCSessionDescription(data.answer))
      }
    }

    const onIce = async (data: any) => {
      if (pcRef.current && data.candidate) {
        try {
          await pcRef.current.addIceCandidate(new RTCIceCandidate(data.candidate))
        } catch (e) {}
      }
    }

    const onRejected = () => {
      stopRingtone()
      setStatus('Call rejected')
      setTimeout(() => { cleanup(); onClose() }, 1500)
    }

    const onEnded = () => {
      stopRingtone()
      setStatus('Call ended')
      setTimeout(() => { cleanup(); onClose() }, 1000)
    }

    socket.on('call_answered', onAnswered)
    socket.on('ice_candidate', onIce)
    socket.on('call_rejected', onRejected)
    socket.on('call_ended', onEnded)

    return () => {
      socket.off('call_answered', onAnswered)
      socket.off('ice_candidate', onIce)
      socket.off('call_rejected', onRejected)
      socket.off('call_ended', onEnded)
    }
  }, [remoteUser])

  const acceptCall = async () => {
    if (!remoteUser || !incomingOffer) return
    stopRingtone()
    setStatus('Connecting...')
    try {
      const stream = await getMedia()
      const pc = createPC()
      stream.getTracks().forEach(track => pc.addTrack(track, stream))
      await pc.setRemoteDescription(new RTCSessionDescription(incomingOffer))
      const answer = await pc.createAnswer()
      await pc.setLocalDescription(answer)
      getSocket()?.emit('answer_call', { to: remoteUser.id, answer })
      setStatus('Connected')
    } catch (err) {
      console.error(err)
      setStatus('Failed to connect')
      rejectCall()
    }
  }

  const rejectCall = () => {
    if (remoteUser) getSocket()?.emit('reject_call', { to: remoteUser.id })
    cleanup()
    onClose()
  }

  const endCall = () => {
    if (remoteUser) getSocket()?.emit('end_call', { to: remoteUser.id })
    cleanup()
    onClose()
  }

  const toggleMute = () => {
    localStreamRef.current?.getAudioTracks().forEach(t => { t.enabled = muted })
    setMuted(!muted)
  }

  const toggleCam = () => {
    localStreamRef.current?.getVideoTracks().forEach(t => { t.enabled = camOff })
    setCamOff(!camOff)
  }

  if (!mode) return null

  return (
    <div className="fixed inset-0 z-[100] bg-dark-500/95 flex flex-col items-center justify-center">
      {/* Remote video */}
      {callType === 'video' && (
        <video ref={remoteVideoRef} autoPlay playsInline
          className="absolute inset-0 w-full h-full object-cover" />
      )}

      {/* Local video pip */}
      {callType === 'video' && (
        <video ref={localVideoRef} autoPlay playsInline muted
          className="absolute bottom-28 right-4 w-28 h-40 object-cover rounded-xl border-2 border-white/20 shadow-xl z-10" />
      )}

      {/* Voice call avatar */}
      {callType === 'voice' && (
        <div className="flex flex-col items-center z-10 mb-8">
          <div className="w-28 h-28 rounded-full bg-gradient-to-br from-cyan-400 to-blue-500 flex items-center justify-center text-4xl font-bold text-white mb-4 shadow-lg shadow-cyan-500/30">
            {remoteUser?.username?.[0]?.toUpperCase() || '?'}
          </div>
          <h2 className="text-2xl font-bold text-white">{remoteUser?.fullName || remoteUser?.username}</h2>
          <p className="text-cyan-400 mt-2 animate-pulse">{status}</p>
        </div>
      )}

      {callType === 'video' && (
        <div className="absolute top-8 left-0 right-0 text-center z-10">
          <h2 className="text-xl font-bold text-white drop-shadow">{remoteUser?.fullName || remoteUser?.username}</h2>
          <p className="text-cyan-300 text-sm drop-shadow">{status}</p>
        </div>
      )}

      {/* Controls */}
      <div className="absolute bottom-10 flex items-center gap-4 z-20">
        {mode === 'incoming' ? (
          <>
            <button onClick={rejectCall}
              className="w-16 h-16 rounded-full bg-red-500 hover:bg-red-600 flex items-center justify-center text-2xl shadow-lg">
              ✕
            </button>
            <button onClick={acceptCall}
              className="w-16 h-16 rounded-full bg-green-500 hover:bg-green-600 flex items-center justify-center text-2xl shadow-lg animate-pulse">
              📞
            </button>
          </>
        ) : (
          <>
            <button onClick={toggleMute}
              className={`w-14 h-14 rounded-full flex items-center justify-center text-xl ${muted ? 'bg-red-500/80' : 'bg-white/20'} text-white`}>
              {muted ? '🔇' : '🎤'}
            </button>
            {callType === 'video' && (
              <button onClick={toggleCam}
                className={`w-14 h-14 rounded-full flex items-center justify-center text-xl ${camOff ? 'bg-red-500/80' : 'bg-white/20'} text-white`}>
                {camOff ? '📷' : '📹'}
              </button>
            )}
            <button onClick={endCall}
              className="w-16 h-16 rounded-full bg-red-500 hover:bg-red-600 flex items-center justify-center text-2xl shadow-lg">
              📞
            </button>
          </>
        )}
      </div>
    </div>
  )
}
