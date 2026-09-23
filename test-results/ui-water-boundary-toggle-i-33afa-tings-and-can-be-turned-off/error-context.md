# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: ui.spec.ts >> water-boundary toggle is available in settings and can be turned off
- Location: tests\ui.spec.ts:44:1

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByText('نمایش مرز دقیق منابع آبی')
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByText('نمایش مرز دقیق منابع آبی') with timeout 5000ms
  - waiting for getByText('نمایش مرز دقیق منابع آبی')

```

```yaml
- img
- button:
  - img
- button
- button
- button "انتخاب لایه نقشه":
  - img
- button "موقعیت من":
  - img
- button "تنظیمات":
  - img
- dialog "تنظیمات نقشه":
  - paragraph: FISHCAST / SETTINGS
  - heading "تنظیمات نقشه" [level=3]
  - paragraph: تغییرات به‌صورت خودکار ذخیره می‌شوند
  - button "بستن تنظیمات":
    - img
  - region "جست‌وجو و تحلیل":
    - img
    - text: SEARCH & ANALYSIS
    - heading "جست‌وجو و تحلیل" [level=4]
    - text: شعاع اسکن
    - strong: 1000 متر
    - slider "شعاع اسکن 1000 متر": "1000"
    - img
    - text: تمرکز خودکار روی منبع پیشنهادی پس از یافتن منبع، نقشه جابه‌جا شود
    - checkbox "تمرکز خودکار روی منبع پیشنهادی پس از یافتن منبع، نقشه جابه‌جا شود" [checked]
  - region "نمایش منابع آب":
    - img
    - text: WATER SOURCES
    - heading "نمایش منابع آب" [level=4]
    - img
    - text: نمایش منابع آب نزدیک منابع آب اطراف روی نقشه قابل مشاهده باشند
    - checkbox "نمایش منابع آب نزدیک منابع آب اطراف روی نقشه قابل مشاهده باشند" [checked]
    - img
    - text: نمایش شکل واقعی منابع آب رودخانه، دریاچه و آب‌بندان به‌صورت مرز واقعی
    - checkbox "نمایش شکل واقعی منابع آب" [checked]
  - region "ظاهر نقشه":
    - img
    - text: MAP DISPLAY
    - heading "ظاهر نقشه" [level=4]
    - img
    - text: نمایش محدوده جست‌وجو حلقه محدوده روی نقشه باقی بماند
    - checkbox "نمایش محدوده جست‌وجو حلقه محدوده روی نقشه باقی بماند" [checked]
    - img
    - text: انیمیشن رادار پرتو چرخان و موج‌های اسکن
    - checkbox "انیمیشن رادار پرتو چرخان و موج‌های اسکن" [checked]
    - text: شفافیت محدوده جست‌وجو
    - strong: 55%
    - slider "شفافیت محدوده جست‌وجو 55%": "55"
  - button "بازنشانی تنظیمات":
    - img
    - text: بازنشانی تنظیمات
- text: منبع آب ثبت‌شده در فایل ایران
- paragraph: هنوز پیش‌بینی‌ای برای این نقطه آماده نیست.
- button "بررسی این نقطه":
  - img
  - text: بررسی این نقطه
- button "اطلاعات بیشتر":
  - img
  - text: اطلاعات بیشتر
```

# Test source

```ts
  1  | import { test, expect } from '@playwright/test';
  2  | 
  3  | test.use({ channel: 'chrome' });
  4  | 
  5  | test.beforeEach(async ({ page }) => {
  6  |   await page.clock.setFixedTime(new Date('2026-09-18T12:00:00Z'));
  7  |   await page.route('**/api.open-meteo.com/**', route => route.fulfill({
  8  |     json: {
  9  |       hourly: {
  10 |         time: Array.from({ length: 72 }, (_, index) => new Date(Date.UTC(2026, 8, 17, index)).toISOString().slice(0, 16)),
  11 |         temperature_2m: Array(72).fill(22),
  12 |         surface_pressure: Array.from({ length: 72 }, (_, index) => 1015 - index * 0.1),
  13 |         wind_speed_10m: Array(72).fill(12),
  14 |         wind_direction_10m: Array(72).fill(90),
  15 |         cloud_cover: Array(72).fill(60),
  16 |       },
  17 |     },
  18 |   }));
  19 | });
  20 | 
  21 | test('app does not scan on first load and only starts after explicit user action', async ({ page }) => {
  22 |   await page.setViewportSize({ width: 390, height: 844 });
  23 |   await page.goto('/');
  24 | 
  25 |   await expect(page.getByRole('button', { name: 'بررسی این نقطه', exact: true })).toBeVisible();
  26 |   await expect(page.getByText('هنوز پیش‌بینی‌ای برای این نقطه آماده نیست.')).toBeVisible();
  27 |   await expect(page.getByText('در حال بررسی نقطه انتخابی...')).toHaveCount(0);
  28 | 
  29 |   await page.getByRole('button', { name: 'بررسی این نقطه', exact: true }).click();
  30 |   await expect(page.getByText('در حال بررسی نقطه انتخابی...')).toBeVisible();
  31 | });
  32 | 
  33 | test('selected map point and GPS trigger scan only after the user clicks check point', async ({ page }) => {
  34 |   await page.setViewportSize({ width: 390, height: 844 });
  35 |   await page.goto('/');
  36 | 
  37 |   await page.mouse.click(200, 300);
  38 |   await expect(page.getByRole('button', { name: 'بررسی این نقطه', exact: true })).toBeVisible();
  39 |   await page.getByRole('button', { name: 'بررسی این نقطه', exact: true }).click();
  40 |   await expect(page.locator('.bottom-summary-grid')).toBeVisible({ timeout: 30000 });
  41 |   await expect(page.locator('.bottom-summary-score strong')).toContainText(/[۰-۹0-9]/);
  42 | });
  43 | 
  44 | test('water-boundary toggle is available in settings and can be turned off', async ({ page }) => {
  45 |   await page.setViewportSize({ width: 390, height: 844 });
  46 |   await page.goto('/');
  47 | 
  48 |   await page.getByRole('button', { name: 'تنظیمات', exact: true }).click();
> 49 |   await expect(page.getByText('نمایش مرز دقیق منابع آبی', { exact: false })).toBeVisible();
     |                                                                              ^ Error: expect(locator).toBeVisible() failed
  50 | 
  51 |   await page.getByLabel('نمایش مرز دقیق منابع آبی').check();
  52 |   await expect(page.getByLabel('نمایش مرز دقیق منابع آبی')).toBeChecked();
  53 | });
  54 | 
  55 | test('mobile portrait layout renders map and sheet without clipping', async ({ page }) => {
  56 |   await page.setViewportSize({ width: 390, height: 844 });
  57 |   await page.goto('/');
  58 | 
  59 |   await expect(page.locator('.leaflet-container')).toBeVisible();
  60 |   await expect(page.locator('.forecast-sheet')).toBeVisible();
  61 |   await expect(page.getByRole('button', { name: 'بررسی این نقطه', exact: true })).toBeVisible();
  62 | });
  63 | 
  64 | 
```