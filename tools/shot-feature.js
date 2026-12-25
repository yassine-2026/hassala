const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1024, height: 500 }, deviceScaleFactor: 1 });
  await p.goto('file:///home/user/store_html/feature.html');
  await p.waitForTimeout(900);
  await p.screenshot({ path: '/home/user/hassala/docs/store/feature-1024x500.png' });
  await b.close();
  console.log('feature shot done');
})();
