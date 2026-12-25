const { chromium } = require('playwright');
const fs = require('fs');

const OUT = '/home/user/hassala/docs/screens';
fs.mkdirSync(OUT, { recursive: true });

function ymd(d) { return d.toISOString().slice(0, 10); }
const today = new Date();
const day = (n) => ymd(new Date(today.getTime() + n * 864e5));

const demo = {
  v: 1, lang: 'ar', theme: 'aurora', currency: 'DZD', pro: false, pin: '', sound: true, haptics: true,
  welcomed: true, active: 'g1',
  goals: [
    { id: 'g1', name: 'العمرة', emoji: '🕋', target: 450000, saved: 127500, deadline: day(240) },
    { id: 'g2', name: 'هاتف جديد', emoji: '📱', target: 90000, saved: 38000, deadline: day(120) },
    { id: 'g3', name: 'صندوق الطوارئ', emoji: '🛟', target: 200000, saved: 60000, deadline: day(300) }
  ],
  deposits: [],
  streak: { count: 12, best: 21, last: day(0) },
  ch: {
    w52: { joined: true, base: 100, marks: [true, true, true, true, true, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false] },
    ns: { joined: true, marks: [true, true, true, true, true, true, true, true, true, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false] },
    d100: { joined: false, marks: [] }
  }
};

// realistic deposits across the last 8 weeks
for (let w = 7; w >= 0; w--) {
  const n = 1 + (w % 3);
  for (let i = 0; i < n; i++) {
    const g = ['g1', 'g2', 'g3'][(w + i) % 3];
    demo.deposits.push({ id: 'd' + w + i, g, a: [500, 1000, 1500, 2000, 750][(w + i) % 5], d: day(-(w * 7 + i)), t: Date.now(), note: '' });
  }
}

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({
    viewport: { width: 412, height: 892 },
    deviceScaleFactor: 2,
    locale: 'ar-DZ'
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));

  await page.goto('http://127.0.0.1:8080/index.html', { waitUntil: 'networkidle' });
  // seed + reload
  await page.evaluate((d) => localStorage.setItem('hassala.state.v1', JSON.stringify(d)), demo);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(1600);

  const shot = async (name) => { await page.screenshot({ path: `${OUT}/${name}.png` }); console.log('shot', name); };

  await shot('home');

  for (const [sel, name] of [['.nav-item[data-screen="goals"]', 'goals'], ['.nav-item[data-screen="ch"]', 'challenges'], ['.nav-item[data-screen="stats"]', 'stats'], ['.icon-btn', 'settings']]) {
    await page.click(sel);
    await page.waitForTimeout(1500);
    await shot(name);
  }
  await page.click('.nav-item[data-screen="home"]');
  await page.waitForTimeout(600);

  // deposit sheet
  await page.click('.nav-item[data-screen="home"]');
  await page.waitForTimeout(700);
  await page.click('.fab');
  await page.waitForTimeout(900);
  await shot('deposit');
  await page.click('#sheet .sheet-close');
  await page.waitForTimeout(500);

  // goal sheet
  await page.click('.nav-item[data-screen="goals"]');
  await page.waitForTimeout(600);
  await page.click('#s-goals .card[data-action="openGoal"]');
  await page.waitForTimeout(900);
  await shot('goal-detail');
  await page.click('#sheet .sheet-close');

  // premium
  await page.click('.nav-item[data-screen="home"]');
  await page.waitForTimeout(500);
  await page.click('#s-home [data-action="premium"]');
  await page.waitForTimeout(800);
  await shot('premium');
  await page.click('#sheet .sheet-close');

  // quick add interaction (confetti moment)
  await page.click('.nav-item[data-screen="home"]');
  await page.waitForTimeout(400);
  await page.click('.chip[data-amount="500"]');
  await page.waitForTimeout(500);
  await shot('after-deposit');

  // english
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('hassala.state.v1')); s.lang = 'en'; localStorage.setItem('hassala.state.v1', JSON.stringify(s));
  });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  await shot('home-en');

  // day theme
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('hassala.state.v1')); s.theme = 'day'; s.lang = 'ar'; localStorage.setItem('hassala.state.v1', JSON.stringify(s));
  });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  await shot('home-day');

  console.log('\n=== ERRORS (' + errors.length + ') ===');
  errors.slice(0, 20).forEach(e => console.log(e));
  await browser.close();
})();
