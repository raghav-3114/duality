import { Server } from 'socket.io'
import { cookieToken, lookupUser } from '../services/auth.js'
import { isAllowedOrigin } from '../middleware/http.js'
import { slotFor } from '../services/rooms.js'

const channel = id => `journey:${id}`

export function makeRealtime(server, store, config) {
  const io = new Server(server, {
    maxHttpBufferSize: 16_384,
    allowRequest: (request, callback) => {
      const protocol = request.socket.encrypted || config.trustProxy && request.headers['x-forwarded-proto'] === 'https'
        ? 'https:' : 'http:'
      callback(null, isAllowedOrigin(request.headers.origin, request.headers.host, protocol, config))
    },
  })
  const socketsInRoom = new Map()

  function presence(id) {
    const slots = { A: false, B: false }
    for (const { slot, local } of socketsInRoom.get(id)?.values() || []) {
      if (local) return { A: true, B: true }
      slots[slot] = true
    }
    return slots
  }

  function notifyPresence(id) {
    io.to(channel(id)).emit('room:presence', { roomId: id, slots: presence(id) })
  }

  function forget(socket, roomId) {
    const members = socketsInRoom.get(roomId)
    if (!members?.delete(socket.id)) return
    if (!members.size) socketsInRoom.delete(roomId)
    notifyPresence(roomId)
  }

  io.use(async (socket, next) => {
    try {
      const token = cookieToken(socket.handshake.headers)
      const user = await store.read(state => lookupUser(state, token))
      if (!user) return next(new Error('Sign in to connect to your travel room.'))
      socket.data.userId = user.id
      socket.data.token = token
      next()
    } catch {
      next(new Error('The live connection could not be opened.'))
    }
  })

  io.on('connection', socket => {
    socket.on('room:subscribe', async (payload, reply) => {
      const acknowledge = typeof reply === 'function' ? reply : () => {}
      const roomId = payload?.roomId
      if (typeof roomId !== 'string' || !/^[a-f0-9]{32}$/.test(roomId)) return acknowledge({ ok: false })
      const target = channel(roomId)
      if (socket.rooms.size >= 33 && !socket.rooms.has(target)) return acknowledge({ ok: false })
      try {
        const membership = await store.read(state => {
          const user = lookupUser(state, socket.data.token)
          const room = state.rooms[roomId]
          const slot = user && room && slotFor(room, user.id)
          return slot && { slot, local: room.mode !== 'collaborative' }
        })
        if (!membership || !socket.connected) return acknowledge({ ok: false })
        await socket.join(target)
        if (!socket.connected) return acknowledge({ ok: false })
        const members = socketsInRoom.get(roomId) || new Map()
        members.set(socket.id, membership)
        socketsInRoom.set(roomId, members)
        acknowledge({ ok: true, slots: presence(roomId) })
        notifyPresence(roomId)
      } catch {
        acknowledge({ ok: false })
      }
    })
    socket.on('room:unsubscribe', payload => {
      const roomId = payload?.roomId
      if (typeof roomId !== 'string') return
      socket.leave(channel(roomId))
      forget(socket, roomId)
    })
    socket.on('disconnecting', () => {
      for (const name of socket.rooms) {
        if (name.startsWith('journey:')) forget(socket, name.slice(8))
      }
    })
  })

  return {
    io,
    presence,
    changed(roomId) {
      io.to(channel(roomId)).emit('room:update', { roomId })
    },
    remove(roomId, userId) {
      for (const socketId of socketsInRoom.get(roomId)?.keys() || []) {
        const socket = io.sockets.sockets.get(socketId)
        if (socket?.data.userId !== userId) continue
        socket.emit('room:update', { roomId })
        socket.leave(channel(roomId))
        forget(socket, roomId)
      }
    },
    revoke(token) {
      if (!token) return
      for (const socket of io.sockets.sockets.values()) {
        if (socket.data.token === token) socket.disconnect(true)
      }
    },
    revokeUser(userId) {
      for (const socket of io.sockets.sockets.values()) {
        if (socket.data.userId === userId) socket.disconnect(true)
      }
    },
  }
}
