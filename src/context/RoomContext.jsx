import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { io } from 'socket.io-client'
import { Outlet, useParams } from 'react-router-dom'
import { api } from '../services/api.js'
import { StatusPanel } from '../components/Common.jsx'

const RoomContext = createContext(null)

function newestRoom(current, candidate) {
  if (current?.id === candidate.id && current.revision > candidate.revision) return current
  return candidate
}

export function RoomProvider() {
  const { roomId } = useParams()
  const [room, setRoom] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [connected, setConnected] = useState(false)
  const [presence, setPresence] = useState(null)
  const request = useRef(0)
  const activeRoom = useRef(roomId)
  activeRoom.current = roomId

  const updateRoom = useCallback((updated) => {
    if (updated?.id === activeRoom.current) {
      setRoom((current) => newestRoom(current, updated))
      setError('')
      setLoading(false)
    }
  }, [])

  const refresh = useCallback(async () => {
    const attempt = ++request.current
    try {
      const updated = await api(`/rooms/${roomId}`)
      if (request.current === attempt && roomId === activeRoom.current) {
        setRoom((current) => newestRoom(current, updated))
        setError('')
      }
      return updated
    } catch (failure) {
      if (request.current === attempt && roomId === activeRoom.current) setError(failure.message)
      return null
    } finally {
      if (request.current === attempt && roomId === activeRoom.current) setLoading(false)
    }
  }, [roomId])

  useEffect(() => {
    setRoom(null)
    setLoading(true)
    setPresence(null)
    refresh()
    const socket = io({ autoConnect: false })
    socket.on('connect', () => {
      socket.timeout(5000).emit('room:subscribe', { roomId }, (failure, response) => {
        setConnected(!failure && response?.ok === true)
        if (!failure && response?.slots) setPresence(response.slots)
      })
      refresh()
    })
    socket.on('disconnect', () => setConnected(false))
    socket.on('room:update', (event) => {
      if (event.roomId === roomId) refresh()
    })
    socket.on('room:presence', (event) => {
      if (event.roomId === roomId) setPresence(event.slots)
    })
    socket.connect()
    return () => {
      request.current += 1
      socket.removeAllListeners()
      socket.disconnect()
      setConnected(false)
    }
  }, [roomId, refresh])

  if (loading || (room && room.id !== roomId)) return <StatusPanel loading title="Opening your journey" />
  if (!room) return <StatusPanel title="This room couldn’t open" message={error} retry={refresh} />

  return (
    <RoomContext.Provider value={{ room, loading, error, refresh, updateRoom, connected, presence }}>
      <Outlet />
    </RoomContext.Provider>
  )
}

export function useRoom() {
  return useContext(RoomContext)
}
