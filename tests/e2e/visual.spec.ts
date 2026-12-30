import { test, expect } from '@playwright/test'

for (const [width, height] of [
  [390, 844],
  [820, 1180],
  [1440, 900],
] as const) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test('home ' + width + ' ' + colorScheme, async ({ page }) => {
      await page.clock.setFixedTime(new Date('2026-12-30T02:00:00Z'))
      await page.setViewportSize({ width, height })
      await page.emulateMedia({ colorScheme })
      await page.goto('/home')
      await expect(page.getByRole('heading', { name: 'Home' })).toBeVisible()
      await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme)
      await page.addStyleTag({
        content: 'body { font-family: "Liberation Sans", Arial, sans-serif }',
      })
      await expect(page).toHaveScreenshot('home-' + width + '-' + colorScheme + '.png', {
        animations: 'disabled',
        maxDiffPixelRatio: 0.001,
      })
    })
  }
}
