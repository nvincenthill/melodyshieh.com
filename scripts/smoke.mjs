import assert from 'node:assert/strict';
import sharp from 'sharp';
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
  assert.equal(links.length, 5, 'Expected the résumé and four project files');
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
  await checkBayMotion(page,base,output);
  await page.close();
  assert.deepEqual(errors,[]);
  console.log('Verified Bay Light, Public Sans, Apricot, both themes, seven widths, legacy links, contact, PDFs, mobile menu and recommendations.');
}

// Exercise the real switch under normal motion, then measure an uninterrupted
// transition. Frame rates are reported, not asserted on a shared test machine.
async function checkBayMotion(page,base,output) {
  await page.emulateMediaFeatures([
    {name:'prefers-color-scheme',value:'light'},
    {name:'prefers-reduced-motion',value:'no-preference'},
  ]);
  await page.setViewport({width:1440,height:900});
  for (const direction of ['sunset','sunrise']) {
    const mode = direction === 'sunset' ? 'light' : 'dark';
    await page.goto(base+'?mode='+mode);
    const result = await page.evaluate(async()=>{
      const scene = document.querySelector('.bay-scene');
      const toggle = document.querySelector('#night');
      const frame = () => new Promise(resolve=>requestAnimationFrame(resolve));
      // Chrome needs a painted starting style before a change can transition.
      await document.fonts.ready;
      await frame();
      const start = getComputedStyle(scene.querySelector('.bay-dusk')).opacity;
      await frame();
      toggle.click();
      await frame();
      // getAnimations() only includes transitions still running at this instant.
      // Check the applied property and a positive duration on each moving part.
      const transition = selector => {
        const style = getComputedStyle(scene.querySelector(selector));
        return parseFloat(style.transitionDuration) > 0 ? style.transitionProperty : 'none';
      };
      const properties = ['.bay-dusk','.bay-sun','.bay-moon'].map(transition);
      // Keep the page background and sky in sync while sampling the fade.
      const all = document.getAnimations();
      all.forEach(animation=>animation.pause());
      await Promise.all(all.map(animation=>animation.ready));
      return {
        start, mode:document.documentElement.dataset.mode,
        reduced:matchMedia('(prefers-reduced-motion: reduce)').matches,
        properties,
      };
    });
    assert.deepEqual(result, {
      start:mode === 'light' ? '0' : '1', mode:mode === 'light' ? 'dark' : 'light',
      reduced:false, properties:['opacity','transform','transform'],
    }, direction+' must animate from a rendered '+mode+' scene');
    const skyTop = await page.$eval('.bay-scene',el=>Math.round(el.getBoundingClientRect().top));
    const positions = [];
    for(const time of [0,320,540,720,1200]) {
      const inSync = await page.evaluate(async time=>{
        document.getAnimations().forEach(a=>a.currentTime=time);
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        return getComputedStyle(document.querySelector('.place')).color === getComputedStyle(document.querySelector('.role')).color;
      },time);
      assert.ok(inSync,'Location and role colors differ at '+direction+' '+time+'ms');
      positions.push(await page.$$eval('.gull',birds=>birds.map(b=>b.getBoundingClientRect().top)));
      const frame = await page.screenshot();
      await sharp(frame).jpeg({quality:90}).toFile(output+'/'+direction+'-'+time+'.jpg');
      const strip = await sharp(frame).extract({left:64,top:skyTop-2,width:1,height:5}).removeAlpha().raw().toBuffer();
      assert.ok(strip.every((v,i)=>Math.abs(v-strip[i%3])<=4),'Hard edge above the bridge at '+direction+' '+time+'ms');
    }
    assert.equal(positions[0].length,3);
    for (const [i, start] of positions[0].entries()) {
      const end = positions.at(-1)[i];
      const mid = positions[direction==='sunset'?1:3][i];
      assert.ok(direction==='sunset' ? start < mid && mid < end : end < mid && mid < start,
        'Gull '+i+' should move through the sky at '+direction);
    }
    await page.evaluate(()=>document.getAnimations().forEach(a=>a.finish()));
    const end = await page.$eval('.bay-dusk', el=>getComputedStyle(el).opacity);
    assert.equal(end,mode === 'light' ? '1' : '0',direction+' must reach the opposite scene');
  }
  for(const width of [390,1440]){
    await page.setViewport({width,height:width===390?844:900,deviceScaleFactor:width===390?2:1});
    await page.goto(base+'?mode=light');
    // Start on the first stable frame after the initial font and image layout.
    await page.evaluate(async()=>{
      await Promise.all([document.fonts.ready,...[...document.images].map(img=>img.decode())]);
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    });
    const stats=await page.evaluate(async()=>{
      const scene=document.querySelector('.bay-scene');
      const toggle=()=>document.querySelector('#night').click();
      const animations=()=>scene.getAnimations({subtree:true});
      const requests=performance.getEntriesByType('resource').length;
      const frames=[], shifts=[], tasks=[];
      const shiftObserver=new PerformanceObserver(list=>shifts.push(...list.getEntries().map(entry=>[entry.value,entry.sources.map(s=>s.node?.nodeName)])));
      const taskObserver=new PerformanceObserver(list=>tasks.push(...list.getEntries().map(entry=>entry.duration)));
      shiftObserver.observe({type:'layout-shift'});
      taskObserver.observe({type:'longtask'});
      await new Promise(resolve=>{
        const frame=ts=>{
          frames.push(ts);
          if(frames.length===2)toggle();
          if(ts-frames[0]<1350)requestAnimationFrame(frame);
          else resolve();
        };
        requestAnimationFrame(frame);
      });
      const stopped=animations().length===0;
      const atNight=getComputedStyle(scene.querySelector('.bay-dusk')).opacity==='1';
      // Reverse twice while the discs are moving, then wait for the final state.
      const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
      toggle();await wait(360);toggle();await wait(185);toggle();
      await Promise.all(animations().map(a=>a.finished));
      shiftObserver.disconnect();
      taskObserver.disconnect();
      return {
        fps:Math.round((frames.length-1)*1000/(frames.at(-1)-frames[0])),
        maxFrameGap:Math.round(Math.max(...frames.slice(1).map((t,i)=>t-frames[i]))),
        requests:performance.getEntriesByType('resource').length-requests,shifts,tasks,
        stopped,atNight,backToDay:getComputedStyle(scene.querySelector('.bay-dusk')).opacity==='0'
      };
    });
    console.log('Bay motion at '+width+'px',stats);
    assert.ok(stats.stopped && stats.atNight && stats.backToDay);
    assert.equal(stats.requests,0);
    assert.equal(stats.shifts.length,0);
    await checkApproach(page,width,output);
  }
}

