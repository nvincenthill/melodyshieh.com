import assert from 'node:assert/strict';
import { email, linkedin } from '../src/data/profile.ts';

export async function smoke(browser, base, output) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (response.status() >= 400) errors.push(response.status() + ' ' + response.url());
  });
  const resize = width => page.setViewport({width, height:width === 390 ? 844 : 940});
  const click = selector => page.click(selector);
  const navigate = selector => Promise.all([page.waitForNavigation(),click(selector)]);
  const state = () => page.evaluate(()=>({...document.documentElement.dataset}));
  const expected = {layout:'panorama',palette:'apricot',typography:'public',mode:'light',js:'true'};
  async function checkPage(route,mode) {
    assert.deepEqual(await state(),{...expected,mode});
    assert.equal(await page.$('.preview, [data-setting], #show, #hide'),null);
    assert.equal(await page.$eval('#night',el=>el.getAttribute('aria-pressed')),String(mode==='dark'));
    for (const width of [320,390,760,768,860,1024,1440]) {
      await resize(width);
      // Resizing across a <picture> breakpoint cancels the previous source's
      // decode. Load at the final viewport so we always check the selected file.
      await page.reload({waitUntil:'load'});
      assert.equal((await state()).mode, mode);
      const issues = await page.evaluate(async isContact => {
        await document.fonts.ready;
        for (const image of document.images) {
          try {
            await image.decode();
          } catch (error) {
            throw new Error(`Cannot decode ${image.currentSrc || image.src} at ${innerWidth}px: ${error.message}`);
          }
        }
        const rect = selector => document.querySelector(selector).getBoundingClientRect();
        const issues = [];
        if (document.documentElement.scrollWidth > innerWidth + 1) issues.push('horizontal scrolling');
        const targets = ['.intro','h1 em','.header-actions','#night','.contact'];
        if (isContact) targets.push('address a','address a:last-child','.portrait img');
        else {
          const photoUrl = document.querySelector('.about-photo img').currentSrc;
          if (photoUrl.includes('melody-wide-') !== (innerWidth <= 760)) issues.push('wrong About portrait');
          targets.push('.links','.primary','.project','footer h2 a','.bay-scene','#about-title','.about-photo','.bio');
          const heading=rect('#about-title'), photo=rect('.about-photo'), bio=rect('.bio');
          if(innerWidth>760) {
            if(Math.abs(heading.left-bio.left)>1 || photo.right>=bio.left || bio.top-heading.bottom>40)
              issues.push('About heading and bio disconnected');
            if(Math.abs((photo.top+photo.bottom)-(heading.top+bio.bottom))>4)
              issues.push('About columns unbalanced');
          } else if (heading.bottom>photo.top || photo.bottom>bio.top) {
            issues.push('About section overlapping');
          }
        }
        for(const selector of targets) {
          const box=rect(selector);
          if (box.left < -1 || box.right > innerWidth+1 || !box.width) issues.push(selector+' outside viewport');
        }
        const title=rect('h1'), text=rect('.statement');
        if (Math.min(title.bottom,text.bottom)>Math.max(title.top,text.top)+1 &&
            Math.min(title.right,text.right)>Math.max(title.left,text.left)+1) issues.push('overlapping intro');
        for(const selector of ['h1','body','header','.contact']) {
          if (!getComputedStyle(document.querySelector(selector)).fontFamily.includes('Public Sans')) issues.push('wrong font on '+selector);
        }
        const root = document.documentElement;
        const bg = root.dataset.mode === 'dark' ? '#21161f' : '#fffaf4';
        if (getComputedStyle(root).getPropertyValue('--bg').trim() !== bg) issues.push('wrong background');
        return issues;
      },route==='contact');
      errors.push(...issues.map(issue=>route+' '+width+' '+issue));
      if(width===390 || width===1440) {
        await page.screenshot({path:output+'/'+route+'-'+mode+'-'+width+'.jpg',quality:92,fullPage:true});
      }
      if (route==='home' && [390,760,768,1440].includes(width)) {
        const clip=await page.$eval('#aboutme',async el=>{
          el.scrollIntoView({behavior:'instant'});
          // Allow the decoded portrait to be painted before capturing the section.
          await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
          const rect=el.getBoundingClientRect();
          return {x:0,y:rect.top+scrollY,width:innerWidth,height:rect.height};
        });
        await page.screenshot({path:output+'/about-'+mode+'-'+width+'.jpg',clip,quality:92,captureBeyondViewport:true});
        await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
      }
    }
  }
  await page.emulateMediaFeatures([{name:'prefers-color-scheme',value:'light'},{name:'prefers-reduced-motion',value:'reduce'}]);
  await resize(1440);
  await page.goto(base);
  const links = await page.$$eval('a[href*=".pdf"]', anchors => Array.from(new Set(anchors.map(a => a.href))));
  assert.equal(links.length, 5, 'Expected the resume and four project files');
  for (const url of links) {
    const response = await fetch(url, { method:'HEAD' });
    assert.ok(response.ok && response.headers.get('content-type')?.includes('application/pdf'), url);
  }
  await checkPage('home','light');
  assert.notEqual(await page.$eval('.panorama',el=>getComputedStyle(el).position),'sticky','Skip the zoom with reduced motion');
  await click('#night');
  assert.equal(await page.$eval('.bay-scene',el=>el.getAnimations({subtree:true}).length),0,'Respect reduced motion');
  assert.equal(await page.$eval('.bay-dusk',el=>getComputedStyle(el).opacity),'1');
  await page.reload();
  await checkPage('home','dark');
  await navigate('.contact');
  assert.equal(new URL(page.url()).pathname,'/contact/');
  assert.equal(await page.$eval('address a',el=>el.href),'mailto:'+email);
  assert.equal(await page.$eval('address a:last-child',el=>el.href),linkedin);
  await checkPage('contact','dark');
  await click('#night');
  await checkPage('contact','light');
  await navigate('.contact');
  assert.deepEqual(await state(),expected);

  // Links circulated during design review must also use the final design.
  for(const route of ['', 'contact/']){
    await page.goto(base+route+'?preview=open&layout=portrait&palette=cobalt&typography=manrope');
    assert.deepEqual(await state(),expected);
    assert.equal(await page.$('.preview'),null);
  }
  await resize(390);
  await click('#menu');
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(()=>document.activeElement.id),'menu');
  await click('#menu');
  await navigate('nav a[href*="#recommendations"]');
  assert.equal((await state()).mode,'light');
  await page.waitForFunction(()=>location.hash==='#recommendations');
  await page.evaluate(()=>document.querySelector('.quotes').scrollIntoView({behavior:'instant'}));
  const current = '.slides figure:not([hidden])';
  for (const name of ['Riya Shirur','Clare Kang','Yusheng Xia','Bill Gibson','Vincent K.']) {
    assert.equal(await page.$eval(current+' b', el=>el.textContent),name);
    await click(current+' summary');
    const quote = await page.$eval(current+' details[open] p:last-child', el=>el.innerText);
    assert.ok(quote.length > 300, 'Missing recommendation for '+name);
    await click('.quote-nav button:last-child');
  }
  await click('.quote-nav button:first-child');
  assert.equal(await page.$eval(current+' b',el=>el.textContent),'Vincent K.');
  await resize(320);
  await page.goto(base);
  const overflow = await page.evaluate(async () => {
    document.documentElement.style.fontSize = '32px';
    await document.fonts.ready;
    const width = document.documentElement.scrollWidth;
    document.documentElement.style.removeProperty('font-size');
    return width - innerWidth;
  });
  assert.ok(overflow<=1, 'Horizontal overflow with enlarged text: '+overflow);
  await click('#night');
  assert.equal((await state()).mode,'dark');
  await navigate('.contact');
  assert.equal((await state()).mode,'dark');
  await page.emulateMediaFeatures([{name:'prefers-color-scheme',value:'dark'}]);
  await page.goto(base);
  assert.equal((await state()).mode,'dark');
  await page.close();
  assert.deepEqual(errors,[]);
  console.log('Verified Bay Light, Public Sans, Apricot, both themes, seven widths, legacy links, contact, PDFs, mobile menu and recommendations.');
}
