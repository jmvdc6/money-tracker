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

test('the dock moves its active bubble and responds to reduced motion', async ({ page }) => {
  const nav = page.getByRole('navigation', { name: 'Main' })
  const home = nav.getByRole('link', { name: 'Home' })
  await expect(home).toHaveAttribute('aria-current', 'page')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await expect
    .poll(() =>
      nav.evaluate((element) =>
        Number.parseFloat(getComputedStyle(element, '::before').transitionDuration),
      ),
    )
    .toBeGreaterThan(0)
  await nav.evaluate((element) => {
    element.addEventListener('transitionend', (event) => {
      if (
        event instanceof TransitionEvent &&
        event.pseudoElement === '::before' &&
        event.propertyName === 'transform'
      ) {
        element.setAttribute('data-bubble-slid', 'true')
      }
    })
  })
  const settings = nav.getByRole('link', { name: 'Settings' })
  await settings.focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/settings\/appearance$/)
  await expect(settings).toHaveAttribute('aria-current', 'page')
  await expect(home).not.toHaveAttribute('aria-current')
  await expect(page.getByRole('main')).toBeFocused()
  await expect(nav).toHaveAttribute('data-bubble-slid', 'true')

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goBack()
  await expect(home).toHaveAttribute('aria-current', 'page')
  const bubble = await nav.evaluate((element) => {
    const style = getComputedStyle(element, '::before')
    return { x: new DOMMatrixReadOnly(style.transform).m41, duration: style.transitionDuration }
  })
  expect(bubble.x).toBe(0)
  expect(bubble.duration.split(',').every((duration) => Number.parseFloat(duration) === 0)).toBe(
    true,
  )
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
      const main = await page.getByRole('main').boundingBox()
      expect(bounds).not.toBeNull()
      expect(main).not.toBeNull()
      expect(bounds?.y ?? 0).toBeGreaterThan(height / 2)
      expect(bounds?.y ?? 0).toBeGreaterThanOrEqual((main?.y ?? 0) + (main?.height ?? 0))
      const navCenter = (bounds?.x ?? 0) + (bounds?.width ?? 0) / 2
      if (width <= 672) expect(Math.abs(navCenter - width / 2)).toBeLessThan(2)
      else expect(navCenter).toBeGreaterThan(width / 2)
    }
  })
}

test('compact page actions stay centered on the title row', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  for (const [path, title, action] of [
    ['/accounts', 'Accounts', 'Add account'],
    ['/transactions', 'Activity', 'Add transaction'],
    ['/settings/categories', 'Categories', 'Add category'],
  ] as const) {
    await page.goto(path)
    const heading = page.getByRole('heading', { name: title, exact: true })
    await expect(heading).toBeVisible()
    const command = page.locator('.page-heading-actions').getByText(action, { exact: true })
    const headingBox = await heading.boundingBox()
    const commandBox = await command.boundingBox()
    expect(headingBox).not.toBeNull()
    expect(commandBox).not.toBeNull()
    expect((headingBox?.x ?? 0) + (headingBox?.width ?? 0)).toBeLessThan(commandBox?.x ?? 0)
    expect(
      Math.abs(
        (headingBox?.y ?? 0) +
          (headingBox?.height ?? 0) / 2 -
          (commandBox?.y ?? 0) -
          (commandBox?.height ?? 0) / 2,
      ),
    ).toBeLessThan(2)
  }
})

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
          .locator('h1:not(.sr-only),h2,button,[role=radio]')
          .evaluateAll((elements) =>
            elements
              .filter((el) => el.scrollWidth > el.clientWidth + 2)
              .map((el) => el.textContent),
          ),
      ).toEqual([])
    }
  }
})
