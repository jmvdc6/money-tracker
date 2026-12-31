import { test, expect } from '@playwright/test'
import { confirmedUser, login, type credentials } from './local'
let account: ReturnType<typeof credentials>
test.beforeAll(async () => {
  account = (await confirmedUser()).account
})
test.beforeEach(async ({ page }) => {
  await login(page, account)
})

test('deep links, system mode and explicit preference survive navigation', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/settings/appearance')
  const root = page.locator('html')
  await expect(root).toHaveAttribute('data-theme', 'dark')
  await page.emulateMedia({ colorScheme: 'light' })
  await expect(root).toHaveAttribute('data-theme', 'light')
  await page.getByRole('radio', { name: 'System' }).focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('radio', { name: 'Light' })).toBeChecked()
  await page.getByRole('radio', { name: 'Dark' }).click()
  await page.reload()
  await expect(root).toHaveAttribute('data-theme', 'dark')
  await page.getByRole('link', { name: 'Home', exact: true }).click()
  await expect(page.getByRole('link', { name: /Appearance, Dark/ })).toBeVisible()
  await expect(page.getByRole('main')).toBeFocused()
  await page.goBack()
  await expect(page.getByRole('radio', { name: 'Dark' })).toBeChecked()
})

test('sidebar collapses and expands with accessible navigation', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveURL(/\/home$/)
  const nav = page.getByRole('navigation')
  const width = () => nav.evaluate((el) => el.clientWidth)
  const expanded = await width()
  await page.getByRole('button', { name: 'Collapse sidebar' }).click()
  expect(await width()).toBeLessThan(expanded)
  await nav.getByRole('link', { name: 'Settings' }).click()
  await expect(page).toHaveURL(/\/settings\/appearance$/)
  await page.getByRole('button', { name: 'Expand sidebar' }).click()
  expect(await width()).toBe(expanded)
})

test('dialog restores focus and closes with Escape', async ({ page }) => {
  await page.goto('/home')
  const open = page.getByRole('button', { name: 'About this app' })
  await open.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(open).toBeFocused()
})

for (const [width, height] of [
  [320, 640],
  [390, 844],
  [844, 390],
  [820, 1180],
  [1440, 900],
] as const) {
  test('responsive navigation at ' + width + '×' + height, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/home')
    for (const label of ['Settings', 'Home']) {
      const nav = page.getByRole('navigation')
      await nav.getByRole('link', { name: label, exact: true }).click()
      await expect(page.getByRole('heading', { name: label, exact: true })).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      )
      const bounds = await nav.boundingBox()
      expect(bounds).not.toBeNull()
      expect((bounds?.width ?? 0) > width / 2).toBe(width < 768)
      expect((bounds?.y ?? 0) > height / 2).toBe(width < 768)
    }
  })
}

test('text enlarged to 200% reflows without clipping or sideways scrolling', async ({ page }) => {
  test.setTimeout(60000)
  for (const width of [320, 390, 820, 1440]) {
    await page.setViewportSize({ width, height: 844 })
    for (const route of ['/home', '/settings/appearance']) {
      await page.goto(route)
      await expect(page.locator('h1')).toBeVisible({ timeout: 15000 })
      await page.addStyleTag({ content: 'html {font-size:200%}' })
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      )
      expect(
        await page
          .locator('h1,h2,button,[role=radio]')
          .evaluateAll((elements) =>
            elements
              .filter((el) => el.scrollWidth > el.clientWidth + 2)
              .map((el) => el.textContent),
          ),
      ).toEqual([])
    }
  }
})
