import { expect, test, type Page } from '@playwright/test'
import { anonymous, confirmedUser, login } from './local'

async function openCategories(page: Page) {
  await login(page, (await confirmedUser()).account)
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await page.getByRole('link', { name: 'Categories', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Categories', exact: true })).toBeVisible()
}

test('seeded categories, inline creation, rename and hierarchy archive controls', async ({
  page,
}) => {
  test.setTimeout(60000)
  await openCategories(page)
  await expect(page.getByText('Food & drinks', { exact: true })).toBeVisible()
  const income = page.getByRole('button', { name: 'Income', exact: true })
  await income.click()
  await expect(page.getByText('Salary', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Expenses', exact: true }).click()
  await page.getByRole('button', { name: 'Add subcategory to Food & drinks' }).click()
  const input = page.getByLabel('Subcategory name')
  await expect(input).toBeFocused()
  await input.fill('Groceries')
  await page.getByRole('button', { name: 'Create subcategory' }).click()
  await expect(page.getByText('Groceries', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Add subcategory to Food & drinks' }).click()
  await input.fill('groceries')
  await page.getByRole('button', { name: 'Create subcategory' }).click()
  await expect(page.getByRole('alert')).toContainText('already used')
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await page.getByRole('link', { name: 'Edit Groceries' }).click()
  await page.getByRole('dialog').getByLabel('Name', { exact: true }).fill('Market groceries')
  await page.getByLabel('Display order').fill('12')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText('Market groceries', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Archive Food & drinks', exact: true }).click()
  await expect(
    page.getByRole('dialog').getByRole('button', { name: 'Archive', exact: true }),
  ).toBeDisabled()
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await page.getByRole('button', { name: 'Archive Market groceries', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Archive', exact: true }).click()
  await page.getByRole('button', { name: 'Archived', exact: true }).click()
  await expect(page.getByText('Market groceries', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Restore Market groceries', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Restore', exact: true }).click()
  await expect(page.getByText('No archived labels.')).toBeVisible()
})

test('tag search, two-user API isolation and accessible layout', async ({ page }) => {
  test.setTimeout(60000)
  const owner = await confirmedUser()
  await login(page, owner.account)
  await page.goto('/settings/tags')
  await expect(page.getByText('No tags yet.')).toBeVisible()
  await page.getByRole('button', { name: 'Add tag' }).click()
  await page.getByLabel('Tag name').fill('Family trip')
  await page.getByRole('button', { name: 'Create tag' }).click()
  await expect(page.getByText('Family trip', { exact: true })).toBeVisible()
  await page.getByRole('searchbox').fill('commute')
  await expect(page.getByText('No matching labels.')).toBeVisible()
  await page.getByRole('searchbox').fill('TRIP')
  await expect(page.getByText('Family trip', { exact: true })).toBeVisible()

  const entries = await owner.client.rpc('label_list')
  expect(entries.error).toBeNull()
  const tag = (entries.data as { id: string; name: string }[]).find(
    (label) => label.name === 'Family trip',
  )
  if (!tag) throw Error('Missing test tag')
  const peer = await confirmedUser()
  const peerList = await peer.client.rpc('label_list')
  expect(peerList.error).toBeNull()
  expect(JSON.stringify(peerList.data)).not.toContain(tag.id)
  expect(
    (
      await peer.client.rpc('label_command', {
        operation: crypto.randomUUID(),
        request: { action: 'archive', id: tag.id, version: 1 },
      })
    ).error?.code,
  ).toBe('P0002')
  expect((await anonymous().rpc('label_list')).error).toBeTruthy()
  for (const width of [320, 390, 820, 1440]) {
    await page.setViewportSize({ width, height: 840 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
})
