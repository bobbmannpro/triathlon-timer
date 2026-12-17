import { chromium } from 'playwright';
const out = process.argv[2];
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 390, height: 760 }, deviceScaleFactor: 2 });
const errs = []; p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
for (const v of ['live', 'full']) {
  await p.goto('http://localhost:8123/test.html?view=' + v);
  await p.waitForTimeout(9000);
  await p.screenshot({ path: `${out}/route-${v}.jpg`, type: 'jpeg', quality: 50 });
}
// satellite toggle on the full view
await p.getByText('Satellite').click(); await p.waitForTimeout(5000);
await p.screenshot({ path: `${out}/route-full-satellite.jpg`, type: 'jpeg', quality: 50 });
console.log('errors:', JSON.stringify(errs));
await b.close();
