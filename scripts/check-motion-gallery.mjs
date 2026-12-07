import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const events = new Map();
const phone = { matches:false };
const reduced = { matches:false, addEventListener:(_, fn) => events.set('reduced',fn) };
const navigator = { connection:{saveData:false} };
const makeVideo = (name, work = false) => {
  const listeners = {};
  const button = { dataset:{}, addEventListener:(name,fn) => listeners[`button.${name}`]=fn, setAttribute(){} };
  return {
    dataset:{src:`/media/${name}.mp4`,name}, paused:true, muted:false, loads:0, currentTime:0,
    closest(selector) {
      if (selector === '.motion-stage') return {querySelector:() => button};
      return selector === 'main.explorations-page' && work ? {} : null;
    },
    addEventListener:(name,fn) => listeners[name]=fn,
    hasAttribute(name) { return !!this[name]; },
    getAttribute(name) { return this[name] ?? null; },
    load() { this.loads++; },
    play() { this.paused=false; listeners.playing?.(); return Promise.resolve(); },
    pause() { this.paused=true; listeners.pause?.(); },
    toggle() { listeners['button.click']({stopPropagation(){}}); },
  };
};
const videos = [makeVideo('income'),makeVideo('other'),makeVideo('income',true)];
videos[2].dataset.tileSrc = '/media/work-previews/income-abcdef012345-1536.mp4';
const window = {devicePixelRatio:2,addEventListener:(name,fn) => events.set(name,fn)};
const document = { hidden:false, querySelectorAll:() => videos, addEventListener:(name,fn) => events.set(name,fn) };
let observe;
vm.runInNewContext(fs.readFileSync(new URL('../dist/motion-gallery.js',import.meta.url),'utf8'), {
  document,navigator,matchMedia:query => query.includes('max-width') ? phone : reduced,
  window,
  IntersectionObserver:class { constructor(fn) { observe=fn; } observe(){} unobserve(){} },
});
const visibility = (video,on) => observe([{target:video,isIntersecting:on,intersectionRatio:on ? 1 : 0}]);
assert(videos.every(video => !video.hasAttribute('src') && video.muted), 'No eager video downloads; always silent');
visibility(videos[0],true);
assert(!videos[0].paused && videos[0].hasAttribute('src'));
assert(videos[1].paused && !videos[1].hasAttribute('src'), 'Offscreen recordings stay unloaded');
events.get('portfolio-media-state')({detail:{open:true}});
assert(videos[0].paused, 'Pause reel when full preview opens');
events.get('portfolio-media-state')({detail:{open:false}});
assert(!videos[0].paused);
videos[0].toggle();
visibility(videos[2],true);
assert(videos[0].paused && videos[2].paused, 'Keep a user pause across infinite reel copies');
videos[2].toggle();
assert(!videos[0].paused && !videos[2].paused);
assert.equal(videos[2].src, videos[2].dataset.tileSrc, 'Retina desktops play the smaller rendition in the gallery');
const viewer = {getAttribute() { return null; }};
window.PortfolioMotionVideo.prepare(viewer, videos[2], {captureFrame:false});
assert.equal(viewer.src, videos[2].dataset.src, 'The expanded viewer uses the original video');
visibility(videos[0],false);
assert(videos[0].paused && !videos[2].paused, 'Only visible copies play');
document.hidden=true; events.get('visibilitychange')();
assert(videos.every(video=>video.paused));
document.hidden=false; events.get('visibilitychange')();
assert(!videos[2].paused);
videos[0].currentTime = videos[2].currentTime = 3;
events.get('portfolio-work-leave')();
assert(videos[2].paused && videos[2].currentTime === 0, 'Leaving Work pauses and rewinds its video');
assert.equal(videos[0].currentTime, 3, 'The separate reel keeps its playback position');
visibility(videos[2],true);
assert(!videos[2].paused && videos[2].currentTime === 0, 'Returning to Work plays from the beginning');
reduced.matches=true; events.get('reduced')();
visibility(videos[1],true);
assert(videos[1].paused && !videos[1].hasAttribute('src'), 'Reduced motion starts with a static poster');
videos[1].toggle();
assert(!videos[1].paused, 'Reduced motion still allows intentional playback');
visibility(videos[1],false);
assert(videos[1].paused);
phone.matches = true;
reduced.matches = false;
const workVideo = videos[2];
workVideo.dataset.phoneSrc = '/media/income-phone.mp4';
events.get('portfolio-work-leave')();
delete workVideo.src;
visibility(workVideo,true);
assert(!workVideo.paused && workVideo.src === workVideo.dataset.phoneSrc, 'Visible phone tiles autoplay without a scroll event');
console.log('PASS: video visibility, lazy loading, modal pause, explicit controls, loop copies, hidden tabs, reduced motion and phone autoplay.');
