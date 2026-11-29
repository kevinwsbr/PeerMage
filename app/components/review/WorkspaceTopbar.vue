<script setup lang="ts">
import { Check, Pencil, X } from 'lucide-vue-next'

defineProps<{
  projectName: string
  hasPdf: boolean
  renamingProject: boolean
  renameDraft: string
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
</template>
