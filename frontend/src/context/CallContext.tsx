import { createContext, useContext, useState, useEffect, ReactNode } from 'react'
import { getSocket } from '../api/socket'
import { useAuth } from './AuthContext'
import CallModal from '../components/CallModal'
import GroupCallModal from '../components/GroupCallModal'

interface RemoteUser {
  id: string
  username: string
  fullName?: string
  profilePic?: string
}

interface CallContextType {
  startCall: (user: RemoteUser, type: 'voice' | 'video') => void
  startGroupCall: (conversationId: string, participants: any[], type: 'voice' | 'video') => void
}

const CallContext = createContext<CallContextType>({
  startCall: () => {},
  startGroupCall: () => {}
})

export function CallProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const [mode, setMode] = useState<'incoming' | 'outgoing' | 'active' | null>(null)
  const [callType, setCallType] = useState<'voice' | 'video'>('voice')
  const [remoteUser, setRemoteUser] = useState<RemoteUser | null>(null)
  const [incomingOffer, setIncomingOffer] = useState<RTCSessionDescriptionInit | null>(null)

  // Group call state
  const [groupCall, setGroupCall] = useState<{
    conversationId: string
    callType: 'voice' | 'video'
    participants: any[]
    isHost: boolean
  } | null>(null)
  const [groupInvite, setGroupInvite] = useState<any>(null)

  useEffect(() => {
    if (!user) return
    const setup = () => {
      const socket = getSocket()
      if (!socket) {
        setTimeout(setup, 500)
        return
      }
      const onIncoming = (data: any) => {
        setRemoteUser({
          id: data.from,
          username: data.fromUser?.username || 'User',
          fullName: data.fromUser?.fullName,
          profilePic: data.fromUser?.profilePic
        })
        setCallType(data.callType || 'voice')
        setIncomingOffer(data.offer)
        setMode('incoming')
      }
      const onGroupInvite = (data: any) => {
        setGroupInvite(data)
      }
      socket.on('incoming_call', onIncoming)
      socket.on('group_call_invite', onGroupInvite)
      return () => {
        socket.off('incoming_call', onIncoming)
        socket.off('group_call_invite', onGroupInvite)
      }
    }
    return setup()
  }, [user])

  const startCall = (target: RemoteUser, type: 'voice' | 'video') => {
    setRemoteUser(target)
    setCallType(type)
    setIncomingOffer(null)
    setMode('outgoing')
  }

  const startGroupCall = (conversationId: string, participants: any[], type: 'voice' | 'video') => {
    setGroupCall({ conversationId, callType: type, participants, isHost: true })
  }

  const joinGroupCall = () => {
    if (!groupInvite) return
    // Build participants list from invite
    const parts = (groupInvite.participantIds || []).map((id: string) => ({
      _id: id,
      username: id === groupInvite.from ? groupInvite.fromUser?.username : 'User',
      fullName: id === groupInvite.from ? groupInvite.fromUser?.fullName : undefined
    }))
    // ensure current user in list
    if (user && !parts.find((p: any) => p._id === user.id)) {
      parts.push({ _id: user.id, username: user.username, fullName: user.fullName })
    }
    setGroupCall({
      conversationId: groupInvite.conversationId,
      callType: groupInvite.callType || 'voice',
      participants: parts,
      isHost: false
    })
    setGroupInvite(null)
  }

  const close = () => {
    setMode(null)
    setRemoteUser(null)
    setIncomingOffer(null)
  }

  return (
    <CallContext.Provider value={{ startCall, startGroupCall }}>
      {children}
      <CallModal
        mode={mode}
        callType={callType}
        remoteUser={remoteUser}
        incomingOffer={incomingOffer}
        onClose={close}
      />
      {groupCall && (
        <GroupCallModal
          conversationId={groupCall.conversationId}
          callType={groupCall.callType}
          participants={groupCall.participants}
          isHost={groupCall.isHost}
          onClose={() => setGroupCall(null)}
        />
      )}
      {/* Group call invite banner */}
      {groupInvite && !groupCall && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[90] bg-dark-300 border border-cyan-500/30 rounded-2xl p-4 shadow-2xl flex items-center gap-4 max-w-sm w-full mx-4">
          <div className="w-12 h-12 rounded-full bg-cyan-500/20 flex items-center justify-center text-cyan-400 text-xl animate-pulse">
            {groupInvite.callType === 'video' ? '📹' : '📞'}
          </div>
          <div className="flex-1">
            <p className="text-white font-semibold text-sm">
              {groupInvite.fromUser?.username || 'Someone'} started a group {groupInvite.callType} call
            </p>
            <p className="text-slate-400 text-xs">Incoming group call</p>
          </div>
          <button onClick={() => setGroupInvite(null)} className="px-3 py-1.5 bg-red-500/20 text-red-400 rounded-lg text-sm">
            Decline
          </button>
          <button onClick={joinGroupCall} className="px-3 py-1.5 bg-green-500 text-white rounded-lg text-sm font-medium animate-pulse">
            Join
          </button>
        </div>
      )}
    </CallContext.Provider>
  )
}

export const useCall = () => useContext(CallContext)
