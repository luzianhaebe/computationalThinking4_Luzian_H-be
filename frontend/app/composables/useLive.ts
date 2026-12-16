import type { Member } from '~/types/board'
import type { BoardObject } from '~/types/canvas-object'

// A change to the objects on a board. The same commands go to the backend and come from the others.
export type Command =
  | { type: 'insert'; object: BoardObject }
  | { type: 'update'; id: string; changes: Partial<BoardObject> }
  | { type: 'delete'; id: string }

// Someone else on the board: one per open connection, so two tabs are two peers.
// cursor is in canvas coordinates, so it lands on the same spot whatever the view.
export type Peer = { id: string; user: Member; cursor?: { x: number; y: number }; selectedId?: string | null }

// Only one board is open at a time, so there is at most one connection.
let socket: WebSocket | null = null

// The live connection to one board: sends our commands, hands on the commands of the others,
// and knows who else is there and what they are doing. Nobody else in the frontend touches the WebSocket.
// The browser sends the login cookies with the handshake by itself.
export function useLive() {
  const peers = useState<Peer[]>('peers', () => [])

  function updatePeer(id: string, changes: Partial<Peer>) {
    peers.value = peers.value.map(peer => (peer.id === id ? { ...peer, ...changes } : peer))
  }

  function receive(message: any, onCommand: (command: Command) => void) {
    if (message.type === 'welcome') peers.value = message.peers
    else if (message.type === 'join') peers.value = [...peers.value, message.peer]
    else if (message.type === 'leave') peers.value = peers.value.filter(peer => peer.id !== message.id)
    else if (message.type === 'cursor') updatePeer(message.from, { cursor: { x: message.x, y: message.y } })
    else if (message.type === 'select') updatePeer(message.from, { selectedId: message.objectId })
    else onCommand(message)
  }

  // Resolves once the connection is open (or has failed), so no command gets lost before that.
  function connect(boardId: string, onCommand: (command: Command) => void) {
    disconnect()
    const url = new URL(`/boards/${boardId}/live`, useRuntimeConfig().public.apiBase)
    url.protocol = url.protocol.replace('http', 'ws')
    const current = new WebSocket(url)
    socket = current
    current.addEventListener('message', event => receive(JSON.parse(event.data), onCommand))
    return new Promise(resolve => {
      current.addEventListener('open', resolve, { once: true })
      current.addEventListener('error', resolve, { once: true })
    })
  }

  function send(message: Command | { type: 'cursor'; x: number; y: number } | { type: 'select'; objectId: string | null }) {
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message))
  }

  function sendCursor(x: number, y: number) {
    send({ type: 'cursor', x, y })
  }

  function sendSelection(objectId: string | null) {
    send({ type: 'select', objectId })
  }

  function disconnect() {
    socket?.close()
    socket = null
    peers.value = []
  }

  return { peers: readonly(peers), connect, send, sendCursor, sendSelection, disconnect }
}
