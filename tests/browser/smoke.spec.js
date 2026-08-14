import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { FEATURES } from '../../src/components/marketing/featurePages.js';
import { SOLUTIONS } from '../../src/components/marketing/solutionPages.js';
import { INTEGRATIONS } from '../../src/components/marketing/integrationPages.js';
import { PUBLIC_GUIDE_PATHS } from '../../src/components/marketing/publicGuideMeta.js';

const PUBLIC_ROUTES = [
  '/', '/features', ...FEATURES.map(({ slug }) => `/features/${slug}`), ...SOLUTIONS.map(({ slug }) => `/solutions/${slug}`),
  ...INTEGRATIONS.map(({ slug }) => `/integrations/${slug}`), '/enterprise',
  '/pricing', '/valentara-ai', '/about', '/blog', '/blog/valentara-ai-2', '/blog/5-templates', '/blog/real-time-collab',
  '/blog/async-first', '/blog/version-history', '/careers', '/press', '/help', '/contact', '/status', '/templates',
  '/changelog', '/privacy', '/terms', '/cookies', '/auth', '/a-route-that-does-not-exist',
  ...PUBLIC_GUIDE_PATHS,
];

test('landing page scrolls normally and exposes primary actions', async ({ page }, testInfo) => {
  await page.goto('/');
  await expect(page.getByRole('link', { name: /start free|get started/i }).first()).toBeVisible();
  const before = await page.evaluate(() => scrollY);
  if (testInfo.project.name === 'desktop-chromium') await page.mouse.wheel(0, 900);
  else await page.evaluate(() => scrollTo({ top: 900, behavior: 'instant' }));
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(before);
});

test('authentication page offers email and Google login', async ({ page }) => {
  await page.goto('/Auth');
  await expect(page.getByRole('button', { name: /google/i })).toBeVisible();
  await expect(page.getByLabel(/email/i)).toBeVisible();
});

test('Supabase email login submits credentials and returns to the app', async ({ page }) => {
  await page.route('**/auth/v1/token?grant_type=password', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      access_token: 'browser-test-token', refresh_token: 'browser-test-refresh', token_type: 'bearer', expires_in: 3600,
      user: { id: '00000000-0000-4000-8000-000000000001', aud: 'authenticated', role: 'authenticated', email: 'tester@example.com', user_metadata: {} },
    }),
  }));
  await page.goto('/auth?from=/Dashboard');
  const cookieChoice = page.getByRole('button', { name: /^necessary$/i });
  if (await cookieChoice.isVisible().catch(() => false)) {
    const bannerBox = await page.getByRole('dialog', { name: /cookie preferences/i }).boundingBox();
    const submitBox = await page.getByRole('button', { name: /^sign in$/i }).boundingBox();
    const overlaps = bannerBox && submitBox && !(bannerBox.y + bannerBox.height <= submitBox.y || submitBox.y + submitBox.height <= bannerBox.y || bannerBox.x + bannerBox.width <= submitBox.x || submitBox.x + submitBox.width <= bannerBox.x);
    expect(overlaps, 'cookie controls should not cover the primary authentication action').toBeFalsy();
    await cookieChoice.click();
  }
  await page.getByLabel(/email address/i).fill('tester@example.com');
  await page.getByLabel(/^password$/i).fill('correct-horse-battery-staple');
  const loginRequest = page.waitForRequest((request) => request.url().includes('/auth/v1/token?grant_type=password') && request.method() === 'POST');
  await page.getByRole('button', { name: /^sign in$/i }).click();
  expect((await loginRequest).postDataJSON()).toMatchObject({ email: 'tester@example.com', password: 'correct-horse-battery-staple' });
  await expect.poll(() => new URL(page.url()).pathname.toLowerCase()).toBe('/dashboard');
});

test('Google login never hands the user to Base44', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('nexboard-cookie-consent', JSON.stringify({ necessary: true, analytics: false })));
  let base44Requests = 0;
  await page.route('https://app.base44.com/api/apps/auth/login**', async (route) => {
    base44Requests += 1;
    await route.abort();
  });
  await page.route('**/auth/v1/settings', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ external: { google: false } }),
  }));
  await page.goto('/auth?from=/Dashboard');
  await page.getByRole('button', { name: /continue with google/i }).click();
  await expect(page.getByRole('alert')).toContainText(/Google sign-in needs to be enabled by the NexBoard owner/i, { timeout: 15_000 });
  expect(base44Requests).toBe(0);
  await page.goto('/auth/callback?error_description=Provider%20cancelled');
  await expect(page.getByRole('heading', { name: /sign-in could not finish/i })).toBeVisible();
});

