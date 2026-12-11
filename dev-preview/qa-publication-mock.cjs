// UI-only Chromium audit. All Supabase responses are fixtures, not real publications.
const {chromium} = require('/tmp/hikari-qa/node_modules/playwright');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const id = '11111111-1111-4111-8111-111111111111';
const author = '22222222-2222-4222-8222-222222222222';
const mod = '33333333-3333-4333-8333-333333333333';
const image = fs.readFileSync('hikari/assets/wallpaper-previews/akane-no-sora_l.jpg');
const row = {id,author_id:author,title:'Тестовая сакура',description:'Демонстрационная работа для проверки интерфейса',width:1920,height:1080,published_at:'2026-12-01T00:00:00Z',hikari_creator_profiles:{handle:'test_author',display_name:'Тестовый автор'}};
const headers = {'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Allow-Headers':'*'};
(async () => {
 const browser = await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 let ready = true, number = 0;
 const page = await browser.newPage({viewport:{width:1223,height:900},deviceScaleFactor:1,acceptDownloads:true});
 page.on('console', m => { if (m.type() === 'error') console.log('Browser error:', m.text()); });
 page.on('pageerror', e => console.log('Page error:', e.message));
 await page.route('https://tscnzofjqmkserxjyrut.supabase.co/**', async route => {
   const req=route.request(), u=new URL(req.url()), path=u.pathname;
   console.log('Fixture request:', req.method(), path);
   const fulfill=(data, status=200) => route.fulfill({status,headers,contentType:'application/json',body:JSON.stringify(data)});
   if (req.method()==='OPTIONS') return route.fulfill({status:204,headers});
   if (path.endsWith('/auth/v1/user')) return fulfill({id:mod,aud:'authenticated',role:'authenticated',email:'test@example.test',created_at:'2026-01-01T00:00:00Z',app_metadata:{},user_metadata:{}});
   if (path.endsWith('/functions/v1/hikari-public-image')) return route.fulfill({status:200,headers:{...headers, ...(u.searchParams.get('variant') === 'wallpaper' ? {'Content-Disposition':'attachment; filename=fixture.jpg'} : {})},contentType:'image/jpeg',body:image});
   if (path.endsWith('/functions/v1/hikari-publish-wallpaper')) {ready=false; return fulfill({ok:true});}
   if (path.endsWith('/rest/v1/rpc/hikari_is_moderator')) return fulfill(true);
   if (path.endsWith('/rest/v1/rpc/hikari_publication_queue')) return fulfill(ready ? [{id,author_id:author,title:'Ожидает публикации',description:'',handle:'test_author',display_name:'Тестовый автор',submitted_at:'2026-12-01T00:00:00Z'}] : []);
   if (path.endsWith('/rest/v1/hikari_wallpaper_submissions')) return fulfill([]);
   if (path.endsWith('/rest/v1/hikari_wallpaper_publications')) return fulfill(req.headers().accept?.includes('application/vnd.pgrst.object') ? row : [row]);
   if (path.endsWith('/rest/v1/hikari_creator_profiles')) return fulfill({user_id:author,handle:'test_author',display_name:'Тестовый автор',bio:'Тестовый профиль.'});
   throw Error(`Unexpected request: ${path}`);
 });
 fs.mkdirSync('design/qa/publication-mock',{recursive:true});
 async function shot(name) {await page.waitForTimeout(500); await page.screenshot({path:`design/qa/publication-mock/${String(++number).padStart(2,'0')}-${name}.jpg`,type:'jpeg',quality:80});}
 async function route(path) {await page.goto(`http://127.0.0.1:4173/#${path}`,{waitUntil:'networkidle',timeout:90000}); await page.waitForTimeout(1200);}
 try {
   await route('/wallpapers');
   console.log('Catalog accessibility tree:', await page.locator('body').ariaSnapshot());
   await shot('catalog-initial');
   await page.getByRole('button',{name:/Тестовая сакура/}).waitFor({timeout:20000}); await shot('catalog');
   await page.getByRole('button',{name:/Тестовая сакура/}).click(); await page.getByText('Демонстрационная работа для проверки интерфейса').waitFor(); await shot('detail');
   const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button',{name:'Скачать обои'}).click()]);
   assert.deepEqual(fs.readFileSync(await download.path()), image, 'downloaded fixture bytes differ'); await shot('download-fixture');
   await page.getByRole('button',{name:'Тестовый автор · @test_author'}).click(); await page.getByText('Тестовый профиль.').waitFor(); await shot('profile');
   const jwt = [Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url'),Buffer.from(JSON.stringify({sub:mod,exp:Math.floor(Date.now()/1000)+3600,role:'authenticated'})).toString('base64url'),'fixture'].join('.');
   const fragment=new URLSearchParams({access_token:jwt,refresh_token:'fixture-refresh',expires_in:'3600',token_type:'bearer',type:'signup'});
   await page.goto(`http://127.0.0.1:4173/?fixture=moderator#${fragment}`,{waitUntil:'networkidle',timeout:90000}); await page.waitForTimeout(1400);
   await page.getByText('Модерация →').click(); await page.getByText('Ожидает публикации',{exact:true}).waitFor({timeout:20000}); await shot('moderation');
   await page.getByText('Опубликовать работу',{exact:true}).click(); await page.getByText('Опубликовать работу?').waitFor(); await shot('confirm');
   await page.getByRole('button',{name:'Опубликовать',exact:true}).click(); await page.getByText('Работа опубликована.').waitFor(); await shot('published-fixture');
   await page.setViewportSize({width:390,height:844}); await route('/wallpapers'); await page.getByRole('button',{name:/Тестовая сакура/}).waitFor(); await shot('mobile-catalog');
   await page.getByRole('button',{name:/Тестовая сакура/}).click(); await page.getByText('Демонстрационная работа для проверки интерфейса').waitFor(); await shot('mobile-detail');
   await page.getByRole('button',{name:'Тестовый автор · @test_author'}).click(); await page.getByText('Тестовый профиль.').waitFor(); await shot('mobile-profile');
   await route('/moderation'); await page.getByText('Нет предварительно одобренных работ.').waitFor(); await shot('mobile-moderation');
   assert.equal(ready,false); console.log('Mock UI screenshot journey passed:', number);
 } finally {await browser.close();}
})().catch(e => {console.error(e); process.exit(1);});
