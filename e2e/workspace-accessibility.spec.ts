import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  page.on('crash', () => console.error('Playwright detected a Chromium renderer crash.'))
  page.on('pageerror', exception => console.error(`Browser page error: ${exception.message}`))
  await page.goto('/')
  await expect(page.locator('.pdf-page-wrap').first()).toBeVisible({ timeout: 30_000 })
})

test('note selection is a keyboard-operable control with an announced state', async ({ page }) => {
  const selection = page.getByRole('button', { name: 'Show Highlight note on page 1' })
  await expect(selection).toHaveAttribute('aria-pressed', 'false')

  await selection.focus()
  await page.keyboard.press('Space')

  await expect(selection).toHaveAttribute('aria-pressed', 'true')
  await expect(selection.locator('xpath=ancestor::article')).toHaveClass(/note-selected/)
})

test('annotation tools are grouped without implying arrow-key toolbar navigation', async ({ page }) => {
  await expect(page.getByRole('group', { name: 'Annotation tools' })).toBeVisible()
  await expect(page.getByRole('toolbar', { name: 'Annotation tools' })).toHaveCount(0)
})

test('selecting a note mark in the PDF highlights its notebook card', async ({ page }) => {
  const mark = page.locator('.text-mark[data-annotation-id]').first()
  const annotationId = await mark.getAttribute('data-annotation-id')
  expect(annotationId).toBeTruthy()

  await mark.click()
  await expect(page.locator(`#note-${annotationId}`)).toHaveClass(/note-selected/)
})

test('a new general note can be composed and appears in the notebook', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'SpeechRecognition', { configurable: true, value: undefined })
    Object.defineProperty(window, 'webkitSpeechRecognition', { configurable: true, value: undefined })
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Window', exact: true }).click()
  await page.getByRole('button', { name: 'General', exact: true }).click()
  await page.getByRole('button', { name: 'Add general comment' }).click()

  await page.getByLabel('YOUR NOTE / TRANSCRIPT').fill('A browser-level note creation check.')
  await page.getByRole('button', { name: 'Save note' }).click()
  await page.getByRole('tab', { name: /Notes/ }).click()

  const note = page.getByRole('button', { name: 'Show Comment note on paper' })
  await expect(note).toBeVisible()
  await expect(note).toHaveAttribute('aria-pressed', 'true')
  await expect(note).toContainText('A browser-level note creation check.')
})

test('file actions remain in the normal keyboard tab order and dialogs close with Escape', async ({ page }) => {
  const fileTrigger = page.getByRole('button', { name: 'File', exact: true })
  await fileTrigger.focus()
  await page.keyboard.press('Enter')

  const actions = page.getByRole('group', { name: 'File actions' })
  await expect(actions).toBeVisible()
  const openAction = actions.getByRole('button', { name: 'Open…' })
  await expect(openAction).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(actions.getByRole('button', { name: 'Open project…' })).toBeFocused()
  await expect(fileTrigger).toHaveAttribute('aria-expanded', 'true')

  await actions.getByRole('button', { name: 'Export commented PDF…' }).click()
  await expect(page.locator('.export-dialog h2', { hasText: 'Customize report' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('.export-dialog h2', { hasText: 'Customize report' })).toBeHidden()
})

test('review panel can be opened and dismissed at a narrow viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.reload()
  await expect(page.locator('.pdf-page-wrap').first()).toBeVisible({ timeout: 30_000 })

  const notebook = page.locator('aside.notebook')
  await expect(notebook).not.toHaveClass(/mobile-open/)
  await page.getByRole('button', { name: 'Window' }).click()
  await page.getByRole('button', { name: 'Show notebook' }).click()
  await expect(notebook).toHaveClass(/mobile-open/)
  await expect(page.getByRole('heading', { name: 'Review Panel' })).toBeVisible()

  await page.getByRole('button', { name: 'Close review panel' }).click()
  await expect(notebook).not.toHaveClass(/mobile-open/)
})

test('notebook resize separator exposes the same range that pointer and keyboard resizing use', async ({ page }) => {
  const separator = page.getByRole('separator', { name: 'Resize review notebook' })
  const minimum = Number(await separator.getAttribute('aria-valuemin'))
  const current = Number(await separator.getAttribute('aria-valuenow'))
  const maximum = Number(await separator.getAttribute('aria-valuemax'))

  expect(minimum).toBe(240)
  expect(current).toBeGreaterThanOrEqual(minimum)
  expect(current).toBeLessThanOrEqual(maximum)
  await expect(separator).toHaveAttribute('aria-valuetext', `${current} pixels`)

  await separator.focus()
  await page.keyboard.press('ArrowLeft')
  const updated = Number(await separator.getAttribute('aria-valuenow'))
  expect(updated).toBeGreaterThan(current)
  await expect(separator).toHaveAttribute('aria-valuetext', `${updated} pixels`)
})

test('PDF page rendering failures are announced and can be retried', async ({ page }) => {
  await page.addInitScript(() => {
    const nativeGetContext = HTMLCanvasElement.prototype.getContext
    let failOnePdfCanvas = true
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (failOnePdfCanvas && type === '2d' && this.parentElement?.classList.contains('pdf-page')) {
        failOnePdfCanvas = false
        return null
      }
      return Reflect.apply(nativeGetContext, this, [type, ...args])
    } as typeof HTMLCanvasElement.prototype.getContext
  })
  await page.goto('/')

  const pageError = page.getByRole('alert').filter({ hasText: 'This page could not be rendered.' }).first()
  await expect(pageError).toBeVisible({ timeout: 30_000 })
  await pageError.getByRole('button', { name: 'Retry page' }).click()
  await expect(pageError).toBeHidden()
})

test('storage failures are explained while the sample paper stays usable', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(Storage.prototype, 'getItem', {
      configurable: true,
      value: () => { throw new Error('storage blocked') }
    })
    Object.defineProperty(Storage.prototype, 'setItem', {
      configurable: true,
      value: () => { throw new Error('storage blocked') }
    })
  })
  await page.goto('/')

  await expect(page.locator('.pdf-page-wrap').first()).toBeVisible({ timeout: 30_000 })
  await expect(page.getByRole('status').filter({ hasText: 'Browser storage is unavailable' }).first()).toBeVisible()
})
