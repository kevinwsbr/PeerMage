<script setup lang="ts">
import ReviewWorkspace from '../features/review/components/ReviewWorkspace.client.vue'
</script>

<template>
  <ClientOnly>
    <ReviewWorkspace />
    <template #fallback>
      <main class="app-loading" role="status">Preparing PeerMage…</main>
    </template>
  </ClientOnly>
</template>
