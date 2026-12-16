import type { Context } from 'hono'
import type { WSContext } from 'hono/ws'
import { upgradeWebSocket } from './app.js'
import type { Env } from './middleware.js'
import { type BoardObject, deleteObject, insertObject, type Member, updateObject } from './storage.js'

// What a browser sends to change the objects on a board.
type Command =
  | { type: 'insert'; object: BoardObject }
  | { type: 'update'; id: string; changes: Record<string, unknown> }
  | { type: 'delete'; id: string }

// What a browser sends about itself: where its mouse pointer is (in canvas coordinates),
// and which object it has selected. These are passed on, but never saved.
type Awareness =
  | { type: 'cursor'; x: number; y: number }
  | { type: 'select'; objectId: string | null }

// One room per board: every open connection to it, with who is behind it and what they are doing.
// The rooms only live in memory; after a restart the browsers connect again.
type Peer = { id: string; user: Member; cursor?: { x: number; y: number }; selectedId?: string | null }
type Connection = Peer & { socket: WSContext }
const rooms = new Map<string, Set<Connection>>()

function toPeer({ socket, ...peer }: Connection): Peer {
  return peer
}

// What someone else has selected is locked: only one person at a time works on an object.
function lockedByOther(boardId: string, objectId: string, me: Connection) {
  return [...(rooms.get(boardId) ?? [])].some(other => other !== me && other.selectedId === objectId)
}

// Who is on a board right now. Someone with two tabs open counts once.
export function presentOn(boardId: string) {
  const users = [...(rooms.get(boardId) ?? [])].map(connection => connection.user)
  return [...new Map(users.map(user => [user.id, user])).values()]
}

function send(boardId: string, message: unknown, except?: WSContext) {
  for (const { socket } of rooms.get(boardId) ?? []) {
    if (socket !== except) socket.send(JSON.stringify(message))
  }
}

// Only these fields may be changed, otherwise an update with "board_id" would move the object onto another board.
const EDITABLE = ['x', 'y', 'width', 'height', 'text', 'fontSize', 'bold', 'color']

function parse(data: unknown): Command | Awareness | undefined {
  try {
    const command = JSON.parse(String(data))
    if (command.type === 'cursor' && typeof command.x === 'number' && typeof command.y === 'number') return { type: 'cursor', x: command.x, y: command.y }
    if (command.type === 'select' && (typeof command.objectId === 'string' || command.objectId === null)) return { type: 'select', objectId: command.objectId }
    if (command.type === 'insert' && typeof command.object?.id === 'string') return command
    if (command.type === 'delete' && typeof command.id === 'string') return command
    if (command.type === 'update' && typeof command.id === 'string' && typeof command.changes === 'object') {
      const changes = Object.fromEntries(Object.entries(command.changes).filter(([key]) => EDITABLE.includes(key)))
      return { ...command, changes }
    }
  }
  catch {}
  return undefined
}

// Saving waits until an object has been still for SAVE_DELAY, so dragging does not write once per pixel.
const SAVE_DELAY = 300
const pendingUpdates = new Map<string, { changes: Record<string, unknown>; timer: ReturnType<typeof setTimeout> }>()

function save(boardId: string, command: Command) {
  const failed = (error: unknown) => console.error(`Could not save ${command.type} on board ${boardId}:`, error)
  if (command.type === 'insert') insertObject(boardId, command.object).catch(failed)
  if (command.type === 'delete') {
    clearTimeout(pendingUpdates.get(command.id)?.timer)
    pendingUpdates.delete(command.id)
    deleteObject(boardId, command.id).catch(failed)
  }
  if (command.type === 'update') {
    const pending = pendingUpdates.get(command.id)
    clearTimeout(pending?.timer)
    const changes = { ...pending?.changes, ...command.changes }
    const timer = setTimeout(() => {
      pendingUpdates.delete(command.id)
      updateObject(boardId, command.id, changes).catch(failed)
    }, SAVE_DELAY)
    pendingUpdates.set(command.id, { changes, timer })
  }
}

// GET /boards/:id/live. Login and membership were already checked by the middleware, during the handshake.
export const live = upgradeWebSocket((c: Context<Env>) => {
  const boardId = c.req.param('id')!
  const connection = { id: crypto.randomUUID(), user: c.get('user') } as Connection
  return {
    // The newcomer learns who is already there; everyone else learns who came.
    onOpen(_event, socket) {
      connection.socket = socket
      const room = rooms.get(boardId) ?? new Set()
      socket.send(JSON.stringify({ type: 'welcome', peers: [...room].map(toPeer) }))
      send(boardId, { type: 'join', peer: toPeer(connection) })
      rooms.set(boardId, room.add(connection))
    },
    // Everything goes to the others right away; the sender has already applied it.
    // Awareness says who it is from, so the others know whose pointer or selection it is.
    onMessage(event, socket) {
      const message = parse(event.data)
      if (!message) return
      if (message.type === 'cursor') {
        connection.cursor = { x: message.x, y: message.y }
        send(boardId, { ...message, from: connection.id }, socket)
        return
      }
      if (message.type === 'select') {
        if (message.objectId && lockedByOther(boardId, message.objectId, connection)) return
        connection.selectedId = message.objectId
        send(boardId, { ...message, from: connection.id }, socket)
        return
      }
      if (message.type !== 'insert' && lockedByOther(boardId, message.id, connection)) return
      send(boardId, message, socket)
      save(boardId, message)
    },
    onClose() {
      rooms.get(boardId)?.delete(connection)
      if (!rooms.get(boardId)?.size) rooms.delete(boardId)
      send(boardId, { type: 'leave', id: connection.id })
    },
  }
})
