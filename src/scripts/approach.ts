const panorama = document.querySelector<HTMLElement>('.panorama')!;
const scene = document.querySelector<SVGSVGElement>('.bay-scene')!;
const view = scene.querySelector('#bay-view')!;
const bridge = scene.querySelector('#bay-foreground')!;
const tower = scene.querySelector('#tower-view')!;
const pane = scene.querySelector('#tower-window')!;
const about = document.querySelector<HTMLElement>('#aboutme')!;
const content = about.querySelector<HTMLElement>('.about')!;
const motion = matchMedia('screen and (prefers-reduced-motion: no-preference)');

const clamp = (n:number) => Math.min(1, Math.max(0, n));
function ease(n:number) {
  const t = clamp(n);
  return t * t * (3 - 2 * t);
}

function reset() {
  panorama.classList.remove('closing', 'cleared');
  for (const layer of [view, bridge, tower]) layer.removeAttribute('transform');
  pane.setAttribute('opacity', '0');
  content.removeAttribute('style');
}

// Measure outside the scroll loop. CSS crops the 1600 × 470 view from its
// bottom center and moves the skyline into the frame on smaller screens.
function measure() {
  const frame = panorama.getBoundingClientRect();
  const art = scene.getBoundingClientRect();
  const start = Math.max(0, frame.height - innerHeight);
  const end = about.offsetTop;
  const unit = art.height / 470;
  const x = parseFloat(getComputedStyle(scene).getPropertyValue('--city-x'));
  const y = 178;
  const centerY = (innerHeight / 2 - (art.top - frame.top - start)) / unit;
  // Stay just inside the curved glass (6.1 × 3.2 viewBox units).
  const magnification = Math.max(innerWidth / 6, innerHeight / 3) * 1.02 / unit;
  // Move the nearest rooftops (67 units below the window) past the frame.
  const clearSkyline = Math.max(12, innerHeight / (2 * 66 * unit));
  const middle = innerHeight / 2 - content.offsetTop;
  panorama.style.setProperty('--pin', -start + 'px');

  let previous = -1;
  return function draw() {
    const t = scrollY >= end - 1 ? 1 : clamp((scrollY - start) / (end - start));
    if (t === previous) return;
    previous = t;
    panorama.classList.toggle('arrived', t === 1);
    if (t === 0 || t === 1) return reset();
    panorama.classList.add('closing');
    panorama.classList.toggle('cleared', t >= .13);

    // Aim first, then move through the glass at a constant perceived speed.
    // Stop enlarging the landscape once only the facade is in view.
    const aim = ease(t / .39);
    const u = clamp(t / .93);
    const zoom = magnification ** (u * (1 - .55 * (1 - u) ** 3));
    const landscape = Math.min(zoom, clearSkyline);
    const cx = x + (800 - x) * aim;
    const cy = y + (centerY - y) * aim;
    view.setAttribute('transform', `translate(${cx} ${cy}) scale(${landscape}) translate(${-x} ${-y})`);
    bridge.setAttribute('transform', `translate(${x} ${y}) scale(${Math.sqrt(landscape)}) translate(${-x} ${-y})`);
    tower.setAttribute('transform', `scale(${zoom / landscape})`);
    pane.setAttribute('opacity', String(ease((t - .48) / .31)));
    panorama.style.setProperty('--titles', String(1 - ease(t / .13)));
    panorama.style.setProperty('--figures', String(1 - ease(t / .1)));

    // Keep the anchor in normal flow. Only its contents move, clipped to the
    // projected window until the frame passes the edges of the viewport.
    if (t <= .68) {
      content.removeAttribute('style');
      return;
    }
    const reveal = ease((t - .68) / .27);
    const scale = .26 + .74 * ease((t - .68) / .30);
    const halfHeight = 1.5 * unit * zoom / scale;
    content.style.opacity = String(reveal);
    content.style.transformOrigin = `50% ${middle}px`;
    content.style.transform = `translateY(${scrollY - end}px) scale(${scale})`;
    content.style.clipPath = `inset(${middle - halfHeight}px calc(50% - ${2 * halfHeight}px) calc(100% - ${middle + halfHeight}px))`;
  };
}

let draw: (() => void) | undefined;
function refresh() {
  draw = motion.matches && scene.isConnected ? measure() : undefined;
  if (draw) draw();
  else {
    panorama.classList.remove('arrived');
    reset();
  }
}
const observer = new ResizeObserver(refresh);
observer.observe(panorama);
observer.observe(content);
window.addEventListener('resize', refresh);
window.addEventListener('scroll', () => draw?.(), {passive:true});
motion.addEventListener('change', refresh);
// Shift-Tab from the story can return to a link inside the pinned scene.
panorama.addEventListener('focusin', () => {
  if (panorama.matches('.cleared,.arrived')) window.scrollTo({top:0, behavior:'instant'});
});
refresh();

// Give the About link a little longer than native smooth scrolling. Wheel,
// touch, or keyboard input immediately returns control to the visitor.
document.querySelector('nav a[href="#aboutme"]')!.addEventListener('click', event => {
  if (!(event instanceof MouseEvent) || event.metaKey || event.ctrlKey || event.shiftKey ||
      event.altKey || event.button || !draw || !scene.isConnected) return;
  event.preventDefault();
  const from = scrollY;
  if (location.hash !== '#aboutme') history.pushState(null, '', '#aboutme');
  const start = performance.now();
  const controller = new AbortController();
  const {signal} = controller;
  for (const type of ['wheel','touchstart','pointerdown','keydown','popstate']) {
    window.addEventListener(type, () => controller.abort(), {passive:true, signal});
  }
  function step(now:number) {
    if (signal.aborted) return;
    const t = motion.matches ? clamp((now - start) / 1800) : 1;
    window.scrollTo({top:from + (about.offsetTop - from) * ease(t), behavior:'instant'});
    if (t < 1) requestAnimationFrame(step);
    else {
      controller.abort();
      about.focus({preventScroll:true});
    }
  }
  requestAnimationFrame(step);
});
