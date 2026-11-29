<script setup lang="ts">
import { Check, Highlighter, Pencil, ThumbsDown, ThumbsUp, X } from 'lucide-vue-next'

defineProps<{
  projectName: string
  hasPdf: boolean
  renamingProject: boolean
  renameDraft: string
  counts: { strength: number; weakness: number; highlight: number }
}>()

const emit = defineEmits<{
  'update:renameDraft': [value: string]
  saveRename: []
  startRename: []
  cancelRename: []
}>()

function updateRenameDraft(value: unknown) {
  emit('update:renameDraft', String(value))
}
</script>

<template>
  <form v-if="renamingProject" class="project-title-edit" @submit.prevent="emit('saveRename')">
    <UInput
      :model-value="renameDraft"
      :ui="{ base: 'project-rename-input' }"
      aria-label="Project name"
      maxlength="100"
      @update:model-value="updateRenameDraft"
      @keydown.esc="emit('cancelRename')"
    />
    <UButton
      type="submit"
      aria-label="Save project name"
      :disabled="!renameDraft.trim()"
      color="primary"
      variant="ghost"
      size="sm"
    >
      <Check :size="15" />
    </UButton>
    <UButton
      type="button"
      aria-label="Cancel project rename"
      color="neutral"
      variant="ghost"
      size="sm"
      @click="emit('cancelRename')"
    >
      <X :size="15" />
    </UButton>
  </form>

  <div v-else class="project-title-area">
    <div class="topbar-title" :title="projectName || 'PeerMage'">{{ projectName || 'PeerMage' }}</div>
    <UButton
      v-if="hasPdf"
      aria-label="Rename project"
      title="Rename project"
      color="neutral"
      variant="ghost"
      size="xs"
      @click="emit('startRename')"
    >
      <Pencil :size="13" />
    </UButton>
  </div>

  <div class="topbar-actions">
    <div v-if="hasPdf" class="topbar-counts" aria-label="Review counts">
      <UBadge class="count-strength" color="success" variant="subtle" size="sm" :aria-label="`${counts.strength} strengths`">
        <ThumbsUp :size="13" />
        <strong>{{ counts.strength }}</strong>
        <span class="topbar-count-label">Strengths</span>
      </UBadge>
      <UBadge class="count-weakness" color="error" variant="subtle" size="sm" :aria-label="`${counts.weakness} weaknesses`">
        <ThumbsDown :size="13" />
        <strong>{{ counts.weakness }}</strong>
        <span class="topbar-count-label">Weaknesses</span>
      </UBadge>
      <UBadge class="count-highlight" color="warning" variant="subtle" size="sm" :aria-label="`${counts.highlight} highlights`">
        <Highlighter :size="13" />
        <strong>{{ counts.highlight }}</strong>
        <span class="topbar-count-label">Highlights</span>
      </UBadge>
    </div>
  </div>
</template>
