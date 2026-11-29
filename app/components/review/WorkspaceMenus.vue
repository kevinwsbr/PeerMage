<script setup lang="ts">
import { ref, watch } from 'vue'
import { Check, ChevronDown, FileText } from 'lucide-vue-next'
import type { ProjectRecord } from '../../features/review/types/domain.ts'
import type { WorkspaceMenuAction, WorkspaceMenuName } from '../../features/review/types/workspace.ts'

const props = defineProps<{
  openMenu: WorkspaceMenuName | null
  hasPdf: boolean
  projects: readonly ProjectRecord[]
  activeProjectId: string
  viewMode: 'split' | 'document' | 'panel'
  fitMode: string
  notebookSide: 'left' | 'right'
  notebookTab: string
  notebookVisible: boolean
}>()

const emit = defineEmits<{
  'update:openMenu': [menu: WorkspaceMenuName | null]
  action: [action: WorkspaceMenuAction]
}>()

const recentOpen = ref(false)
watch(() => props.openMenu, (menu, previous) => {
  if (!menu || menu !== previous) recentOpen.value = false
})

function updateMenu(menu: WorkspaceMenuName, open: boolean) {
  if (open) emitMenuUpdate(props.openMenu === menu ? null : menu)
  else if (props.openMenu === menu) emitMenuUpdate(null)
}

function run(action: WorkspaceMenuAction) {
  recentOpen.value = false
  emitMenuUpdate(null)
  emit('action', action)
}

function emitMenuUpdate(menu: WorkspaceMenuName | null) {
  emit('update:openMenu', menu)
}

function toggleRecent() {
  recentOpen.value = !recentOpen.value
}
</script>

