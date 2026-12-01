import { expect, test } from '@playwright/test'

test('resumes questionnaire drafts and completes both profiles on one device', async ({ page }) => {
  await page.goto('/start')
  await page.getByRole('button', { name: 'Start Local Journey' }).click()
  await expect(page.getByRole('heading', { name: 'Your journey starts here.' })).toBeVisible()

  const roomUrl = page.url()
  await page.getByRole('link', { name: 'Start Questionnaire' }).first().click()
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText('Choose at least one destination type.')
  await page.getByRole('button', { name: 'Mountains' }).click()
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'What’s your ideal climate?' })).toBeVisible()

  await page.goto('/dashboard')
  await page.getByRole('link', { name: 'Resume Journey' }).click()
  await expect(page.getByRole('heading', { name: 'What’s your ideal climate?' })).toBeVisible()

  async function complete({ climate, vibe, activity, description }) {
    const next = page.getByRole('button', { name: 'Continue', exact: true })
    await page.getByRole('button', { name: climate }).click()
    await next.click()
    await page.getByRole('button', { name: vibe, exact: true }).click()
    await next.click()
    await expect(page.getByRole('spinbutton', { name: 'Exact budget amount' })).toBeVisible()
    await next.click()
    await page.getByRole('textbox', { name: 'Starting city' }).fill('Mumbai')
    await next.click()
    await page.getByRole('button', { name: activity, exact: true }).click()
    await next.click()
    await expect(page.getByRole('combobox', { name: 'Energy level' })).toBeVisible()
    await next.click()
    if (description) {
      await page
        .getByRole('textbox', { name: 'Describe your dream vacation in your own words.' })
        .fill(description)
      await page.getByRole('button', { name: 'Review Suggested Preferences' }).click()
      await expect(page.getByRole('heading', { name: 'Review the suggestions' })).toBeVisible()
      await page.getByRole('button', { name: 'Apply Reviewed Suggestions' }).click()
    }
    await page.getByRole('button', { name: 'Reveal My Personality' }).click()
    await expect(page.getByRole('heading', { name: 'Meet your travel self.' })).toBeVisible()
    await page.getByRole('link', { name: 'Return to Room' }).click()
    await expect(page).toHaveURL(roomUrl)
  }

  await complete({
    climate: 'Cool and pleasant',
    vibe: 'Adventure',
    activity: 'Trekking',
    description: 'I would like a mountain trekking trip with photography.',
  })
  await expect(page.getByRole('progressbar', { name: 'Traveller A questionnaire' })).toHaveAttribute(
    'aria-valuenow',
    '100',
  )
  await expect(page.getByRole('button', { name: 'Continue to Compatibility' })).toBeDisabled()
  await page.getByRole('link', { name: 'Start Questionnaire' }).click()
  await page.getByRole('button', { name: 'Beaches' }).click()
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await complete({ climate: 'Warm and sunny', vibe: 'Relaxation', activity: 'Spa and wellness' })
  await page.getByRole('button', { name: 'Continue to Compatibility' }).click()
  await expect(page).toHaveURL(/\/compatibility$/)
  await expect(page.getByRole('button', { name: 'Find your destinations' })).toBeVisible()
})

test('signs up and persists an authenticated browser session', async ({ page }) => {
  const email = `test-${crypto.randomUUID()}@example.com`
  const password = 'Check-our-j0urney!'
  await page.goto('/signup')
  await page.getByRole('textbox', { name: 'Your name' }).fill('Demo Traveller')
  await page.getByRole('textbox', { name: 'Email address' }).fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Create Account', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Welcome, Demo Traveller.' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Welcome, Demo Traveller.' })).toBeVisible()
  await page.getByRole('link', { name: 'Account Settings' }).click()
  await page.getByRole('button', { name: 'Sign Out' }).click()
  await expect(page).toHaveURL(/\/$/)
  await page.goto('/signin')
  await page.getByRole('textbox', { name: 'Email address' }).fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign In', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Welcome, Demo Traveller.' })).toBeVisible()
})
