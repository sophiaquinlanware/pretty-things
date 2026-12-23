// Draws the grid from the list in photos.js and runs the full-size viewer.

const grid = document.getElementById('grid');
const viewer = document.getElementById('viewer');
const viewerImg = document.getElementById('viewer-img');
const viewerVideo = document.getElementById('viewer-video');
const viewerCaption = document.getElementById('viewer-caption');

// A "group" is one post: an array of its photos. Most groups hold one photo.
// In photos.js, a photo marked `extra` belongs to the post of the photo before it.
const groups = [];
for (const photo of window.PHOTOS || []) {
  if (photo.extra && groups.length) groups.at(-1).push(photo);
  else groups.push([photo]);
}

const STACK_ICON =
  '<svg class="stack" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h11a3 3 0 0 1 3 3v11h-2V6a1 1 0 0 0-1-1H7V3z"/><rect x="3" y="7" width="14" height="14" rx="2.5"/></svg>';

const PLAY_ICON =
  '<svg class="play" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z"/></svg>';

// Builds the tile for one post. Tiles appear in the order of `groups`.
function makeTile(group) {
  const item = document.createElement('li');
  item.group = group;   // edit mode reads this to know what a tile holds

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'tile';

  const img = document.createElement('img');
  img.src = group[0].thumb || group[0].src;
  img.alt = group[0].alt || group[0].caption || '';
  img.loading = 'lazy';
  img.decoding = 'async';
  button.append(img);

  // The play icon shows whenever the frame on display is a video.
  if (group.some((p) => p.video)) {
    button.insertAdjacentHTML('beforeend', PLAY_ICON);
    button.lastElementChild.hidden = !group[0].video;
  }

  if (group.length > 1) {
    // Multi-photo post: clicking steps through its photos in place; one more
    // click after the last photo opens the post full screen.
    let shown = 0;
    button.classList.add('tile-multi');
    button.insertAdjacentHTML('beforeend', STACK_ICON);
    button.setAttribute('aria-label', `Post with ${group.length} photos. Click to step through them, then open full screen.`);
    button.addEventListener('click', () => {
      if (shown === group.length - 1) {
        shown = 0;
        open(group[0]);
      } else {
        shown += 1;
      }
      img.src = group[shown].thumb || group[shown].src;
      const play = button.querySelector('.play');
      if (play) play.hidden = !group[shown].video;
    });
    // Fetch the other frames once the pointer arrives, so stepping is instant.
    button.addEventListener('pointerenter', () => {
      group.slice(1).forEach((p) => { new Image().src = p.thumb || p.src; });
    }, { once: true });
  } else {
    button.addEventListener('click', () => open(group[0]));
  }

  item.append(button);
  return item;
}

// The viewer steps through every photo in grid order, including each frame
// of a multi-photo post.
let current = null;

const idOf = (photo) => photo.src.split('/').pop().replace(/\.jpg$/, '');

function show(photo) {
  current = photo;
  // Keep the address pointing at the photo on screen, so it can be copied as a link.
  history.replaceState(null, '', `#${idOf(photo)}`);
  const isVideo = Boolean(photo.video);
  viewerImg.hidden = isVideo;
  viewerVideo.hidden = !isVideo;
  viewerVideo.pause();
  if (isVideo) {
    viewerVideo.poster = photo.src;
    viewerVideo.src = photo.video;
    viewerVideo.play().catch(() => {});   // if autoplay is refused, the controls are there
  } else {
    viewerVideo.removeAttribute('src');
    viewerVideo.load();
    viewerImg.src = photo.src;
    viewerImg.alt = photo.alt || photo.caption || '';
  }
  viewerCaption.textContent = photo.caption || '';
}

function step(by) {
  const list = groups.flat();
  const at = list.indexOf(current);
  show(list[(at + by + list.length) % list.length]);
}

function open(photo) {
  show(photo);
  viewer.showModal();
}

viewer.addEventListener('click', (event) => {
  const action = event.target.dataset.action;
  if (action === 'prev') step(-1);
  else if (action === 'next') step(1);
  else if (action === 'close' || event.target === viewer) viewer.close();
});

viewer.addEventListener('close', () => {
  viewerVideo.pause();
  history.replaceState(null, '', location.pathname + location.search);
});

viewer.addEventListener('keydown', (event) => {
  if (event.key === 'ArrowLeft') step(-1);
  if (event.key === 'ArrowRight') step(1);
});

grid.append(...groups.map(makeTile));

// Presenting mode: the browser's full screen, so the display shows nothing
// but black and the photos. The corner button or the F key turns it on and
// off; Escape also leaves it.
const present = document.getElementById('present');
function togglePresent() {
  const on = !document.documentElement.classList.contains('presenting');
  document.documentElement.classList.toggle('presenting', on);
  // Where the browser refuses real full screen (a preview pane, say), the
  // page still drops everything but the photos.
  if (on) document.documentElement.requestFullscreen().catch(() => {});
  else if (document.fullscreenElement) document.exitFullscreen();
}
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement) document.documentElement.classList.remove('presenting');
});
present.addEventListener('click', togglePresent);
document.addEventListener('keydown', (event) => {
  const typing = /^(INPUT|TEXTAREA)$/.test(event.target.tagName);
  if (event.key.toLowerCase() === 'f' && !typing && !event.metaKey && !event.ctrlKey && !event.altKey) togglePresent();
});
// The corner buttons stay out of sight; each shows only while the pointer is
// on it (plain CSS :hover). After a few still seconds the pointer hides too.
let idleTimer;
document.addEventListener('pointermove', () => {
  document.documentElement.classList.remove('idle');
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => document.documentElement.classList.add('idle'), 2500);
});

