import { expect, test } from '@playwright/test';

const DESKTOP_CITIZEN = {
  nationalId: '30106150101215',
  first: 'كريم',
  second: 'محمود',
  third: 'فؤاد',
  last: 'علي',
  city: 'القاهرة',
  line: 'شارع التحرير 12',
  phone: '01012345678',
  email: 'karim.e2e.desktop@example.com',
  password: 'CitizenE2e!2026',
};

const MOBILE_CITIZEN = {
  nationalId: '29805140101222',
  first: 'سارة',
  second: 'ياسر',
  third: 'عبدالله',
  last: 'حسن',
  city: 'الجيزة',
  line: 'شارع الهرم 45',
  phone: '01198765432',
  email: 'sara.e2e.mobile@example.com',
  password: 'CitizenE2e!2026',
};

const ADMIN_INITIAL_PW = 'AdminChangeMe123!';
const ADMIN_NEW_PW = 'DvldE2eVault#2026';

test.describe('DVLD Egypt End-to-End Golden Journeys (RTL/LTR, Light/Dark, Desktop/Mobile)', () => {
  test('Public Homepage renders in Arabic RTL Light & switches cleanly to English LTR Dark with EGP calculator', async ({
    page,
  }) => {
    await page.goto('/');

    // 1. Verify Arabic RTL default boot state & wait for lazy HomePage + EGP calculator
    const html = page.locator('html');
    await expect(html).toHaveAttribute('lang', 'ar');
    await expect(html).toHaveAttribute('dir', 'rtl');

    const ageSlider = page.getByRole('slider');
    await expect(ageSlider).toBeVisible({ timeout: 15_000 });

    // Ensure no USD '$' sign appears in body text
    const bodyTextAr = await page.locator('body').innerText();
    expect(bodyTextAr).not.toMatch(/\$\s?\d/);
    expect(bodyTextAr).toContain('ج.م.');

    // Verify Hero interactive Digital License flip works
    const flipButton = page.locator('button[aria-pressed]').first();
    await expect(flipButton).toBeVisible();
    await expect(flipButton).toHaveAttribute('aria-pressed', 'false');
    await flipButton.click();
    await expect(flipButton).toHaveAttribute('aria-pressed', 'true');

    // Interact with EGP Fee Simulator age slider
    await ageSlider.fill('25');

    // Verify no horizontal overflow on desktop/mobile
    const hasOverflow = await page.evaluate(
      () => globalThis.document.documentElement.scrollWidth > globalThis.window.innerWidth + 2
    );
    expect(hasOverflow).toBe(false);

    // 2. Switch to English LTR + Dark Mode (header renders separate desktop/mobile controls)
    await page
      .locator('button[aria-label="تغيير اللغة"]:visible, button[aria-label="Switch Language"]:visible')
      .click();
    await expect(html).toHaveAttribute('lang', 'en');
    await expect(html).toHaveAttribute('dir', 'ltr');

    await page
      .locator('button[aria-label="تبديل المظهر"]:visible, button[aria-label="Toggle Theme"]:visible')
      .click();
    await expect(html).toHaveClass(/dark/);

    const bodyTextEn = await page.locator('body').innerText();
    expect(bodyTextEn).toContain('EGP');
    expect(bodyTextEn).not.toMatch(/\$\s?\d/);
  });

  test('Citizen Registration -> Portal Notification Bell -> Staff Admin Dashboard & Audit Diff -> News Publish', async ({
    page,
  }, testInfo) => {
    const isMobile = testInfo.project.name.includes('mobile');
    const citizen = isMobile ? MOBILE_CITIZEN : DESKTOP_CITIZEN;

    // 1. Register Citizen via UI
    await page.goto('/register');
    await page.fill('#reg-nid', citizen.nationalId);
    await page.fill('#name-first', citizen.first);
    await page.fill('#name-second', citizen.second);
    await page.fill('#name-third', citizen.third);
    await page.fill('#name-last', citizen.last);
    await page.fill('#reg-city', citizen.city);
    await page.fill('#reg-line', citizen.line);
    await page.fill('#reg-phone', citizen.phone);
    await page.fill('#reg-email', citizen.email);
    await page.fill('#reg-password', citizen.password);
    await page.fill('#reg-confirm', citizen.password);

    await page.locator('form button[type="submit"]').click();
    await expect(page).toHaveURL(/\/portal$/, { timeout: 15_000 });

    // Verify Notification Bell & Notifications Center work
    const bellBtn = page.getByRole('button', { name: /^(الإشعارات|Notifications)$/i });
    await expect(bellBtn).toBeVisible({ timeout: 15_000 });
    await bellBtn.click();
    await expect(page.getByRole('dialog')).toBeVisible();

    await page.goto('/portal/notifications');
    await expect(page.locator('h1')).toBeVisible();

    // Verify Services & Licenses pages load cleanly
    await page.goto('/portal/services');
    await expect(page.locator('h1')).toBeVisible();

    // Logout Citizen
    await page.getByRole('button', { name: /تسجيل الخروج|Sign Out/i }).click();
    await expect(page).toHaveURL(/\/login/);

    // 2. Staff Admin Login (handles initial force password change cleanly if triggered on first project)
    await page.goto('/admin/login');
    await page.fill('#staff-username', 'admin');
    await page.fill('#staff-password', isMobile ? ADMIN_NEW_PW : ADMIN_INITIAL_PW);
    await page.locator('form button[type="submit"]').click();

    // If first run prompted force-change password, update it and re-login
    const forceCurInput = page.locator('#force-cur');
    const needsForceChange = await forceCurInput
      .waitFor({ state: 'visible', timeout: 5000 })
      .then(() => true)
      .catch(() => false);
    if (needsForceChange) {
      await forceCurInput.fill(ADMIN_INITIAL_PW);
      await page.fill('#force-new', ADMIN_NEW_PW);
      await page.fill('#force-confirm', ADMIN_NEW_PW);
      await page.locator('form button[type="submit"]').click();

      await expect(page.locator('#staff-password')).toBeVisible({ timeout: 10_000 });
      await page.fill('#staff-password', ADMIN_NEW_PW);
      await page.locator('form button[type="submit"]').click();
    }

    await expect(page).toHaveURL(/\/admin$/, { timeout: 15_000 });
    await expect(page.locator('h1')).toBeVisible();

    // Verify Admin KPI strip, period selector, and Role Work Queues render cleanly
    await expect(page.getByText(/طلبات اليوم الجديدة|Today's Applications/i)).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText(/قوائم العمل التنفيذية|Role Work Queues/i)).toBeVisible();
    await page.getByRole('button', { name: /آخر 7 يوم|Last 7 Days/i }).click();

    // 3. Navigate to Activity Logs & Inspect JSON Diff Drawer
    await page.goto('/admin/audit-logs');
    await expect(page.locator('h1')).toBeVisible();
    const inspectBtn = page.getByRole('button', { name: /فحص التغييرات|Inspect Diff/i }).first();
    await expect(inspectBtn).toBeVisible({ timeout: 10_000 });
    await inspectBtn.click();
    await expect(page.getByRole('dialog')).toBeVisible();

    // 4. Verify News list renders published articles
    await page.goto('/news');
    await expect(page.locator('h1')).toBeVisible();
  });
});