test('blog articles and newsletter signup have complete destinations', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('nexboard-cookie-consent', JSON.stringify({ necessary: true, analytics: false })));
  await page.goto('/blog');
  const articleLinks = page.getByRole('link', { name: /open article/i });
  await expect(articleLinks).toHaveCount(5);
  await articleLinks.first().click();
  await expect(page).toHaveURL(/\/blog\/valentara-ai-2$/, { timeout: 15_000 });
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Valentara AI 2.1', { timeout: 15_000 });
  await page.goto('/blog');
  await page.getByLabel('Email address').fill('reader@example.com');
  await page.getByRole('button', { name: /^continue$/i }).click();
  await expect(page).toHaveURL(/\/auth\?/);
  await expect(page.getByLabel(/email address/i)).toHaveValue('reader@example.com');
  await expect(page.getByText(/finish subscribing/i)).toBeVisible();
});

test('template actions remain visible on touch layouts and preserve the selected template', async ({ page }, testInfo) => {
  await page.addInitScript(() => localStorage.setItem('nexboard-cookie-consent', JSON.stringify({ necessary: true, analytics: false })));
  await page.goto('/templates');
  const action = page.getByRole('link', { name: /use template/i }).first();
  await expect(action).toBeVisible();
  const href = await action.getAttribute('href');
  const target = new URL(href, 'http://nexboard.test');
  expect(target.pathname).toBe('/auth');
  expect(target.searchParams.get('mode')).toBe('signup');
  expect(target.searchParams.get('from')).toContain('/Dashboard?template=');
  if (testInfo.project.name.startsWith('mobile')) {
    await expect(action).toHaveCSS('opacity', '1');
  }
});

test('mobile navigation remains inside the visible viewport', async ({ page }) => {
  await page.goto('/');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test('homepage mini canvas changes tools immediately and creates local objects', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('nexboard-cookie-consent', JSON.stringify({ necessary: true, analytics: false })));
  await page.goto('/');
  const board = page.locator('[data-mini-canvas]');
  await expect(board).toBeVisible();
  const before = await board.locator('[data-mini-object]').count();
  await page.getByRole('button', { name: 'Sticky Note', exact: true }).click();
  await page.getByRole('button', { name: 'Pen', exact: true }).click();
  await page.getByRole('button', { name: 'Task', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Task', exact: true })).toBeVisible();
  const box = await board.boundingBox();
  await board.click({ position: { x: Math.max(20, box.width - 48), y: Math.min(320, box.height - 48) } });
  await expect(board.locator('[data-mini-object="task"]')).toHaveCount(2);
  expect(await board.locator('[data-mini-object]').count()).toBe(before + 1);
  await page.getByRole('button', { name: 'Reset demo', exact: true }).click();
  await expect(board.locator('[data-mini-object]')).toHaveCount(before);
});

test('pricing exposes all five authoritative plans including Business', async ({ page }) => {
  await page.goto('/pricing');
  const comparison = page.getByRole('region', { name: /plan feature comparison/i });
  for (const plan of ['Free', 'Pro', 'Ultra', 'Business', 'Enterprise']) {
    await expect(comparison.getByRole('columnheader', { name: new RegExp(`^${plan}`) })).toBeVisible();
  }
});

test('public contact form uses the independent submission API', async ({ page }) => {
  let submitted;
  await page.addInitScript(() => localStorage.setItem('nexboard-cookie-consent', JSON.stringify({ necessary: true, analytics: false })));
  await page.route('**/v1/public/contact', async (route) => {
    submitted = route.request().postDataJSON();
    await route.fulfill({ status: 202, contentType: 'application/json', body: JSON.stringify({ contactRequestId: '00000000-0000-4000-8000-000000000021', deliveryStatus: 'queued', statusToken: 'browser-status-token', requestId: 'browser-request' }) });
  });
  await page.route('**/v1/public/contact/00000000-0000-4000-8000-000000000021', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ contactRequestId: '00000000-0000-4000-8000-000000000021', deliveryStatus: 'sent', sentAt: new Date().toISOString() }) });
  });
  await page.goto('/contact');
  await page.getByLabel('Name *').fill('NexBoard Tester');
  await page.getByLabel('Email *').fill('tester@example.com');
  await page.getByLabel('Subject *').fill('Independent backend');
  await page.getByLabel('Message *').fill('This verifies that the public contact flow reaches the independent API.');
  await page.getByRole('button', { name: /send message/i }).click();
  await expect(page.getByText(/message sent/i)).toBeVisible();
  expect(submitted).toMatchObject({ email: 'tester@example.com', subject: 'Independent backend', website: '' });
  expect(submitted).not.toHaveProperty('to');
});

