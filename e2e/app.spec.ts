import { expect, test, type Page } from '@playwright/test'

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name })
const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true })

/** Das Häkchen erscheint, sobald es gespeichert ist. */
const tick = async (page: Page, name: RegExp) => {
  const box = page.getByRole('checkbox', { name })
  await box.click()
  await expect(box).toBeChecked()
}

test('Einrichtung, Plan, Liste und Abhaken, auch ohne Netz', async ({ page, context }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  await button(page, 'Eigene Woche planen').click()
  await page.getByLabel('Budget in Euro').fill('40')
  await button(page, 'Weiter').click()
  await page.getByLabel('Das mag ich nicht').fill('Paprika')
  await button(page, 'Weiter').click()
  await page.getByLabel('Kette').selectOption({ label: 'Penny' })
  await page.getByLabel(/^Filiale/).fill('Bahnhofstraße')
  await button(page, 'Woche anlegen').click()

  await expect(page.getByRole('heading', { name: 'Meine Woche' })).toBeVisible()
  await button(page, 'Mahlzeit wählen').first().click()
  await expect(button(page, /^Reispfanne.*Abneigung: Paprika/)).toBeVisible()
  await button(page, /^Rotes Linsen-Dal/).click()
  await button(page, 'Fertig').click()

  await link(page, 'Liste').click()
  await expect(page.getByLabel('Markt', { exact: true })).toHaveValue(/.+/)
  await expect(button(page, /von 40 €/)).toBeVisible()
  await tick(page, /^Rote Linsen/)
  await page.evaluate(async () => navigator.serviceWorker.ready)

  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('checkbox', { name: /^Rote Linsen/ })).toBeChecked()
  await tick(page, /^Reis/)
  await page.reload()
  await expect(page.getByRole('checkbox', { name: /^Reis/ })).toBeChecked()
  // Auch selten gebrauchte Seiten sind offline da.
  await page.goto('/#/import')
  await expect(page.getByLabel('Datei aus dem Wochenplaner')).toBeVisible()
  expect(errors).toEqual([])
})

test('Sicherung speichern, alles löschen und wiederherstellen', async ({ page }) => {
  await page.goto('/')
  await button(page, 'Beispielwoche laden').click()
  await link(page, 'Liste').click()
  await tick(page, /^Reis/)
  await page.goto('/#/settings')
  const [download] = await Promise.all([page.waitForEvent('download'), button(page, 'Sicherung speichern').click()])
  const file = await download.path()

  await button(page, 'Alle Daten löschen').click()
  await button(page, 'Endgültig löschen').click()
  await expect(page.getByRole('heading', { name: 'Noch keine Woche geplant' })).toBeVisible()

  await link(page, 'Datei importieren').click()
  await page.getByLabel('Datei aus dem Wochenplaner').setInputFiles({
    name: 'kaputt.json', mimeType: 'application/json', buffer: Buffer.from('{"app":"wochenplaner"}'),
  })
  await expect(page.getByRole('alert')).toContainText('beschädigt')
  await page.getByLabel('Datei aus dem Wochenplaner').setInputFiles(file)
  await expect(page.getByText(/1 Haushalt, 1 Woche/)).toBeVisible()
  await button(page, 'Importieren').click()
  await link(page, 'Zum Plan').click()
  await expect(page.getByRole('heading', { name: 'Beispielwoche' })).toBeVisible()
  await link(page, 'Liste').click()
  await expect(page.getByRole('checkbox', { name: /^Reis/ })).toBeChecked()
})
