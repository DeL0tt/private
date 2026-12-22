import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const PAGES = [
  'plan', 'list', 'stock', 'recipes', 'recipes/linsen-dal', 'recipes/linsen-dal/edit', 'ingredients', 'ingredients/skyr',
  'weeks', 'stores', 'settings', 'setup', 'import', 'recipes/fehlt',
]

const expectClean = async (page: Page, where: string) => {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
    .analyze()
  expect.soft(violations.map((v) => `${v.id}: ${v.nodes[0]?.html ?? ''}`), where).toEqual([])
  const tooWide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect.soft(tooWide, `${where} scrollt quer`).toBeLessThanOrEqual(0)
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`Alle Seiten sind zugänglich (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    await page.setViewportSize({ width: 320, height: 640 })
    await page.goto('/')
    await page.getByRole('button', { name: 'Beispielwoche laden' }).click()
    await expect(page.getByRole('heading', { name: 'Beispielwoche' })).toBeVisible()
    for (const path of PAGES) {
      await page.goto(`/#/${path}`)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await expectClean(page, path)
    }
    await page.goto('/#/plan')
    const open = page.getByRole('button', { name: 'Snacks bearbeiten' })
    await open.click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await expectClean(page, 'Dialog')
    await page.keyboard.press('Escape')
    await expect(open).toBeFocused()
  })
}
