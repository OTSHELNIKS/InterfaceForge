const { chromium } = require('/tmp/hikari-qa/node_modules/playwright');
const sharp = require('/tmp/hikari-qa/node_modules/sharp');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

(async () => {
  const errors = [], badResponses = [], requests = [];
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1223, height: 900 }, deviceScaleFactor: 1, acceptDownloads: true });
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(e.message));
  page.on('response', r => { if (r.status() >= 400) badResponses.push(`${r.status()} ${r.url()}`); });
  page.on('requestfailed', r => requests.push(`${r.url()}: ${r.failure()?.errorText}`));
  const url = 'http://127.0.0.1:4173/';
  async function route(path) {
    await page.goto(url + '#' + path, { waitUntil: 'networkidle', timeout: 90000 });
    await page.waitForTimeout(1600);
  }
  async function aria() { return await page.locator('body').ariaSnapshot(); }
  async function shot(file, width, height) {
    const buf = await page.screenshot({ clip: { x: 0, y: 0, width, height }, type: 'png' });
    await sharp(buf).jpeg({ quality: 82 }).toFile('design/qa/' + file);
  }
  fs.mkdirSync('design/qa', { recursive: true });
  // Exercise a successful implicit callback without sending real mail or using real accounts.
  const callbackPage = await browser.newPage({ viewport: { width: 1223, height: 900 } });
  const jwt = [
    Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url'),
    Buffer.from(JSON.stringify({ sub: '00000000-0000-4000-8000-000000000001', exp: Math.floor(Date.now() / 1000) + 3600, role: 'authenticated' })).toString('base64url'),
    'test-signature',
  ].join('.');
  callbackPage.on('console', m => { if (m.type() === 'error') console.log('callback browser error:', m.text()); });
  callbackPage.on('response', r => { if (r.status() >= 400) console.log('callback response:', r.status(), new URL(r.url()).pathname); });
  callbackPage.on('requestfailed', r => console.log('callback request failed:', new URL(r.url()).pathname, r.failure()?.errorText));
  await callbackPage.route('**/auth/v1/user**', route => { console.log('mock auth user:', route.request().method()); return route.fulfill({
    status: 200, contentType: 'application/json',
    headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, OPTIONS', 'Access-Control-Allow-Headers': '*' },
    body: JSON.stringify({ id: '00000000-0000-4000-8000-000000000001', aud: 'authenticated', role: 'authenticated', email: 'fake@example.test', created_at: '2026-01-01T00:00:00Z', app_metadata: {}, user_metadata: {} }),
  }); });
  const callbackFragment = new URLSearchParams({ access_token: jwt, refresh_token: 'test-refresh', expires_in: '3600', token_type: 'bearer', type: 'signup' });
  await callbackPage.goto(url + '#' + callbackFragment, { waitUntil: 'networkidle', timeout: 90000 });
  await callbackPage.waitForTimeout(1600);
  const callbackTree = await callbackPage.locator('body').ariaSnapshot();
  assert(callbackTree.includes('Почта подтверждена. Вы вошли в аккаунт.'), 'valid auth callback did not reach the account: ' + callbackTree);
  assert(!callbackPage.url().includes('access_token') && !callbackPage.url().includes('refresh_token'), 'session tokens remained in URL');
  await callbackPage.reload({ waitUntil: 'networkidle', timeout: 90000 });
  await callbackPage.waitForTimeout(1600);
  assert((await callbackPage.locator('body').ariaSnapshot()).includes('fake@example.test'), 'callback session did not survive reload');
  await callbackPage.close();
  // Expired/invalid auth fragments must not become Flutter routes or expose tokens.
  await page.goto(url + '#error=access_denied&error_code=otp_expired&error_description=Expired', { waitUntil: 'networkidle', timeout: 90000 });
  await page.waitForTimeout(1600);
  let tree = await aria();
  assert(tree.includes('Не удалось обработать ссылку') && tree.includes('Аккаунт'), 'auth callback error was not handled');
  assert(!page.url().includes('error_description') && !page.url().includes('access_token'), 'auth callback leaked in URL');
  await route('/home');
  tree = await aria();
  assert(tree.includes('Красота') && tree.includes('Коллекции'), 'home content missing');
  await shot('website-desktop-home.jpg', 1223, 900);
  await page.getByRole('button', { name: 'Свернуть меню' }).click();
  await page.waitForTimeout(400);
  assert((await aria()).includes('Развернуть меню'), 'sidebar did not hide');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(1400);
  assert((await aria()).includes('Развернуть меню'), 'sidebar state did not persist');
  await page.getByRole('button', { name: 'Развернуть меню' }).click();
  await page.waitForTimeout(400);
  await route('/catalog?tag=Природа');
  tree = await aria();
  assert(tree.includes('Природа') && tree.includes('Каталог'), 'catalog/filter missing');
  await shot('website-desktop-catalog.jpg', 1223, 900);
  await route('/item/akane-no-sora');
  tree = await aria();
  assert(tree.includes('Утро в Киото') && tree.includes('173 × 99') && tree.includes('Скачать превью'), 'detail not deep-linkable or metadata missing');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(1400);
  assert((await aria()).includes('Утро в Киото'), 'detail not preserved on reload');
  await shot('website-desktop-detail.jpg', 1223, 900);
  await route('/wallpapers?format=phone&q=сакура');
  tree = await aria();
  assert(tree.includes('Somei-yoshino') && !tree.includes('Akane no Sora'), 'wallpaper search and format filter missing');
  await page.getByRole('button', { name: /Открыть обои Somei-yoshino/ }).click();
  await page.waitForTimeout(500);
  assert((await aria()).includes('Скачать обои'), 'wallpaper navigation failed');
  await page.goBack({ waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);
  assert(page.url().includes('format=phone') && (await aria()).includes('Somei-yoshino'), 'browser back did not restore catalog');
  await route('/wallpapers?format=phone&color=indigo');
  tree = await aria();
  assert(tree.includes('Ai no Kawa') && !tree.includes('Akane no Sora'), 'palette filter did not match catalog data');
  await page.getByRole('button', { name: /Открыть обои Ai no Kawa/ }).click();
  await page.waitForTimeout(500);
  assert((await aria()).includes('Палитра работы'), 'detail palette missing');
  await page.getByRole('button', { name: 'Назад к списку' }).click();
  await page.waitForTimeout(500);
  assert(page.url().includes('color=indigo') && page.url().includes('format=phone'), 'palette and format lost on return');
  await route('/wallpapers/akane-no-sora?format=desktop');
  tree = await aria();
  assert(tree.includes('Akane no Sora') && tree.includes('Скачать обои'), 'wallpaper detail missing');
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 15000 }),
    page.getByRole('button', { name: 'Скачать обои' }).click(),
  ]);
  const downloadPath = await download.path();
  const actualHash = crypto.createHash('sha256').update(fs.readFileSync(downloadPath)).digest('hex');
  const expectedHash = crypto.createHash('sha256').update(fs.readFileSync('hikari/assets/wallpapers/akane-no-sora_l.jpg')).digest('hex');
  assert.equal(actualHash, expectedHash, 'downloaded file differs from selected desktop image');
  const downloadSize = await sharp(downloadPath).metadata();
  assert.equal(downloadSize.width, 1920);
  assert.equal(downloadSize.height, 1080);
  await page.getByRole('button', { name: 'Добавить обои в избранное' }).click();
  await page.waitForTimeout(400);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(1400);
  assert((await aria()).includes('Удалить обои из избранного'), 'favorite did not persist');
  await route('/wallpapers/akane-no-sora?format=phone');
  assert((await aria()).includes('1080 × 1920'), 'phone format missing');
  const [phoneDownload] = await Promise.all([
    page.waitForEvent('download', { timeout: 15000 }),
    page.getByRole('button', { name: 'Скачать обои' }).click(),
  ]);
  const phoneBytes = fs.readFileSync(await phoneDownload.path());
  const phoneHash = crypto.createHash('sha256').update(phoneBytes).digest('hex');
  assert.equal(phoneHash, crypto.createHash('sha256').update(fs.readFileSync('hikari/assets/wallpapers/akane-no-sora_p.jpg')).digest('hex'), 'downloaded file differs from selected phone image');
  await shot('website-desktop-wallpaper.jpg', 1223, 900);
  await route('/account');
  tree = await aria();
  assert(tree.includes('Аккаунт') && tree.includes('Электронная почта') && tree.includes('Создать аккаунт'), 'account page missing');
  await shot('website-desktop-account.jpg', 1223, 900);
  await route('/studio');
  tree = await aria();
  assert(tree.includes('Студия автора') && tree.includes('Войдите и создайте профиль'), 'private creator studio missing');
  await shot('website-desktop-studio.jpg', 1223, 900);
  await route('/moderation');
  tree = await aria();
  assert(tree.includes('Модерация') && tree.includes('Войдите в аккаунт модератора'), 'moderation sign-in guard missing');
  await shot('website-desktop-moderation.jpg', 1223, 900);
  // Только публичный клиентский ключ; реальных пользователей и писем не создаём.
  const api = 'https://tscnzofjqmkserxjyrut.supabase.co';
  const publicKey = 'sb_publishable_0631XUxOtlcgb-cBwqwrhw_D5VBGhW9';
  const profilesStatus = await page.evaluate(async ({api, publicKey}) => {
    const response = await fetch(api + '/rest/v1/hikari_creator_profiles?select=handle&limit=0', { headers: { apikey: publicKey } });
    return response.status;
  }, {api, publicKey});
  assert.equal(profilesStatus, 200, 'public profile API or CORS unavailable');
  const invalidLogin = await fetch(api + '/auth/v1/token?grant_type=password', {
    method: 'POST', headers: { apikey: publicKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'nobody@example.invalid', password: 'not-a-real-password' }),
  });
  assert.equal(invalidLogin.status, 400, 'auth API did not reject invalid login');
  await route('/collections');
  tree = await aria();
  assert(tree.includes('Сезоны Японии') && tree.includes('Коллекции'), 'collections missing');
  await route('/about');
  assert((await aria()).includes('Условия повторного'), 'about missing');
  await route('/favorites');
  assert((await aria()).includes('Akane no Sora'), 'saved wallpaper missing from favorites');
  await page.setViewportSize({ width: 390, height: 844 });
  await route('/home');
  await shot('website-mobile-home.jpg', 390, 844);
  await page.mouse.move(200, 700);
  await page.mouse.wheel(0, 10000);
  await page.waitForTimeout(900);
  await shot('website-mobile-footer.jpg', 390, 844);
  await route('/catalog');
  await shot('website-mobile-catalog.jpg', 390, 844);
  await route('/wallpapers');
  await shot('website-mobile-wallpapers.jpg', 390, 844);
  await page.getByRole('button', { name: 'Open navigation menu' }).click();
  await page.waitForTimeout(500);
  await shot('website-mobile-drawer.jpg', 390, 844);
  await page.keyboard.press('Escape');
  await route('/account');
  await shot('website-mobile-account.jpg', 390, 844);
  await route('/studio');
  await shot('website-mobile-studio.jpg', 390, 844);
  await route('/moderation');
  await shot('website-mobile-moderation.jpg', 390, 844);
  await route('/item/akane-no-sora');
  await shot('website-mobile-detail.jpg', 390, 844);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.equal(overflow, 0, 'mobile horizontal document overflow');
  assert.deepEqual(errors, [], 'browser errors');
  assert.deepEqual(badResponses, [], 'bad HTTP responses');
  assert.deepEqual(requests, [], 'failed requests');
  const report = { desktop: { width: 1223, height: 900 }, mobile: { width: 390, height: 844, overflowX: overflow }, routesChecked: ['/home','/catalog?tag=Природа','/item/akane-no-sora (reload)','/wallpapers/akane-no-sora (desktop and phone)','/collections','/about','/favorites'], sidebarPersisted: true, favoritePersisted: true, catalogFiltersAndBack: true, paletteFilterAndReturn: true, communityApiAndInvalidLoginChecked: true, downloadChecked: { desktop: '1920×1080', phone: '1080×1920', bothSha256Match: true }, errors, badResponses, requests };
  fs.writeFileSync('design/qa/website-report.json', JSON.stringify(report, null, 2));
  console.log('QA_REPORT ' + JSON.stringify(report));
  await browser.close();
})().catch(err => { console.error(err); process.exit(1); });
