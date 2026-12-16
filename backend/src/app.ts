import { createNodeWebSocket } from '@hono/node-ws'
import { Hono } from 'hono'

// The app lives in its own module: the WebSocket helper needs it, and boards.ts needs the helper.
export const app = new Hono()
export const { injectWebSocket, upgradeWebSocket } = createNodeWebSocket({ app })
