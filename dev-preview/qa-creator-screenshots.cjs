// Re-run the full journey after the responsive account and dialog fixes.
// Manually provision two isolated, temporary accounts before running this test.
// Credentials belong in an external JSON file, never in the repository.
const { chromium } = require('/tmp/hikari-qa/node_modules/playwright');
const fs = require('node:fs');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const { password, emails } = JSON.parse(fs.readFileSync(process.env.HIKARI_TEST_AUTH_FILE || '/tmp/hikari-test-auth.json', 'utf8'));
const api = 'sb_publishable_0631XUxOtlcgb-cBwqwrhw_D5VBGhW9';
const endpoint = 'https://tscnzofjqmkserxjyrut.supabase.co';
const headers = { apikey: api, 'Content-Type': 'application/json' };
async function request(path, { token, method = 'GET', body, binary = false } = {}) {
  const r = await fetch(endpoint + path, { method, headers: { ...headers, ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: r.status, data: binary ? Buffer.from(await r.arrayBuffer()) : await r.text() };
}
async function signIn(email) {
  return request('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } });
}
async function waitForAccounts() {
  for (let i = 0; i < 100; i++) {
    const r = await Promise.all(emails.map(signIn));
    if (r.every(item => item.status === 200)) return r.map(item => JSON.parse(item.data));
    await new Promise(resolve => setTimeout(resolve, 5000));
  }
  throw Error('Timed out waiting for temporary accounts');
}
const digest = b => crypto.createHash('sha256').update(b).digest('hex');
(async () => {
  const sessions = await waitForAccounts();
  const [author, moderator] = sessions; const userId = author.user.id;
  const auth = author.access_token, mod = moderator.access_token;
  console.log('PASS: temporary users signed in via Auth API');
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1223, height: 900 }, acceptDownloads: true });
  page.setDefaultTimeout(30000);
  fs.mkdirSync('design/qa/account-journey', { recursive: true });
  let screenshotNumber = 0;
  async function shot(p, label) {
    await p.waitForTimeout(350);
    const viewport = p.viewportSize();
    const name = `${String(++screenshotNumber).padStart(2, '0')}-${label}.jpg`;
    await p.screenshot({ path: `design/qa/account-journey/${name}`, type: 'jpeg', quality: 78,
      clip: { x: 0, y: 0, width: viewport.width, height: viewport.height },
      mask: [p.getByRole('textbox', { name: 'Пароль' })], maskColor: '#ded5c9' });
    console.log('SCREENSHOT:', name);
  }
  const inputLabels = { 'Электронная почта': 'email-entered', 'Пароль': 'password-entered', 'Адрес профиля': 'profile-address', 'Имя автора': 'profile-name', 'Название работы': 'draft-title' };
  async function text(name, value) {
    const input = page.getByRole('textbox', { name });
    await input.click();
    await page.waitForTimeout(500);
    await page.keyboard.insertText(value);
    await page.waitForTimeout(500);
    await shot(page, inputLabels[name] || 'field');
  }
  try {
    await page.goto('http://127.0.0.1:4173/#/account', { waitUntil: 'networkidle', timeout: 90000 });
    await page.waitForTimeout(1600);
    await shot(page, 'account-guest');
    await page.getByRole('button', { name: 'Создать аккаунт' }).click();
    await shot(page, 'signup');
    await page.getByRole('button', { name: 'Уже есть аккаунт? Войти' }).click();
    await shot(page, 'return-to-login');
    await text('Электронная почта', emails[0]);
    await text('Пароль', 'incorrect-password');
    await page.getByRole('button', { name: 'Войти', exact: true }).click();
    await page.getByText('Неверная почта или пароль.').waitFor();
    await shot(page, 'wrong-password');
    console.log('PASS: incorrect password is rejected');
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(1600);
    await shot(page, 'reloaded-login');
    await text('Электронная почта', emails[0]);
    await text('Пароль', password);
    await page.getByRole('button', { name: 'Войти', exact: true }).click();
    await page.getByText('Создайте профиль автора', { exact: true }).waitFor({ timeout: 30000 });
    await shot(page, 'signed-in');
    console.log('PASS: signed in through Flutter Web');
    await page.waitForTimeout(1500);
    await text('Адрес профиля', `test_${userId.replaceAll('-', '').slice(0, 16)}`);
    await text('Имя автора', 'Временный тест');
    await page.getByRole('button', { name: 'Сохранить профиль' }).click();
    await page.getByText('Профиль сохранён и доступен всем.').waitFor();
    await shot(page, 'profile-saved');
    console.log('PASS: profile saved through UI');
    await page.reload({ waitUntil: 'networkidle' });
    await page.getByText('Профиль автора', { exact: true }).waitFor({ timeout: 30000 });
    const restored = await request(`/rest/v1/hikari_creator_profiles?user_id=eq.${userId}&select=display_name`, { token: auth });
    assert.equal(restored.status, 200);
    assert.equal(JSON.parse(restored.data)[0]?.display_name, 'Временный тест', 'saved profile missing from API');
    await shot(page, 'profile-reloaded');
    console.log('PASS: session and profile restored after reload');
    await page.getByRole('button', { name: 'Посмотреть публичный профиль →' }).click();
    await page.getByText('Временный тест', { exact: true }).waitFor();
    await shot(page, 'public-profile');
    console.log('PASS: public profile opens');
    await page.goto('http://127.0.0.1:4173/#/account', { waitUntil: 'networkidle', timeout: 90000 });
    await page.getByText('Профиль автора', { exact: true }).waitFor();
    await shot(page, 'account-return');
    await page.getByRole('button', { name: 'Открыть студию автора →' }).click();
    await page.getByText('Новые обои', { exact: true }).waitFor();
    await shot(page, 'studio');
    await text('Название работы', 'Тест настоящей загрузки');
    await page.getByRole('button', { name: 'Создать черновик' }).click();
    await page.getByText('Черновик · Тест настоящей загрузки').waitFor();
    await shot(page, 'draft-created');
    console.log('PASS: draft created via UI');
    const invalid = { name: 'invalid.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not a jpeg') };
    let chooser = page.waitForEvent('filechooser', { timeout: 15000 });
    await page.getByRole('button', { name: 'Выбрать и загрузить JPEG' }).click();
    await (await chooser).setFiles(invalid);
    await page.getByText('Выберите файл JPEG.').waitFor();
    await shot(page, 'invalid-file');
    console.log('PASS: invalid JPEG signature rejected');
    chooser = page.waitForEvent('filechooser', { timeout: 15000 });
    await page.getByRole('button', { name: 'Выбрать и загрузить JPEG' }).click();
    await (await chooser).setFiles('hikari/assets/design/work-01.jpg');
    await page.getByText('Файл загружен в закрытое хранилище.').first().waitFor({ timeout: 45000 });
    await shot(page, 'file-uploaded');
    console.log('PASS: JPEG chosen through browser file picker and uploaded');
    const rows = await request(`/rest/v1/hikari_wallpaper_submissions?author_id=eq.${userId}&select=id,status`, { token: auth });
    assert.equal(rows.status, 200); const work = JSON.parse(rows.data).find(w => w.status === 'draft'); assert.ok(work);
    const path = `${userId}/${work.id}/original.jpg`;
    const downloaded = await request(`/storage/v1/object/authenticated/hikari-wallpaper-drafts/${path}`, { token: auth, binary: true });
    assert.equal(downloaded.status, 200); assert.equal(digest(downloaded.data), digest(fs.readFileSync('hikari/assets/design/work-01.jpg')));
    console.log('PASS: uploaded bytes match original');
    const checkbox = page.getByRole('checkbox', { name: /Подтверждаю/ });
    await checkbox.click();
    await shot(page, 'rights-confirmed');
    await page.getByRole('button', { name: 'Отправить на проверку' }).click();
    await shot(page, 'submit-confirmation');
    await page.getByRole('button', { name: 'Отправить', exact: true }).click();
    await page.getByText('В закрытой очереди').waitFor({ timeout: 30000 });
    await shot(page, 'submitted');
    console.log('PASS: submitted from UI');
    await page.goto('http://127.0.0.1:4173/#/account', { waitUntil: 'networkidle', timeout: 90000 });
    await page.getByText('Профиль автора', { exact: true }).waitFor();
    await shot(page, 'account-before-logout');
    await page.getByRole('button', { name: 'Выйти', exact: true }).click();
    await page.getByRole('button', { name: 'Создать аккаунт' }).waitFor();
    await shot(page, 'signed-out');
    await page.reload({ waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Создать аккаунт' }).waitFor();
    await shot(page, 'signed-out-reloaded');
    console.log('PASS: sign out survives reload');

    const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await mobile.goto('http://127.0.0.1:4173/#/account', { waitUntil: 'networkidle', timeout: 90000 });
    await mobile.waitForTimeout(1500);
    await shot(mobile, 'mobile-account');
    for (const [name, value] of [['Электронная почта', emails[0]], ['Пароль', password]]) {
      await mobile.getByRole('textbox', { name }).click();
      await mobile.waitForTimeout(500);
      await mobile.keyboard.insertText(value);
      await shot(mobile, name == 'Пароль' ? 'mobile-password' : 'mobile-email');
    }
    await mobile.getByRole('button', { name: 'Войти', exact: true }).click();
    await mobile.getByText('Профиль автора', { exact: true }).waitFor({ timeout: 30000 });
    await shot(mobile, 'mobile-profile');
    await mobile.getByRole('button', { name: 'Открыть студию автора →' }).click();
    await mobile.getByText('В закрытой очереди').waitFor({ timeout: 30000 });
    await shot(mobile, 'mobile-studio');
    console.log('PASS: mobile login, profile and studio');
    await mobile.close();
  } catch (error) {
    console.error('Browser journey failed; sensitive input values are not logged.');
    throw error;
  } finally {
    await browser.close();
    const rows = await request(`/rest/v1/hikari_wallpaper_submissions?author_id=eq.${userId}&select=id,status`, { token: auth });
    if (rows.status === 200) {
      for (const work of JSON.parse(rows.data)) {
        if (work.status === 'draft') await request('/rest/v1/rpc/hikari_cancel_wallpaper_draft', { token: auth, method: 'POST', body: { p_id: work.id } });
        if (work.status === 'pending') await request('/rest/v1/rpc/hikari_review_wallpaper', { token: mod, method: 'POST', body: { p_id: work.id, p_decision: 'rejected', p_note: 'Browser test cleanup' } });
        const remove = await request('/storage/v1/object/hikari-wallpaper-drafts', { token: auth, method: 'DELETE', body: { prefixes: [`${userId}/${work.id}/original.jpg`] } });
        console.log(`Cleanup Storage HTTP ${remove.status}`);
      }
    }
  }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
