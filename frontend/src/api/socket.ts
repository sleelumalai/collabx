import { io, Socket } from 'socket.io-client'

let socket: Socket | null = null

export const connectSocket = (token: string) => {
  if (socket?.connected) return socket

  socket = io('https://collabx-api-vnkb.onrender.com', {
    auth: { token },
    transports: ['websocket', 'polling']
  })

  socket.on('connect', () => console.log('Socket connected'))
  socket.on('disconnect', () => console.log('Socket disconnected'))

  return socket
}

export const getSocket = () => socket

export const disconnectSocket = () => {
  if (socket) {
    socket.disconnect()
    socket = null
  }
}