async function checkApproach(page,width,output) {
  // Direct navigation focuses the fragment before the first paint. It must
  // land immediately, even though the About link below animates the trip.
  const mode = width === 390 ? 'dark' : 'light';
  await page.goto(new URL('?mode='+mode+'&preview=open#aboutme',page.url()).href);
  const landed = await page.evaluate(async()=>{
    await document.fonts.ready;
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    return getComputedStyle(document.documentElement).scrollBehavior === 'auto' &&
      Math.abs(document.querySelector('#aboutme').getBoundingClientRect().top)<2;
  });
  assert.ok(landed,'Opening #aboutme directly should skip smooth scrolling');
  const sample = async (progress) => page.evaluate(async progress=>{
    await document.fonts.ready;
    const scene = document.querySelector('.panorama');
    const start = Math.max(0,scene.offsetHeight-innerHeight);
    const end = document.querySelector('#aboutme').offsetTop;
    scrollTo({top:progress ? start+(end-start)*progress : 0,behavior:'instant'});
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    const view = document.querySelector('#bay-view').getCTM();
    return {
      zoom:view.a,
      reveal:Number(getComputedStyle(document.querySelector('.about')).opacity),
      overflow:document.documentElement.scrollWidth > innerWidth+1,
    };
  },progress);
  const initial = await sample(0);
  const tower = await sample(.35);
  assert.ok(tower.zoom > initial.zoom * 2 && !tower.overflow);
  await page.screenshot({path:output+'/tower-'+width+'.jpg',quality:92});
  const pane = await sample(.68);
  assert.ok(pane.zoom > tower.zoom && !pane.overflow);
  await page.screenshot({path:output+'/window-'+width+'.jpg',quality:92});
  const reveal = await sample(.85);
  assert.ok(reveal.reveal > 0 && reveal.reveal < 1 && !reveal.overflow);
  await page.screenshot({path:output+'/reveal-'+width+'.jpg',quality:92});
  assert.deepEqual(await sample(.35),tower,'Reversing the scroll should retrace the same path');
  assert.deepEqual(await sample(0),initial);
  if (width === 390) await page.click('#menu');
  await page.click('nav a[href="#aboutme"]');
  await page.waitForSelector('.panorama.closing');
  await page.waitForFunction(()=>location.hash==='#aboutme' && document.activeElement.id==='aboutme');
  assert.ok(await page.$eval('#aboutme',el=>Math.abs(el.getBoundingClientRect().top)<2));
  await page.keyboard.down('Shift');
  await page.keyboard.press('Tab');
  await page.keyboard.up('Shift');
  await page.waitForFunction(()=>scrollY===0 && document.activeElement.closest('.panorama'));
}
