import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'

async function fitsViewport(page) {
  await expect.poll(() => page.evaluate(() => {
    const root = document.documentElement
    return Math.max(root.scrollWidth, document.body.scrollWidth) - root.clientWidth
  }), { message: 'The page should fit horizontally within the viewport.' }).toBeLessThanOrEqual(1)
}

async function approve(scope) {
  const first = scope.getByRole('combobox', { name: 'Aarav’s vote' })
  const second = scope.getByRole('combobox', { name: 'Mira’s vote' })
  await first.selectOption('love')
  await expect(first).toHaveValue('love')
  await second.selectOption('like')
  await expect(second).toHaveValue('like')
}

test('plans, approves, budgets, saves, exports and shares the demo trip', async ({ page, context, browser }) => {
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await context.route('https://tile.openstreetmap.org/**', route => route.abort())

  await test.step('Open DouVoyage and start a two-traveller demo', async () => {
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Different Dreams\.\s*One Destination\./i)
    await fitsViewport(page)
    await page.goto('/demo')
    await expect(page.getByRole('heading', { name: 'Two travellers. One demo.' })).toBeVisible()
    await fitsViewport(page)
    await page.getByRole('button', { name: 'Launch Demo' }).click()
    await expect(page.getByRole('heading', { name: 'Meet your sample travellers.' })).toBeVisible()
    await expect(page.getByRole('progressbar', { name: 'Traveller A questionnaire' })).toHaveAttribute('aria-valuenow', '100')
    await fitsViewport(page)
    await page.getByRole('button', { name: 'Continue to Compatibility' }).click()
    await expect(page).toHaveURL(/\/compatibility$/)
    await expect(page.getByRole('button', { name: 'Find your destinations' })).toBeVisible()
    await fitsViewport(page)
  })

  let destination
  await test.step('Adjust fairness, inspect a match and confirm with both votes', async () => {
    await page.getByRole('button', { name: 'Find your destinations' }).click()
    await expect(page).toHaveURL(/\/recommendations$/)
    const fairness = page.getByRole('slider', { name: /fairness penalty/i })
    await fairness.press('End')
    await expect(fairness).toHaveValue('0.5')
    const featured = page.locator('.trip-match-card--featured')
    destination = await featured.getByRole('heading', { level: 2 }).textContent()
    const comparison = page.getByRole('checkbox', { name: /^compare /i })
    await comparison.nth(0).check()
    await comparison.nth(1).check()
    await expect(page.getByRole('table')).toBeVisible()
    await fitsViewport(page)
    await page.getByRole('button', { name: 'Clear comparison' }).click()
    await featured.getByRole('link', { name: 'View details' }).click()
    await expect(page.getByRole('heading', { name: destination, level: 1 })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Experiences to make time for' })).toBeVisible()
    const select = page.getByRole('button', { name: 'Select destination' })
    await expect(select).toBeDisabled()
    await approve(page)
    await expect(select).toBeEnabled()
    await fitsViewport(page)
    await select.click()
    await expect(page).toHaveURL(/\/itinerary$/)
  })

  await test.step('Generate the itinerary, approve an activity and edit the budget', async () => {
    await page.getByRole('button', { name: 'Generate itinerary' }).click()
    const activity = page.locator('.trip-activity').first()
    await activity.getByRole('button', { expanded: false }).click()
    await approve(activity)
    await expect(activity.getByText('Mutually approved')).toBeVisible()
    await activity.getByRole('button', { name: 'Lock approved' }).click()
    await expect(activity.getByRole('button', { name: 'Unlock' })).toHaveAttribute('aria-pressed', 'true')
    await fitsViewport(page)
    await page.getByRole('button', { name: 'Review the budget' }).click()
    await expect(page.getByRole('heading', { name: 'Individual budget limits' })).toBeVisible()
    await page.getByRole('spinbutton', { name: 'Aarav’s extra (INR)' }).fill('100')
    await page.getByRole('button', { name: 'Save budget changes' }).click()
    await expect(page.getByRole('button', { name: 'Review trip summary' })).toBeEnabled()
    await fitsViewport(page)
    await page.getByRole('button', { name: 'Review trip summary' }).click()
    await expect(page).toHaveURL(/\/summary$/)
  })

  let publicLink
  await test.step('Save the journal, verify a real PDF and create a public link', async () => {
    await expect(page.getByRole('heading', { name: destination, level: 1 })).toBeVisible()
    await fitsViewport(page)
    await page.getByRole('button', { name: 'Save trip to dashboard' }).click()
    await expect(page.getByRole('button', { name: 'Save latest version' })).toBeVisible()
    const downloading = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Download itinerary PDF' }).click()
    const download = await downloading
    const bytes = await readFile(await download.path())
    expect(download.suggestedFilename()).toMatch(/^DouVoyage-.*-itinerary\.pdf$/)
    expect(bytes.subarray(0, 4).toString('ascii')).toBe('%PDF')
    expect(bytes.length).toBeGreaterThan(500)
    await page.getByRole('button', { name: 'Create a share link' }).click()
    const link = page.getByRole('link', { name: 'Open shared view' })
    await expect(link).toHaveAttribute('href', /\/shared\/[\w-]+$/)
    publicLink = await link.getAttribute('href')
    await page.reload()
    await expect(page.getByRole('button', { name: 'Save latest version' })).toBeVisible()
    await page.goto('/dashboard')
    await expect(page.getByRole('heading', { name: 'Previously planned trips' })).toBeVisible()
    await fitsViewport(page)
    await page.getByRole('link', { name: 'Resume Journey' }).click()
    await expect(page).toHaveURL(/\/summary$/)
    await expect(page.getByRole('heading', { name: destination, level: 1 })).toBeVisible()
  })

  await test.step('Open the public journal without a session and verify privacy', async () => {
    const guestContext = await browser.newContext({ viewport: page.viewportSize(), reducedMotion: 'reduce' })
    try {
      await guestContext.route('https://tile.openstreetmap.org/**', route => route.abort())
      const guest = await guestContext.newPage()
      await guest.goto(publicLink)
      await expect(guest.getByRole('heading', { name: destination, level: 1 })).toBeVisible()
      await expect(guest.getByRole('heading', { name: 'Day by day' })).toBeVisible()
      await expect(guest.locator('main').getByText(/Aarav|Mira|individual budget/i)).toHaveCount(0)
      await fitsViewport(guest)
    } finally {
      await guestContext.close()
    }
  })
  expect(errors, 'Unexpected browser errors').toEqual([])
})
