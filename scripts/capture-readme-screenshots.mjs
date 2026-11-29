import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs'

const root = new URL('../', import.meta.url)
const project = JSON.parse(await readFile(new URL('../screenshots/feature-tour-project.json', import.meta.url), 'utf8'))
const pdfBytes = Buffer.from(project.pdf.data, 'base64')
const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(pdfBytes) }).promise
const fingerprint = pdf.fingerprints?.[0]
await pdf.destroy()
if (!fingerprint) throw new Error('Could not fingerprint the sample PDF.')

const storage = {
  [`margin:${fingerprint}`]: JSON.stringify(project.annotations),
  [`margin:related:${fingerprint}`]: JSON.stringify(project.relatedPapers),
  [`margin:paper-summary:${fingerprint}`]: project.paperSummary,
  [`margin:recommendation:${fingerprint}`]: project.overallRecommendation,
  'paper-review:projects': JSON.stringify([{ id: fingerprint, name: project.projectName, pdfName: project.pdf.name, updatedAt: Date.now() }])
}
const script = `for (const [key, value] of Object.entries(${JSON.stringify(storage)})) localStorage.setItem(key, value);`
const chrome = process.env.PEERMAGE_CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const profile = await mkdtemp(join(tmpdir(), 'peermage-readme-'))
const child = spawn(chrome, [
  '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
  '--window-size=1600,1800', '--no-first-run', '--disable-extensions', '--disable-background-networking',
  `--user-data-dir=${profile}`, '--remote-debugging-port=0', 'about:blank'
], { stdio: 'ignore' })

async function cdp(ws) {
  let nextId = 0
  const pending = new Map()
  ws.addEventListener('message', event => {
    const message = JSON.parse(event.data)
    if (!message.id) return
    const resolve = pending.get(message.id)
    if (resolve) { pending.delete(message.id); resolve(message) }
  })
  await new Promise((resolve, reject) => { ws.addEventListener('open', resolve, { once: true }); ws.addEventListener('error', reject, { once: true }) })
  return {
    send(method, params = {}) {
      const id = ++nextId
      ws.send(JSON.stringify({ id, method, params }))
      return new Promise(resolve => pending.set(id, resolve))
    },
    close() { ws.close() }
  }
}

try {
  let port
  for (let attempt = 0; attempt < 100; attempt++) {
    try {
      port = Number((await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0])
      break
    } catch { await delay(100) }
  }
  if (!port) throw new Error('Chrome did not start its screenshot session.')
  let targets
  for (let attempt = 0; attempt < 60; attempt++) {
    try { targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); break }
    catch { await delay(100) }
  }
  const target = targets?.find(entry => entry.type === 'page')
  if (!target) throw new Error('Could not connect to the screenshot tab.')
  const client = await cdp(new WebSocket(target.webSocketDebuggerUrl))
  await client.send('Page.enable')
  await client.send('Runtime.enable')
  await client.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1800, deviceScaleFactor: 1, mobile: false })
  await client.send('Page.addScriptToEvaluateOnNewDocument', { source: script })
  await client.send('Page.navigate', { url: 'http://localhost:3000/' })

  async function evaluate(expression) {
    const result = await client.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (result.result?.exceptionDetails) throw new Error(`${result.result.exceptionDetails.text}: ${result.result.exceptionDetails.exception?.description || ''}`)
    return result.result?.result?.value
  }
  let state
  for (let attempt = 0; attempt < 120; attempt++) {
    state = await evaluate(`({ title: document.querySelector('.topbar-title')?.textContent, cards: document.querySelectorAll('.note-card').length, canvas: document.querySelectorAll('.pdf-page canvas').length })`)
    if (state?.title === project.projectName && state.cards === project.annotations.length && state.canvas) break
    await delay(250)
  }
  if (state?.title !== project.projectName || state.cards !== project.annotations.length || !state.canvas) throw new Error(`Demo project did not finish rendering: ${JSON.stringify(state)}`)

  async function capture(path) {
    const screenshot = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false, fromSurface: true })
    await writeFile(new URL(path, root), Buffer.from(screenshot.result.data, 'base64'))
  }
  await capture('screenshots/workspace.png')
  await evaluate(`document.querySelector('button[role="tab"][id$="summary"]')?.click()`)
  for (let attempt = 0; attempt < 30; attempt++) {
    if (await evaluate(`Boolean(document.querySelector('.summary-content'))`)) break
    await delay(100)
  }
  if (!await evaluate(`Boolean(document.querySelector('.summary-content'))`)) {
    const bounds = await evaluate(`(() => { const rect = document.querySelector('button[role="tab"][id$="summary"]')?.getBoundingClientRect(); return rect && { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }; })()`)
    if (bounds) {
      await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: bounds.x, y: bounds.y })
      await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: bounds.x, y: bounds.y, button: 'left', clickCount: 1 })
      await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: bounds.x, y: bounds.y, button: 'left', clickCount: 1 })
    }
    await delay(250)
  }
  if (!await evaluate(`Boolean(document.querySelector('.summary-content'))`)) throw new Error('Could not open the review summary tab.')
  await capture('screenshots/summary.png')
  client.close()
  console.log(`Captured workspace and summary at 1600 × 1800 for ${project.projectName}.`)
} finally {
  const exited = new Promise(resolve => child.once('exit', resolve))
  child.kill('SIGTERM')
  await Promise.race([exited, delay(2000)])
  await rm(profile, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 })
}
