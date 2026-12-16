<script setup lang="ts">
import type { Component } from 'vue'
import type { Member } from '~/types/board'
import type { BoardObject, GestureMode, ObjectTemplate, Rect } from '~/types/canvas-object'
import { House as HouseIcon } from '@lucide/vue'
import { CircleShape, PlainText, StickyNote } from '#components'

// Which component renders which variant of canvas object.
const VARIANTS: Record<BoardObject['type'], Component> = {
  'sticky-note': StickyNote,
  'text': PlainText,
  'circle': CircleShape,
}

const { objects, load, addObject, resizeObject, updateText, updateStyle } = useBoard()
const board = await useBoards().getBoard(useRoute().params.id as string)
if (board) await load(board.id)

// Who else has this board open, and what they are doing. Leaving the page closes the connection.
const live = useLive()
const peers = live.peers
onBeforeUnmount(live.disconnect)

// Local UI state of this user; it is not part of the shared board state.
const scale = ref(1)
const offset = ref({ x: 0, y: 0 })
const selectedId = ref<string | null>(null)
const editingId = ref<string | null>(null)

const gesture = useObjectGesture(scale)
useShortcuts(selectedId, editingId)

// The others see what we have selected, and cannot touch it while we do. The same goes the other way.
watch(selectedId, live.sendSelection)
const lockedIds = computed(() => peers.value.map(peer => peer.selectedId))
const isLocked = (object: BoardObject) => lockedIds.value.includes(object.id)

// Our mouse pointer, in canvas coordinates, so it lands on the same spot on the others' screens.
function onPointerMove(event: PointerEvent) {
  live.sendCursor((event.clientX - offset.value.x) / scale.value, (event.clientY - offset.value.y) / scale.value)
}

// Top right: everyone on the board, us first. Someone with two tabs open is shown once.
const { user } = useAuth()
const presentUsers = computed(() => {
  const users = [user.value!, ...peers.value.map(peer => peer.user)]
  return [...new Map(users.map(member => [member.id, member])).values()]
})

// Following: our view keeps their mouse pointer in the middle. Scrolling ourselves ends it.
const followedUserId = ref<string | null>(null)
function onPickUser(member: Member) {
  followedUserId.value = member.id === user.value!.id || member.id === followedUserId.value ? null : member.id
}
watchEffect(() => {
  const cursor = peers.value.findLast(peer => peer.user.id === followedUserId.value && peer.cursor)?.cursor
  if (!cursor) return
  offset.value = { x: window.innerWidth / 2 - cursor.x * scale.value, y: window.innerHeight / 2 - cursor.y * scale.value }
})

function onBackgroundPointerDown() {
  selectedId.value = null
  followedUserId.value = null
}

const selectedObject = computed(() => objects.value.find(object => object.id === selectedId.value))

// The context bar lives in screen space, centered above the selected object.
const contextBarPosition = computed(() => {
  const object = selectedObject.value
  if (!object) return {}
  const left = offset.value.x + (object.x + object.width / 2) * scale.value
  const top = offset.value.y + object.y * scale.value - 12
  return { left: `${left}px`, top: `${top}px` }
})

function onGrab(object: BoardObject, event: PointerEvent, mode: GestureMode) {
  if (isLocked(object)) return
  selectedId.value = object.id
  if (editingId.value !== object.id) gesture.start(event, object, mode)
}

// New objects appear in the middle of the visible area and open straight into editing if they have text.
function onAdd(template: ObjectTemplate) {
  const centerX = (window.innerWidth / 2 - offset.value.x) / scale.value
  const centerY = (window.innerHeight / 2 - offset.value.y) / scale.value
  const id = addObject(template, centerX, centerY)
  onEdit(objects.value.find(object => object.id === id)!)
}

function onEdit(object: BoardObject) {
  if (isLocked(object)) return
  selectedId.value = object.id
  if ('text' in object) editingId.value = object.id
}
</script>

<template>
  <div v-if="!board" class="flex h-screen flex-col items-center justify-center gap-4">
    <p>Dieses Board gibt es nicht, oder du bist kein Mitglied.</p>
    <Button as-child variant="outline">
      <NuxtLink to="/">Zur Übersicht</NuxtLink>
    </Button>
  </div>
  <div v-else @pointermove="onPointerMove">
    <InfiniteCanvas v-model:scale="scale" v-model:offset="offset" @pointerdown="onBackgroundPointerDown" @wheel="followedUserId = null">
      <component
        :is="VARIANTS[object.type]"
        v-for="object in objects"
        :key="object.id"
        :object="object"
        :selected="object.id === selectedId"
        :editing="object.id === editingId"
        @grab="(event: PointerEvent, mode: GestureMode) => onGrab(object, event, mode)"
        @edit="onEdit(object)"
        @edit-end="editingId = null"
        @text="(text: string) => updateText(object.id, text)"
        @resize="(rect: Rect) => resizeObject(object.id, rect)"
      />
      <LivePeers :peers="peers" :objects="objects" :scale="scale" />
    </InfiniteCanvas>
    <ObjectContextBar
      v-if="selectedObject"
      :object="selectedObject"
      :style="contextBarPosition"
      @change="changes => updateStyle(selectedObject!.id, changes)"
    />
    <ObjectToolbar @add="onAdd" />
    <NuxtLink
      to="/"
      aria-label="Back to all boards"
      class="fixed left-6 top-6 flex size-10 items-center justify-center rounded-xl border bg-white shadow-lg hover:bg-muted"
    >
      <HouseIcon class="size-5" />
    </NuxtLink>
    <AvatarStack
      :users="presentUsers"
      :highlight-ids="followedUserId ? [followedUserId] : []"
      class="fixed right-6 top-6 cursor-pointer rounded-full border bg-white p-1.5 shadow-lg"
      @pick="onPickUser"
    />
  </div>
</template>
