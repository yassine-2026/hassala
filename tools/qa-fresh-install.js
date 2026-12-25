const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 412, height: 892 }, deviceScaleFactor: 2 });
  const errs = [];
  p.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
  await p.goto('http://127.0.0.1:8080/index.html', { waitUntil: 'networkidle' });
  await p.evaluate(() => localStorage.clear());
  await p.reload({ waitUntil: 'networkidle' });
  await p.waitForTimeout(1200);
  await p.screenshot({ path: '/home/user/hassala/docs/screens/onboarding.png' });
  // step through welcome
  await p.click('#wNext'); await p.waitForTimeout(500);
  await p.click('#wNext'); await p.waitForTimeout(500);
  await p.click('#wNext'); await p.waitForTimeout(1400);   // finish -> opens goal sheet
  await p.screenshot({ path: '/home/user/hassala/docs/screens/new-goal.png' });
  await p.fill('#gName', 'أول هدف');
  await p.fill('#gTarget', '50000');
  await p.click('[data-action="saveGoal"]');
  await p.waitForTimeout(1200);
  await p.screenshot({ path: '/home/user/hassala/docs/screens/first-run-home.png' });
  // deposit flow
  await p.click('.fab'); await p.waitForTimeout(700);
  await p.fill('#depAmt', '2500');
  await p.click('[data-action="doDeposit"]'); await p.waitForTimeout(1500);
  const amt = await p.$eval('#heroAmt', n => n.textContent);
  await p.screenshot({ path: '/home/user/hassala/docs/screens/first-run-deposit.png' });
  // share card generation test
  const card = await p.evaluate(async () => {
    return await new Promise(res => {
      const b = document.createElement('canvas'); // just verify fonts ready
      document.fonts.ready.then(() => res('fonts-ok'));
      setTimeout(() => res('timeout'), 3000);
    });
  });
  console.log('hero amount after deposit:', amt, '| fonts:', card);
  console.log('ERRORS:', errs.length, errs.slice(0, 5).join(' | '));
  await b.close();
})();