<template>
  <nav class="app-menu-bar" aria-label="Application menus">
    <UPopover :open="openMenu === 'file'" :ui="{ content: 'p-1' }" @update:open="updateMenu('file', $event)">
      <UButton class="file-menu-trigger" :aria-expanded="openMenu === 'file'" color="neutral" variant="ghost" size="sm">File <ChevronDown :size="14" /></UButton>
      <template #content>
        <div class="file-menu-panel" role="group" aria-label="File actions">
          <UButton color="neutral" variant="ghost" size="sm" @click="run({ type: 'open-pdf' })">Open… <span>⌘O</span></UButton>
          <UButton color="neutral" variant="ghost" size="sm" @click="run({ type: 'open-project-file' })">Open project…</UButton>
          <UButton :disabled="!hasPdf" color="neutral" variant="ghost" size="sm" @click="run({ type: 'close-project' })">Close</UButton>
          <UButton color="neutral" variant="ghost" size="sm" @click="run({ type: 'new-project' })">New project…</UButton>
          <UButton :disabled="!hasPdf" color="neutral" variant="ghost" size="sm" @click="run({ type: 'import-comments' })">Import comments…</UButton>
          <UButton :disabled="!hasPdf" color="neutral" variant="ghost" size="sm" @click="run({ type: 'duplicate-project' })">Duplicate current project</UButton>
          <UButton :disabled="!hasPdf" color="neutral" variant="ghost" size="sm" @click="run({ type: 'rename-project' })">Rename current project…</UButton>
          <UButton :aria-expanded="recentOpen" color="neutral" variant="ghost" size="sm" @click="toggleRecent">Recent projects <span>{{ recentOpen ? '▴' : '▾' }}</span></UButton>
          <div v-if="recentOpen" class="recent-list">
            <div v-if="!projects.length" class="recent-empty">No saved projects</div>
            <UButton v-for="entry in projects" :key="entry.id" :title="`${entry.name} · ${entry.pdfName}`" :aria-current="entry.id === activeProjectId ? 'page' : undefined" color="neutral" variant="ghost" size="sm" @click="run({ type: 'open-project', project: entry })">
              <FileText :size="14" /><span class="project-list-name">{{ entry.name }}</span><Check v-if="entry.id === activeProjectId" :size="13" />
            </UButton>
          </div>
          <div class="file-menu-divider"></div>
          <UButton :disabled="!hasPdf" color="neutral" variant="ghost" size="sm" @click="run({ type: 'save' })">Save <span>⌘S</span></UButton>
          <UButton :disabled="!hasPdf" color="neutral" variant="ghost" size="sm" @click="run({ type: 'save-as' })">Save As… <span>⇧⌘S</span></UButton>
          <UButton :disabled="!hasPdf" color="neutral" variant="ghost" size="sm" @click="run({ type: 'save-copy' })">Save copy…</UButton>
          <div class="file-menu-divider"></div>
          <UButton :disabled="!hasPdf" color="neutral" variant="ghost" size="sm" @click="run({ type: 'export-pdf' })">Export commented PDF…</UButton>
          <UButton :disabled="!hasPdf" color="neutral" variant="ghost" size="sm" @click="run({ type: 'export-summary' })">Export text summary…</UButton>
        </div>
      </template>
    </UPopover>

    <UPopover :open="openMenu === 'view'" :ui="{ content: 'p-1' }" @update:open="updateMenu('view', $event)">
      <UButton class="file-menu-trigger" :aria-expanded="openMenu === 'view'" color="neutral" variant="ghost" size="sm">View <ChevronDown :size="14" /></UButton>
      <template #content>
        <div class="file-menu-panel" role="group" aria-label="View options">
          <UButton :aria-pressed="viewMode === 'split'" color="neutral" variant="ghost" size="sm" @click="run({ type: 'view-mode', mode: 'split' })">Side by side <Check v-if="viewMode === 'split'" :size="14" /></UButton>
          <UButton :aria-pressed="viewMode === 'document'" color="neutral" variant="ghost" size="sm" @click="run({ type: 'view-mode', mode: 'document' })">Document only <Check v-if="viewMode === 'document'" :size="14" /></UButton>
          <UButton :aria-pressed="viewMode === 'panel'" color="neutral" variant="ghost" size="sm" @click="run({ type: 'view-mode', mode: 'panel' })">Side panel only <Check v-if="viewMode === 'panel'" :size="14" /></UButton>
          <UButton :disabled="!hasPdf" color="neutral" variant="ghost" size="sm" @click="run({ type: 'fit-width' })">Fit PDF to width <Check v-if="fitMode === 'width'" :size="14" /></UButton>
          <div class="file-menu-divider"></div>
          <UButton :aria-pressed="notebookSide === 'left'" color="neutral" variant="ghost" size="sm" @click="run({ type: 'notebook-side', side: 'left' })">Panel on left <Check v-if="notebookSide === 'left'" :size="14" /></UButton>
          <UButton :aria-pressed="notebookSide === 'right'" color="neutral" variant="ghost" size="sm" @click="run({ type: 'notebook-side', side: 'right' })">Panel on right <Check v-if="notebookSide === 'right'" :size="14" /></UButton>
          <div class="file-menu-divider"></div>
          <UButton :disabled="!hasPdf" color="neutral" variant="ghost" size="sm" @click="run({ type: 'zoom', amount: .1 })">Zoom in <span>+</span></UButton>
          <UButton :disabled="!hasPdf" color="neutral" variant="ghost" size="sm" @click="run({ type: 'zoom', amount: -.1 })">Zoom out <span>−</span></UButton>
        </div>
      </template>
    </UPopover>

    <UPopover :open="openMenu === 'window'" :ui="{ content: 'p-1' }" @update:open="updateMenu('window', $event)">
      <UButton class="file-menu-trigger" :aria-expanded="openMenu === 'window'" color="neutral" variant="ghost" size="sm">Window <ChevronDown :size="14" /></UButton>
      <template #content>
        <div class="file-menu-panel" role="group" aria-label="Window actions">
          <UButton color="neutral" variant="ghost" size="sm" @click="run({ type: 'toggle-notebook' })">{{ notebookVisible ? 'Hide notebook' : 'Show notebook' }} <Check v-if="notebookVisible" :size="14" /></UButton>
          <div class="file-menu-divider"></div>
          <UButton color="neutral" variant="ghost" size="sm" @click="run({ type: 'notebook-tab', tab: 'notes' })">Notes <Check v-if="notebookVisible && notebookTab === 'notes'" :size="14" /></UButton>
          <UButton color="neutral" variant="ghost" size="sm" @click="run({ type: 'notebook-tab', tab: 'summary' })">Summary <Check v-if="notebookVisible && notebookTab === 'summary'" :size="14" /></UButton>
          <UButton color="neutral" variant="ghost" size="sm" @click="run({ type: 'notebook-tab', tab: 'paper' })">General <Check v-if="notebookVisible && notebookTab === 'paper'" :size="14" /></UButton>
          <UButton color="neutral" variant="ghost" size="sm" @click="run({ type: 'notebook-tab', tab: 'related' })">Related papers <Check v-if="notebookVisible && notebookTab === 'related'" :size="14" /></UButton>
        </div>
      </template>
    </UPopover>
  </nav>
</template>