// Row alignment. A photo marked `rowStart` in photos.js always begins a row:
// the very first tile is pushed right by 0, 1 or 2 cells to make that true.
// Nothing is reordered, and it keeps working when photos are added on top.
function align() {
  const anchor = groups.findIndex((g) => g[0].rowStart);
  const shift = anchor === -1 ? 0 : (3 - (anchor % 3)) % 3;
  for (const item of grid.children) item.style.gridColumnStart = '';
  if (grid.firstElementChild) grid.firstElementChild.style.gridColumnStart = shift + 1;
}
align();

// Slow scroll. The page drifts downward by itself and never ends: a copy of
// the top of the grid sits below the last photo, and once that copy fills the
// screen the page hops back to the real top, which looks identical.
// Space or the corner button starts and stops it.
const loopGrid = document.getElementById('grid-loop');
const driftButton = document.getElementById('drift');
const DRIFT_SPEED = 28;          // pixels per second
let drifting = false;
let driftFrom = 0;               // time of the previous frame
let driftRest = 0;               // fraction of a pixel carried over
let driftHold = 0;               // no drifting before this time: a hand is scrolling

// Scrolling by hand always wins. While a finger is down the drift waits, and
// it gives a flick time to coast to a stop before carrying on.
const holdDrift = (ms) => { driftHold = Math.max(driftHold, performance.now() + ms); };
window.addEventListener('touchstart', () => { driftHold = Infinity; }, { passive: true });
for (const end of ['touchend', 'touchcancel']) {
  window.addEventListener(end, (event) => {
    if (event.touches.length === 0) driftHold = performance.now() + 2500;
  }, { passive: true });
}
window.addEventListener('wheel', () => holdDrift(1200), { passive: true });

function buildLoop() {
  loopGrid.replaceChildren(...groups.slice(0, 36).map(makeTile));
  if (loopGrid.firstElementChild && grid.firstElementChild) {
    loopGrid.firstElementChild.style.gridColumnStart = grid.firstElementChild.style.gridColumnStart;
  }
}

function driftStep(now) {
  if (!drifting) return;
  const busy = viewer.open || now < driftHold || document.querySelector('.dragging');
  if (!busy) {
    driftRest += ((now - driftFrom) / 1000) * DRIFT_SPEED;
    const move = Math.floor(driftRest);
    driftRest -= move;
    const lap = loopGrid.offsetTop - grid.offsetTop;      // height of one full pass
    let to = window.scrollY + move;
    if (to >= lap) to -= lap;                             // the seamless hop
    window.scrollTo(0, to);
  }
  driftFrom = now;
  requestAnimationFrame(driftStep);
}

function setDrift(on) {
  drifting = on;
  localStorage.setItem('drift', on ? 'on' : 'off');
  document.documentElement.classList.toggle('drifting', on);
  if (on) {
    buildLoop();
    driftFrom = performance.now();
    requestAnimationFrame(driftStep);
  }
}
driftButton.addEventListener('click', () => setDrift(!drifting));
// Space works wherever the focus is (after clicking a photo it sits on that
// photo's button, where Space would otherwise press the button again).
const spaceIsOurs = (event) => event.key === ' ' && !viewer.open && !/^(INPUT|TEXTAREA)$/.test(event.target.tagName);
document.addEventListener('keydown', (event) => {
  if (!spaceIsOurs(event)) return;
  event.preventDefault();
  if (!event.repeat) setDrift(!drifting);
});
document.addEventListener('keyup', (event) => { if (spaceIsOurs(event)) event.preventDefault(); });
// The shared site starts scrolling as soon as it opens. The copy on this
// computer, where the editing happens, stays as it was last left.
const onThisComputer = ['localhost', '127.0.0.1'].includes(location.hostname);
if (!onThisComputer || localStorage.getItem('drift') === 'on') setDrift(true);

// Direct links. Adding #<photo id> to the address scrolls to that photo and
// outlines it for a moment; #<YYYY-MM-DD> (or #YYYY-MM, or #YYYY) goes to the
// first photo from that date. Notes elsewhere (Obsidian, say) can link here.
function followLink() {
  const wanted = decodeURIComponent(location.hash.slice(1));
  if (!wanted || viewer.open) return;
  const isDate = /^\d{4}(-\d{2}){0,2}$/.test(wanted);
  const at = groups.findIndex((g) => g.some((p) => (isDate ? (p.date || '').startsWith(wanted) : idOf(p) === wanted)));
  if (at === -1) return;
  const item = grid.children[at];
  item.scrollIntoView({ block: 'center' });
  item.classList.add('linked');
  setTimeout(() => item.classList.remove('linked'), 2500);
}
window.addEventListener('hashchange', followLink);
followLink();