test('key public and authentication pages have no serious accessibility violations', async ({ page }) => {
  test.setTimeout(120_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => localStorage.setItem('nexboard-cookie-consent', JSON.stringify({ necessary: true, analytics: false })));
  for (const route of ['/', '/pricing', '/templates', '/faq', '/security', '/auth']) {
    await page.goto(route);
    await expect(page.locator('main, [data-page-content]').first()).toBeVisible();
    await page.waitForTimeout(300);
    const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    const blocking = result.violations.filter(({ impact }) => impact === 'critical' || impact === 'serious');
    expect(blocking, `${route}: ${blocking.map(({ id, help }) => `${id} (${help})`).join(', ')}`).toEqual([]);
  }
});

test('homepage stays inside representative Core Web Vitals budgets', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'One Chromium laboratory sample is sufficient for the release budget.');
  await page.addInitScript(() => {
    window.__nexboardVitals = { lcp: 0, cls: 0, inp: 0 };
    new PerformanceObserver((list) => list.getEntries().forEach((entry) => { window.__nexboardVitals.lcp = Math.max(window.__nexboardVitals.lcp, entry.startTime); })).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver((list) => list.getEntries().forEach((entry) => { if (!entry.hadRecentInput) window.__nexboardVitals.cls += entry.value; })).observe({ type: 'layout-shift', buffered: true });
    new PerformanceObserver((list) => list.getEntries().forEach((entry) => { if (entry.interactionId) window.__nexboardVitals.inp = Math.max(window.__nexboardVitals.inp, entry.duration); })).observe({ type: 'event', buffered: true, durationThreshold: 16 });
  });
  await page.goto('/');
  await expect(page.getByRole('link', { name: /get started/i }).first()).toBeVisible();
  await page.waitForTimeout(1_500);
  const pageLoadVitals = await page.evaluate(() => ({ lcp: window.__nexboardVitals.lcp, cls: window.__nexboardVitals.cls }));
  await page.getByRole('link', { name: /get started/i }).first().click();
  await expect(page).toHaveURL(/\/auth/);
  await page.waitForTimeout(250);
  const interaction = await page.evaluate(() => window.__nexboardVitals.inp || 0);
  expect(pageLoadVitals.lcp, 'laboratory LCP').toBeGreaterThan(0);
  expect(pageLoadVitals.lcp, 'laboratory LCP').toBeLessThanOrEqual(2_500);
  expect(pageLoadVitals.cls, 'laboratory CLS').toBeLessThan(0.1);
  expect(interaction, 'laboratory INP').toBeLessThan(200);
});

test('every public route renders without crashes or horizontal overflow', async ({ page }) => {
  test.setTimeout(240_000);
  await page.addInitScript(() => localStorage.setItem('nexboard-cookie-consent', JSON.stringify({ necessary: true, analytics: false })));
  const runtimeErrors = [];
  page.on('pageerror', (error) => runtimeErrors.push(error.message));
  for (const route of PUBLIC_ROUTES) {
    runtimeErrors.length = 0;
    const response = await page.goto(route, { waitUntil: 'domcontentloaded' });
    expect(response?.status(), `${route} should load`).toBeLessThan(400);
    await expect.poll(() => page.evaluate(() => document.querySelector('#root')?.textContent?.trim().length || 0), {
      message: `${route} should render useful content`,
    }).toBeGreaterThan(10);
    const state = await page.evaluate(() => ({
      rootChildren: document.querySelector('#root')?.childElementCount || 0,
      visibleText: document.querySelector('#root')?.textContent?.trim().length || 0,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    }));
    expect(state.rootChildren, `${route} should mount React`).toBeGreaterThan(0);
    expect(state.visibleText, `${route} should render useful content`).toBeGreaterThan(10);
    expect(state.overflow, `${route} should fit the viewport`).toBeLessThanOrEqual(2);
    expect(runtimeErrors, `${route} should have no runtime exception`).toEqual([]);
  }
  const favicon = await page.locator('link[rel="icon"][sizes="32x32"]').getAttribute('href');
  expect(favicon).toBe('/nexboard-logo-32.png');
});
