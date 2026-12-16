<script setup lang="ts">
import type { Peer } from '~/composables/useLive'
import type { BoardObject } from '~/types/canvas-object'

// What the others are doing, drawn in canvas coordinates inside the InfiniteCanvas:
// a frame around what they have selected, and their mouse pointer with their name.
// Lines and labels are scaled back by 1 / scale, so they keep their size when zooming.
const props = defineProps<{ peers: readonly Peer[]; objects: readonly BoardObject[]; scale: number }>()

const selections = computed(() => props.peers.flatMap((peer) => {
  const object = props.objects.find(object => object.id === peer.selectedId)
  return object ? [{ peer, object }] : []
}))
</script>

<template>
  <div
    v-for="{ peer, object } in selections"
    :key="`selection-${peer.id}`"
    class="pointer-events-none absolute"
    :style="{
      left: `${object.x}px`, top: `${object.y}px`, width: `${object.width}px`, height: `${object.height}px`,
      outline: `${2 / scale}px solid ${peerColor(peer.user.id)}`,
    }"
  >
    <span
      class="absolute bottom-full left-0 origin-bottom-left whitespace-nowrap rounded px-1.5 py-0.5 text-xs text-white"
      :style="{ background: peerColor(peer.user.id), transform: `translateY(-${4 / scale}px) scale(${1 / scale})` }"
    >{{ peer.user.name }}</span>
  </div>
  <template v-for="peer in peers" :key="`cursor-${peer.id}`">
    <div
      v-if="peer.cursor"
      class="pointer-events-none absolute flex origin-top-left items-start"
      :style="{ left: `${peer.cursor.x}px`, top: `${peer.cursor.y}px`, transform: `scale(${1 / scale})` }"
    >
      <svg width="18" height="18" viewBox="0 0 18 18" :fill="peerColor(peer.user.id)" stroke="white" stroke-width="1.5">
        <path d="M2 2 L16 8 L9 10 L7 16 Z" />
      </svg>
      <span class="mt-3 whitespace-nowrap rounded px-1.5 py-0.5 text-xs text-white" :style="{ background: peerColor(peer.user.id) }">{{ peer.user.name }}</span>
    </div>
  </template>
</template>
