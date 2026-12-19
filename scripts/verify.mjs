import { review } from './review.mjs';
import { smoke } from './smoke.mjs';
import { dev, preview } from 'astro';
import { categories, assertPerfectReport } from './lighthouse.mjs';
import puppeteer, { PUPPETEER_REVISIONS } from 'puppeteer-core';
import { Browser, install } from '@puppeteer/browsers';
import lighthouse from 'lighthouse';
import desktop from 'lighthouse/core/config/desktop-config.js';
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';

let chrome = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Google Chrome 2.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].find(path => path && existsSync(path));
const netlify = process.env.NETLIFY === 'true';
if (netlify && !chrome) {
  const browser = Browser.CHROMEHEADLESSSHELL;
  const installed = await install({
    browser, buildId: PUPPETEER_REVISIONS[browser], cacheDir: '.audit/browsers',
  });
  chrome = installed.executablePath;
}
const options = { server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' };
const output = '.audit';
const summary = [];
const about = '?layout=panorama&palette=apricot&typography=public&mode=light&preview=open#aboutme';
const devices = {
  mobile: undefined, // Lighthouse's default mobile preset
  desktop,
  '1440x1209': {
    ...desktop,
    settings: {
      ...desktop.settings,
      screenEmulation: {...desktop.settings.screenEmulation, width:1440, height:1209},
    },
  },
};

async function audit(browser, base, name, query, profiles = ['mobile', 'desktop']) {
  const url = base + query;
  for (const profile of profiles) {
    const id = name + '-' + profile;
    const page = await browser.newPage();
    try {
      const {lhr, report} = await lighthouse(url, {
        logLevel:'error', output:'html', onlyCategories:categories,
      }, devices[profile], page);
      await writeFile(output+'/'+id+'.html', report);
      const scores = Object.fromEntries(categories.map(key => {
        const score = lhr.categories?.[key]?.score;
        return [key, typeof score === 'number' ? score * 100 : null];
      }));
      const lcp = lhr.audits?.['largest-contentful-paint']?.displayValue;
      console.log(id, ...Object.values(scores), 'LCP', lcp);
      summary.push({id, query, testedAt:lhr.fetchTime, scores, lcp});
      try {
        assertPerfectReport(lhr, url);
      } catch (error) {
        await writeFile(output+'/'+id+'.json', JSON.stringify(lhr));
        throw new Error(id + ' — ' + error.message + '. See ' + output + '/' + id + '.html', {cause:error});
      }
    } finally {
      await page.close();
    }
  }
}

await mkdir(output, {recursive:true});
await writeFile(output+'/scores.json', '[]\n');
const browser = await puppeteer.launch({
  ...(chrome ? {executablePath:chrome} : {channel:'chrome'}),
  headless:true,
  args:['--no-first-run', '--disable-background-networking',
    // The isolated Netlify Linux builder doesn't provide a Chrome sandbox.
    ...(netlify && process.platform === 'linux' ? ['--no-sandbox', '--disable-dev-shm-usage'] : [])],
});
try {
  console.log('Testing ' + await browser.version());
  // Use a separate loopback port so verification never depends on a running editor session.
  const local = await dev(options);
  try {
    await audit(browser, 'http://127.0.0.1:'+local.address.port+'/', 'dev-about', about, Object.keys(devices));
  } finally {
    await local.stop();
  }

  const server = await preview(options);
  try {
    const base = 'http://127.0.0.1:' + server.port + '/';
    await smoke(browser, base, output);
    await review(browser);
    await audit(browser, base, 'about', about, Object.keys(devices));
    for (const [name, path] of [['home',''], ['contact','contact/']]) {
      await audit(browser, base, name, path+'?mode=light');
      await audit(browser, base, name+'-dark', path+'?mode=dark');
    }
  } finally {
    await server.stop();
  }
} finally {
  await browser.close();
  await writeFile(output+'/scores.json', JSON.stringify(summary,null,2)+'\n');
}
