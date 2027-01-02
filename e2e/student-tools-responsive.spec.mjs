import { test, expect } from '@playwright/test';

test('student tools keep working without horizontal page overflow or blocked controls', async ({ page, context }) => {
  test.setTimeout(180_000);
  page.setDefaultTimeout(20_000);
  await context.addInitScript(() => localStorage.setItem('jt-signin-nudge', String(Date.now())));
  const fits = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBeTruthy();
  await page.goto('/timetable');
  await expect(page.getByRole('heading', { name: 'Sleep before class' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Pick Batch' }).first().click();
  const picker = page.getByRole('dialog', { name: 'Select Your Timetable' });
  await expect(picker).toBeVisible();
  const bounds = await picker.boundingBox();
  const viewport = page.viewportSize();
  expect(bounds.y).toBeGreaterThanOrEqual(0);
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(viewport.height + 1);
  if (viewport.width <= 720) await expect(page.getByRole('navigation', { name: 'Main dock navigation', includeHidden: true })).toBeHidden();
  await picker.getByRole('button', { name: 'Cancel' }).click();
  await expect(picker).toHaveCount(0);
  await fits();
  await page.goto('/rooms');
  await page.getByRole('button', { name: 'Pick a time' }).click();
  await page.getByLabel('Day', { exact: true }).selectOption('1');
  await page.getByLabel('Time', { exact: true }).fill('10:00');
  await page.getByLabel('Free for', { exact: true }).selectOption('60');
  await page.getByLabel('Building / block', { exact: true }).selectOption('ALL');
  await page.getByRole('button', { name: 'Available', exact: true }).click();
  await expect(page.getByText(/Timetable-based availability/)).toBeVisible();
  await fits();
  await page.goto('/exams');
  await expect(page.getByLabel('Exam / assessment')).toBeHidden();
  await page.getByRole('button', { name: 'Add exam', exact: true }).click();
  await page.getByLabel('Exam / assessment').fill('Responsive exam test');
  await page.getByLabel('Date', { exact: true }).fill('2099-01-04');
  await page.getByLabel('Room / venue (optional)').fill('LT-12');
  await page.getByRole('button', { name: 'Save exam' }).click();
  await expect(page.getByText('Responsive exam test', { exact: true })).toBeVisible();
  await expect(page.getByText('Room: LT-12', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Export calendar (.ics)' })).toBeEnabled();
  await fits();
  await page.goto('/calendar');
  await expect(page.getByRole('region', { name: 'Interactive academic calendar' })).toBeVisible();
  const nextMonth = page.getByRole('button', { name: 'Next month' });
  if (await nextMonth.isEnabled()) await nextMonth.click();
  else if (await page.getByRole('button', { name: 'Previous month' }).isEnabled()) await page.getByRole('button', { name: 'Previous month' }).click();
  await expect(page.getByRole('complementary', { name: 'Month and selected day schedule' })).toBeVisible();
  await fits();
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const dock = page.getByRole('navigation', { name: 'Main dock navigation' });
  if (viewport.width <= 720) {
    await dock.getByRole('link', { name: 'More sections' }).click();
    await page.getByRole('dialog', { name: 'Navigation' }).getByRole('link', { name: /Timetable/ }).click();
  } else {
    await dock.getByRole('link', { name: 'Timetable', exact: true }).click();
  }
  await expect(page).toHaveURL(/\/timetable$/);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(20);
  await fits();
});
