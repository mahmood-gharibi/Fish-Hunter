import { test, expect } from '@playwright/test';

test.use({ channel: 'chrome' });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-09-18T12:00:00Z'));
  await page.route('**/api.open-meteo.com/**', route => route.fulfill({
    json: {
      hourly: {
        time: Array.from({ length: 72 }, (_, index) => new Date(Date.UTC(2026, 8, 17, index)).toISOString().slice(0, 16)),
        temperature_2m: Array(72).fill(22),
        surface_pressure: Array.from({ length: 72 }, (_, index) => 1015 - index * 0.1),
        wind_speed_10m: Array(72).fill(12),
        wind_direction_10m: Array(72).fill(90),
        cloud_cover: Array(72).fill(60),
      },
    },
  }));
});

for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 768, height: 1024 }]) {
 test(`summary text fits at ${viewport.width}px without clipping`, async ({ page }, testInfo) => {
  await page.setViewportSize(viewport);
  await page.goto('/');
  await expect(page.locator('.bottom-summary-grid')).toBeVisible({ timeout: 30000 });
  await page.evaluate(() => document.fonts.ready);

  const clippedText = await page.locator('.bottom-summary-item').evaluateAll(items => items.flatMap(item => {
    const bounds = item.getBoundingClientRect();
    const style = getComputedStyle(item);
    return Array.from(item.querySelectorAll('span, strong, small')).flatMap(element => {
      const range = document.createRange();
      range.selectNodeContents(element);
      const text = range.getBoundingClientRect();
      return text.left < bounds.left + parseFloat(style.paddingLeft) - 1 ||
        text.right > bounds.right - parseFloat(style.paddingRight) + 1
        ? [element.textContent] : [];
    });
  }));
  await page.screenshot({ path: testInfo.outputPath(`summary-${viewport.width}.png`) });
  expect(clippedText).toEqual([]);
  await page.getByRole('button', { name: 'اطلاعات بیشتر', exact: true }).click();
  await expect(page.locator('#forecast-details')).toBeVisible();
  expect(await page.locator('#forecast-details').evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath(`details-${viewport.width}.png`) });
 });
}

test('bottom sheet summary renders with bite score and coordinates', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');

  const summary = page.locator('.bottom-summary-grid');
  await expect(summary).toBeVisible({ timeout: 30000 });

  const scoreText = await page.locator('.bottom-summary-score strong').innerText();
  expect(scoreText).toMatch(/[۰-۹0-9]/);

  const coordsText = await page.locator('.bottom-summary-location strong').innerText();
  expect(coordsText).toContain(',');

  await page.screenshot({ path: 'test-results/collapsed-sheet.png', fullPage: false });
});

test('error state shows retry button when weather api fails', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const failWeather = (route: import('@playwright/test').Route) => route.abort();
  await page.route('**/api.open-meteo.com/**', failWeather);
  await page.goto('/');

  const alert = page.locator('[role="alert"]');
  await expect(alert).toBeVisible({ timeout: 30000 });
  await expect(alert).toContainText('تلاش مجدد');

  await page.screenshot({ path: 'test-results/error-state.png', fullPage: false });

  await page.unroute('**/api.open-meteo.com/**', failWeather);
  await page.getByRole('button', { name: 'تلاش مجدد' }).click();
  await expect(page.locator('.bottom-summary-grid')).toBeVisible({ timeout: 30000 });
  await expect(alert).toHaveCount(0);
});

test('details expand shows species selector and close button returns to collapsed', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const detailsButton = page.getByRole('button', { name: 'اطلاعات بیشتر' });
  await expect(detailsButton).toBeVisible({ timeout: 30000 });
  await detailsButton.click();

  const closeButton = page.getByRole('button', { name: 'بستن اطلاعات بیشتر' });
  await expect(closeButton).toBeVisible();
  await expect(page.locator('#forecast-details')).toBeVisible();

  const speciesButton = page.getByRole('button', { name: 'قزل‌آلا' });
  await expect(speciesButton).toBeVisible();
  await expect(page.getByRole('button', { name: 'کپور', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await speciesButton.click();
  await expect(speciesButton).toHaveAttribute('aria-pressed', 'true', { timeout: 30000 });
  await expect(page.getByRole('button', { name: 'کپور', exact: true })).toHaveAttribute('aria-pressed', 'false');

  const habitatButton = page.getByRole('button', { name: 'سد عمیق', exact: true });
  await habitatButton.click();
  await expect(habitatButton).toHaveAttribute('aria-pressed', 'true', { timeout: 30000 });
  await expect(page.getByRole('button', { name: 'آب‌بندان', exact: true })).toHaveAttribute('aria-pressed', 'false');

  await page.screenshot({ path: 'test-results/details-open.png', fullPage: false });

  await closeButton.click();
  await expect(detailsButton).toBeVisible();
  await expect(page.locator('#forecast-details')).toHaveCount(0);
});

test('map click changes coordinates in summary', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const summary = page.locator('.bottom-summary-grid');
  await expect(summary).toBeVisible({ timeout: 30000 });

  const beforeText = await page.locator('.bottom-summary-location strong').innerText();
  await page.mouse.click(200, 300);
  await expect(summary).toBeVisible({ timeout: 30000 });
  await expect(page.locator('.bottom-summary-location strong')).not.toHaveText(beforeText, { timeout: 30000 });
});
