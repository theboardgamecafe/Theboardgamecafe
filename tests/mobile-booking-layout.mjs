import { chromium, webkit } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';

const origin = process.env.WEBSITE_URL || 'https://127.0.0.1:4173';
const widths = [320, 360, 375, 390, 414, 430, 440, 480, 600, 700, 768];
const pages = [
  ['homepage', '/#book'],
  ['booking', '/booking.html'],
];
const output = 'mobile-booking-screenshots';
await fs.mkdir(output, { recursive: true });
const results = [];
const errors = [];
const rect = (r) => r ? { x: Math.round(r.x), y: Math.round(r.y), right: Math.round(r.right), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height) } : null;

for (const [engine, browserType] of [['chromium', chromium], ['webkit', webkit]]) {
  const browser = await browserType.launch({ headless: true });
  for (const width of widths) {
    const context = await browser.newContext({
      viewport: { width, height: 852 },
      screen: { width, height: 852 },
      deviceScaleFactor: 2,
      hasTouch: true,
      isMobile: true,
      ignoreHTTPSErrors: true,
      locale: 'en-GB',
      timezoneId: 'Europe/London',
    });
    const page = await context.newPage();
    for (const [name, url] of pages) {
      const item = { engine, width, page: name };
      try {
        await page.goto(origin + url, { waitUntil: 'domcontentloaded', timeout: 45000 });
        await page.locator('#booking-visit-details').waitFor({ state: 'visible' });
        // WebKit upgrades HTTP resources under the production CSP. Serve the
        // fixture over HTTPS and explicitly wait for real CSS, never screenshot
        // an unstyled document as if it were Safari's actual layout.
        await page.waitForFunction(() => {
          const grid = document.querySelector('.booking-visit-grid');
          return grid && getComputedStyle(grid).display === 'grid' &&
            [...document.styleSheets].some(sheet => sheet.href?.includes('/booking.css'));
        }, null, {timeout: 20000});
        await page.evaluate(async () => { await document.fonts.ready; });
        // Consent has its own UI; dismiss it so the booking controls can be
        // inspected unobstructed at their true on-screen positions.
        const reject = page.getByRole('button', { name: /^Decline$/ });
        if (await reject.count() && await reject.first().isVisible()) {
          await reject.first().click();
        }
        await page.waitForTimeout(350);
        item.layout = await page.evaluate(() => {
          const grid = document.querySelector('.booking-visit-grid');
          const form = document.querySelector('.booking-planner');
          const visible = (el) => el && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden';
          const fields = [...grid.querySelectorAll(':scope > .field')].filter(visible).map(el => {
            const c = el.querySelector('.booking-activities') || el.querySelector('input:not([type="hidden"]), select');
            const label = el.querySelector('label');
            const r = el.getBoundingClientRect();
            const cr = c?.getBoundingClientRect();
            const lr = label?.getBoundingClientRect();
            return {
              label: (label?.textContent || '').trim(),
              field: { x:r.x, y:r.y, right:r.right, bottom:r.bottom, width:r.width, height:r.height },
              control: cr ? { x:cr.x, y:cr.y, right:cr.right, bottom:cr.bottom, width:cr.width, height:cr.height } : null,
              labelRect: lr ? { x:lr.x, y:lr.y, right:lr.right, bottom:lr.bottom, width:lr.width, height:lr.height } : null
            };
          });
          const overlap = (a,b) => a && b && Math.min(a.right,b.right)-Math.max(a.x,b.x)>2 && Math.min(a.bottom,b.bottom)-Math.max(a.y,b.y)>2;
          const collisions = [];
          for(let i=0;i<fields.length;i++){
            const f=fields[i];
            if(f.control && (f.control.x<f.field.x-2 || f.control.right>f.field.right+2)) collisions.push(f.label+' control escapes own field');
            if(f.control && (f.control.x<form.getBoundingClientRect().x-2 || f.control.right>form.getBoundingClientRect().right+2)) collisions.push(f.label+' escapes booking card');
            for(let j=i+1;j<fields.length;j++){
              if(overlap(f.control,fields[j].control))collisions.push(f.label+' overlaps '+fields[j].label);
              if(overlap(f.field,fields[j].field))collisions.push(f.label+' field overlaps '+fields[j].label);
            }
          }
          return {
            columns: getComputedStyle(grid).gridTemplateColumns,
            columnsCount: getComputedStyle(grid).gridTemplateColumns.split(' ').length,
            gridWidth: grid.getBoundingClientRect().width,
            documentWidth: document.documentElement.scrollWidth,
            viewportWidth: innerWidth,
            fields,
            collisions,
            overflowCandidates: [...document.body.querySelectorAll('*')]
              .map(el => ({el, r:el.getBoundingClientRect()}))
              .filter(({el,r}) => r.width>0 && r.right > innerWidth+2 && getComputedStyle(el).position !== 'fixed')
              .sort((a,b) => b.r.right-a.r.right)
              .slice(0,12)
              .map(({el,r}) => ({tag:el.tagName,id:el.id,cls:String(el.className?.baseVal??el.className??'').slice(0,70),right:Math.round(r.right),width:Math.round(r.width)})),
          };
        });
        if (width <= 700 && item.layout.columnsCount !== 1) errors.push(engine + '/' + width + '/' + name + ': mobile booking must be one column; got ' + item.layout.columns);
        if (item.layout.collisions.length) errors.push(engine + '/' + width + '/' + name + ': ' + item.layout.collisions.join('; '));
        if (item.layout.documentWidth > width + 2) errors.push(engine + '/' + width + '/' + name + ': horizontal overflow '+item.layout.documentWidth+'px; candidates '+JSON.stringify(item.layout.overflowCandidates.slice(0,4)));
        await page.locator('#booking-visit-details').scrollIntoViewIfNeeded();
        if ([320,390,440,700,768].includes(width)) {
          await page.screenshot({ path:path.join(output,engine+'-'+name+'-'+width+'-viewport.png'), animations:'disabled' });
        }
        await page.locator('#booking-visit-details').screenshot({ path:path.join(output,engine+'-'+name+'-'+width+'-fields.png'), animations:'disabled', timeout:30000 });
        await page.locator('#booking-date').fill('2026-12-18');
        await page.waitForTimeout(300);
        // Capture active date & dependent controls as a second-state screenshot.
        await page.locator('#booking-visit-details').screenshot({ path:path.join(output,engine+'-'+name+'-'+width+'-date-picked.png'), animations:'disabled', timeout:30000 });
      } catch (error) {
        item.error=String(error);
        errors.push(engine+'/'+width+'/'+name+': '+String(error).slice(0,250));
      }
      results.push(item);
      console.log(JSON.stringify({engine,width,page:name,columns:item.layout?.columns,collisions:item.layout?.collisions,error:item.error}));
    }
    await context.close();
  }
  await browser.close();
}
await fs.writeFile(path.join(output, 'report.json'), JSON.stringify({results,errors},null,2));
if(errors.length){console.error('Mobile booking regression failures ('+errors.length+'):\n'+errors.join('\n'));process.exitCode=1;}
