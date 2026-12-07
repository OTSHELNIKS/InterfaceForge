// One disposable registration attempt to a non-routable documentation address.
const { randomBytes } = require('node:crypto');
(async () => {
  const email = `hikari-reg-${randomBytes(12).toString('hex')}@example.com`;
  const password = randomBytes(32).toString('base64url');
  const response = await fetch('https://tscnzofjqmkserxjyrut.supabase.co/auth/v1/signup?redirect_to=https%3A%2F%2Fotshelniks.github.io%2FInterfaceForge%2F', {
    method: 'POST',
    headers: { apikey: 'sb_publishable_0631XUxOtlcgb-cBwqwrhw_D5VBGhW9', 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const result = await response.json();
  console.log(JSON.stringify({ status: response.status, errorCode: result.error_code ?? null, message: result.msg ?? result.message ?? null, email, userId: result.user?.id ?? result.id ?? null }));
})().catch(err => { console.error(err.message); process.exitCode = 1; });
