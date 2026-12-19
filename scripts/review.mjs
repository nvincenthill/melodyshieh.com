// Bundle a review copy that works in a desktop browser with no local server.
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export async function review(browser) {
  const encode = async path => (await readFile('dist' + decodeURIComponent(path))).toString('base64');
  let html = await readFile('dist/index.html','utf8');
  const contact = await readFile('dist/contact/index.html','utf8');
  // The two routes ship their own styles. Include both in the standalone file.
  const contactStyles = contact.match(/<style>[\s\S]*?<\/style>/g);
  assert.ok(contactStyles);
  html = html.replace('<head>', () => '<head>'+contactStyles.join(''));
  for (const path of new Set(html.match(/\/_astro\/[\w.-]+\.woff2/g))) {
    html = html.replaceAll(path,'data:font/woff2;base64,'+await encode(path));
  }
  html = html.replace('href="/favicon.svg"', 'href="data:image/svg+xml;base64,'+await encode('/favicon.svg')+'"');
  html = html.replace(/<source\b[^>]*>/g, '').replace(/ srcset="[^"]*" sizes="[^"]*"/g, '');
  for (const [,path] of html.matchAll(/src="(\/images\/[\w.-]+\.avif)"/g)) {
    html = html.replace(path, 'data:image/avif;base64,'+await encode(path));
  }
  const contactPanel = contact.match(/<div class="hero shell">([\s\S]*?<\/figure>)/)?.[1]
    .replace(/ srcset="[^"]*" sizes="[^"]*"/g, '')
    .replace('src="/images/melody-860.avif"', 'src="data:image/avif;base64,'+await encode('/images/melody-1100.avif')+'"');
  assert.ok(contactPanel);
  const files = {};
  for (const [,path] of html.matchAll(/href="(\/assets\/pdf\/[^"]+\.pdf)"/g)) {
    files[path] ??= await encode(path);
  }
  assert.equal(Object.keys(files).length,5);
  const inline = `<script>
    const files = ${JSON.stringify(files)};
    const urls = new Map();
    for (const link of document.querySelectorAll('a[href^="/assets/pdf/"]')) {
      const path = link.getAttribute('href');
      if (!urls.has(path)) {
        const bytes = Uint8Array.from(atob(files[path]), char=>char.charCodeAt(0));
        urls.set(path, URL.createObjectURL(new Blob([bytes], {type:'application/pdf'})));
      }
      link.href = urls.get(path);
    }
    // Use the built contact page in the single-file preview, sharing its header.
    const hero = document.querySelector('.hero');
    const homePanel = [...hero.children];
    const contactLink = document.querySelector('header .contact');
    const linkContent = contactLink.innerHTML;
    const homeTitle = document.title;
    function showPage() {
      const onContact = location.hash === '#contact-me';
      if (hero.parentElement.classList.toggle('is-contact',onContact)) {
        hero.innerHTML = ${JSON.stringify(contactPanel)};
      } else {
        hero.replaceChildren(...homePanel);
      }
      document.title = onContact ? 'Contact Melody Shieh' : homeTitle;
      contactLink.href = onContact ? '#home' : '#contact-me';
      contactLink.innerHTML = onContact ? 'Back home' : linkContent;
      for (const section of document.querySelectorAll('main > :not(.approach), .impact, #aboutme')) section.hidden = onContact;
      document.querySelector('.skip').href = onContact ? '#contact-me' : '#aboutme';
      if (onContact) window.scrollTo(0,0);
      else if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
    }
    addEventListener('hashchange',showPage);
    document.addEventListener('DOMContentLoaded',showPage);
  </script>`;
  const licenses = await readFile('dist/font-licenses.txt','utf8');
  html = html.replace('</body>', () => inline+'<!--\n'+licenses+'\n--></body>');
  await mkdir('review',{recursive:true});
  const target = resolve('review/Melody-Shieh.html');
  await writeFile(target,html);

  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setOfflineMode(true);
  await page.goto(pathToFileURL(target).href);
  await page.waitForSelector('.bay-scene',{visible:true});
  const before = await page.$eval('#night', el=>el.getAttribute('aria-pressed'));
  await page.click('#night');
  await page.click('.contact');
  await page.waitForSelector('address a[href^="mailto:"]');
  assert.equal(await page.$eval('.portrait img',async el=>{ await el.decode(); return el.naturalWidth; }),1100);
  await page.click('.contact');
  await page.waitForSelector('.bay-scene',{visible:true});
  const result = await page.evaluate(async () => {
    await document.fonts.ready;
    return [
      document.documentElement.dataset.layout,
      document.querySelector('#night').getAttribute('aria-pressed'),
      document.fonts.check('20px "Public Sans"'),
      new Set([...document.querySelectorAll('a[href^="blob:"]')].map(a=>a.href)).size,
    ];
  });
  await page.close();
  assert.deepEqual(errors,[]);
  assert.deepEqual(result,['panorama',String(before!=='true'),true,5]);
  console.log('Verified offline review copy:',target);
}
