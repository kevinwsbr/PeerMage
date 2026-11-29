export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  srcDir: 'src/',
  modules: ['@nuxt/ui'],
  css: ['~/assets/css/main.css'],
  ui: {
    fonts: false
  },
  app: {
    head: {
      title: 'PeerMage',
      meta: [{ name: 'theme-color', content: '#f5f2eb' }]
    }
  },
  typescript: {
    strict: true,
    typeCheck: true
  }
})
