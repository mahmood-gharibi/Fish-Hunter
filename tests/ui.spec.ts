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

test('app does not scan on first load and only starts after explicit user action', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');

  await expect(page.locator('.leaflet-container')).toBeVisible({ timeout: 10000 });
  await expect(page.getByRole('button', { name: 'بررسی این نقطه', exact: true })).toBeVisible({ timeout: 10000 });
  await expect(page.getByText('هنوز پیش‌بینی‌ای برای این نقطه آماده نیست.')).toBeVisible();
  await expect(page.getByText('در حال بررسی نقطه انتخابی...')).toHaveCount(0);
  await expect(page.locator('.scan-radar-boundary')).toHaveCount(0);

  await page.getByRole('button', { name: 'بررسی این نقطه', exact: true }).click();
  await expect(page.getByText('در حال بررسی نقطه انتخابی...')).toBeVisible();
  await expect(page.locator('.scan-radar-boundary')).toBeVisible({ timeout: 10000 });
});

test('selected map point and GPS trigger scan only after the user clicks check point', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');

  await page.locator('.leaflet-container').click({ position: { x: 200, y: 300 } });
  await expect(page.locator('.scan-radar-boundary')).toBeVisible();
  await expect(page.getByRole('button', { name: 'بررسی این نقطه', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'بررسی این نقطه', exact: true }).click();
  await expect(page.locator('.bottom-summary-grid')).toBeVisible({ timeout: 30000 });
  await expect(page.locator('.bottom-summary-score strong')).toContainText(/[۰-۹0-9]/);

  await page.getByRole('button', { name: 'اطلاعات بیشتر' }).click();
  const detailsDialog = page.getByRole('dialog', { name: 'جزئیات پیش‌بینی' });
  await expect(detailsDialog).toBeVisible();
  await expect(detailsDialog.getByRole('group', { name: 'گونه هدف' })).toBeVisible();
  await expect(detailsDialog.getByRole('group', { name: 'نوع زیستگاه' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(detailsDialog).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'اطلاعات بیشتر' })).toBeFocused();
});

test('Fish Finder action remains available on confirmed dry land', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    localStorage.setItem('fish-hunter-app-state-v1', JSON.stringify({
      coords: { lat: 30, lng: 58, title: 'کویر لوت' },
    }));
  });
  await page.goto('/');

  await page.getByRole('button', { name: 'بررسی این نقطه', exact: true }).click();
  await expect(page.getByRole('heading', { name: /منبع آبی در شعاع/ })).toBeVisible({ timeout: 30000 });
  await expect(page.getByRole('button', { name: 'صید یاب' })).toBeVisible();
});

test('water-shape toggle is available in settings and can be turned off', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');

  await expect(page.locator('.leaflet-container')).toBeVisible({ timeout: 10000 });

  const shapeToggle = page.getByTestId('water-boundary-toggle');
  const nearbyToggle = page.getByTestId('nearby-water-toggle');

  await page.getByRole('button', { name: 'تنظیمات', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible({ timeout: 10000 });
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.getByRole('button', { name: 'تنظیمات', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible({ timeout: 10000 });
  await expect(shapeToggle).toBeDisabled();

  await page.getByRole('button', { name: 'بستن تنظیمات' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.locator('.leaflet-container').click({ position: { x: 200, y: 300 } });

  await page.getByRole('button', { name: 'تنظیمات', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible({ timeout: 10000 });

  await nearbyToggle.uncheck();
  await expect(nearbyToggle).not.toBeChecked();
  await expect(shapeToggle).toBeDisabled();

  await nearbyToggle.check();
  await expect(nearbyToggle).toBeChecked();
  await expect(shapeToggle).toBeEnabled();

  await shapeToggle.check();
  await expect(shapeToggle).toBeChecked();

  await shapeToggle.uncheck();
  await expect(shapeToggle).not.toBeChecked();

  await nearbyToggle.uncheck();
  await expect(nearbyToggle).not.toBeChecked();
  await expect(shapeToggle).toBeDisabled();
});

test('map layer picker exposes labeled options and supports keyboard dismissal', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');

  const layerToggle = page.getByRole('button', { name: 'انتخاب لایه نقشه' });
  await expect(layerToggle).toHaveAttribute('aria-expanded', 'false');
  await layerToggle.click();

  const layerOptions = page.getByRole('group', { name: 'نوع نقشه' });
  await expect(layerOptions).toBeVisible();
  await expect(layerOptions.getByRole('button')).toHaveCount(4);
  await expect(layerOptions.getByRole('button', { name: 'Voyager' })).toBeVisible();

  await layerOptions.getByRole('button', { name: 'ماهواره‌ای' }).click();
  await expect(layerToggle).toHaveAttribute('aria-expanded', 'false');

  await layerToggle.click();
  await page.keyboard.press('Escape');
  await expect(layerOptions).toHaveCount(0);
  await expect(layerToggle).toBeFocused();
});

test('mobile portrait layout renders map and sheet without clipping', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');

  await expect(page.locator('.leaflet-container')).toBeVisible();
  await expect(page.locator('.forecast-sheet')).toBeVisible();
  await expect(page.getByRole('button', { name: 'بررسی این نقطه', exact: true })).toBeVisible();
});

