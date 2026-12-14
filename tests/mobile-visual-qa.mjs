import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';

const website = process.env.WEBSITE_URL || 'http://127.0.0.1:4173';
const app = process.env.APP_URL || 'https://app.theboardgamecafe.co.uk';
const routes = [
  ['website-home', website + '/'],
  ['website-booking', website + '/booking.html'],
  ['website-menu', website + '/menu.html'],
  ['website-desserts', website + '/desserts-drinks-blackburn.html'],
  ['website-terms', website + '/terms.html'],
  ['app-home', app + '/#home'],
  ['app-reserve', app + '/#reserve'],
  ['app-menu', app + '/#order'],
  ['app-terms', app + '/booking-policy.html#table-use'],
];
const widths = [
  [320, 680], [375, 812], [390, 844], [430, 932],
];
const folder = 'mobile-visual-results';
await fs.mkdir(folder, {recursive: true});
const browser = await chromium.launch({headless:true});
const findings = [];
let failures = [];
for (const [width, height] of widths) {
  const context = await browser.newContext({viewport:{width,height},deviceScaleFactor:1,isMobile:true,hasTouch:true});
  const page = await context.newPage();
  for (const [name, url] of routes) {
    let item = {page:name,width,height,url};
    try {
      const response=await page.goto(url,{waitUntil:'domcontentloaded',timeout:45000});
      await page.waitForTimeout(900);
      item.http=response?.status() ?? null;
      item.metrics=await page.evaluate(() => {
        const d=document.documentElement;
        const visible = el => {let r=el.getBoundingClientRect();let cs=getComputedStyle(el);return r.width>0&&r.height>0&&cs.visibility!=='hidden'&&cs.display!=='none';};
        const controls=[...document.querySelectorAll('button, a.btn, a.button')].filter(visible);
        const tooSmall=controls.map(el=>({label:(el.textContent||el.getAttribute('aria-label')||'').trim().slice(0,32), w:Math.round(el.getBoundingClientRect().width), h:Math.round(el.getBoundingClientRect().height)})).filter(x=>x.h<44);
        return {innerWidth:window.innerWidth,scrollWidth:d.scrollWidth,buttonsBelow44:tooSmall.slice(0,10),heading:(document.querySelector('main h1')?.textContent||'').trim().slice(0,80),nav:!!document.querySelector('nav.mobile-app-nav, nav.tabs')};
      });
      item.overflow=item.metrics.scrollWidth>width+2;
      if(item.overflow)failures.push(name+' '+width+'px horizontal overflow: '+item.metrics.scrollWidth);
      if(item.http>=400)failures.push(name+' '+width+'px HTTP '+item.http);
      await page.screenshot({path:path.join(folder,name+'-'+width+'.png'),animations:'disabled'});
    } catch(e) { item.error=String(e); failures.push(name+' '+width+'px: '+String(e).slice(0,130)); }
    findings.push(item);
    console.log(JSON.stringify(item));
  }
  await context.close();
}
await browser.close();
await fs.writeFile(path.join(folder,'audit.json'),JSON.stringify({findings,failures},null,2));
if(failures.length){console.error('Mobile smoke issues:\n'+failures.join('\n'));process.exitCode=1;}
