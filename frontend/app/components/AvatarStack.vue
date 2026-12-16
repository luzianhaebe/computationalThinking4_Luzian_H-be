<script setup lang="ts">
import type { Member } from '~/types/board'

// Overlapping profile pictures. Everyone in highlightIds gets a green ring.
// pick: someone clicked a picture.
defineProps<{ users: readonly Member[]; highlightIds?: string[] }>()
const emit = defineEmits<{ pick: [user: Member] }>()
</script>

<template>
  <span class="flex shrink-0 -space-x-2">
    <span
      v-for="user in users"
      :key="user.id"
      :title="user.name"
      class="rounded-full ring-2"
      :class="highlightIds?.includes(user.id) ? 'z-10 ring-green-500' : 'ring-white'"
      @click="emit('pick', user)"
    >
      <img v-if="user.avatarUrl" referrerpolicy="no-referrer" :src="user.avatarUrl" :alt="user.name" class="size-7 rounded-full">
      <span v-else class="flex size-7 items-center justify-center rounded-full bg-muted text-xs">{{ user.name[0] }}</span>
    </span>
  </span>
</template>
