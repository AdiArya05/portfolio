import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import sharp from 'sharp';

const dist = path.resolve(import.meta.dirname, '../dist');
const read = file => fs.readFileSync(path.join(dist,file),'utf8');
const catalog = fs.readFileSync(new URL('./gallery-cards.html', import.meta.url), 'utf8');
const page = read('work/index.html');
const cards = [...catalog.matchAll(/<article class="card"[\s\S]*?<\/article>/g)].map(m => m[0]);
const pieces = [...page.matchAll(/<article class="exploration"[\s\S]*?<\/article>/g)].map(m => m[0]);
const title = html => html.match(/data-title="([^"]+)"/)[1];
assert(cards.every(card =>
  pieces.some(piece => title(piece).toLowerCase() === title(card).toLowerCase())
), 'Work must include the remaining catalog media');
assert(pieces.length > cards.length && !page.includes('class="work-icon-grid"'), 'Work is a media-only collage');
const iconFigures = html => [...html.matchAll(/<figure class="work-icon">[\s\S]*?<\/figure>/g)].map(([figure]) => figure);
const icons = iconFigures(read('icons/index.html'));
assert.deepEqual(iconFigures(read('index.html')), icons, 'Keep the Icons tab and page in sync');
const iconFiles = icons.map(figure => figure.match(/<img src="([^"]+)"/)?.[1]);
assert.deepEqual(iconFiles, [
  '/media/vault-icon.png',
  '/media/wayauto-icon-4k.webp',
  '/media/waypoint-icon-light-4k.webp',
  '/media/klicky-icon-4k.webp',
  '/media/soja-orange-icon-4k.webp',
  '/media/catch-painted-blue-icon-4k.webp',
  '/media/catch-painted-orange-icon-4k.webp',
  '/media/catch-blue-icon-4k.webp',
]);
for (const icon of iconFiles) assert(fs.existsSync(path.join(dist, icon)), 'Missing icon ' + icon);
assert.deepEqual(pieces.map(title), [
  'Catch Live Activity',
  'Daymark Website',
  'Dot In The Dynamic Island',
  'WayAuto Icon Mockup',
  'Sano Website',
  'Vault Blueprint Film',
  'Liquid Glass Water Slider',
  'Daymark Logo',
  'Sailorfy',
  'Model Picker',
  'Catch Live Board',
  'Sano',
  'Klicky Icon Mockup',
  'Split Screen on iPhone',
  'Liquid Glass Button Interaction',
  'Income Slider',
  'ChatGPT Home Concept',
  'Soja Recovery',
  'Codex Usage Menu Bar',
  'Scroll Controls',
  'Soja Onboarding',
  'Music Player',
  'Catch Nearby',
  'Soja Recovery Overview',
]);
const homeWork = read('index.html').match(/<main data-portfolio-panel="work"[\s\S]*?<\/main>/)?.[0];
assert.deepEqual([...homeWork.matchAll(/<article class="exploration"[^>]*data-title="([^"]+)"/g)]
  .map(([, name]) => name), pieces.map(title), 'Keep the finite Work catalog identical on both routes');
assert(pieces.every(piece => /--work-ratio:\d+\/\d+/.test(piece)), 'Every tile reserves its own aspect ratio');
const dot = pieces.find(piece => title(piece) === 'Dot In The Dynamic Island');
assert(dot.includes('width="3840" height="2880"') && dot.includes('/media/dot-iphone-assistant-4k.mp4'));
const modelPicker = pieces.find(piece => title(piece) === 'Model Picker');
assert(modelPicker.includes('width="3840" height="2160"'));
const modelPosterSources = [modelPicker.match(/data-poster="([^"]+)"/)[1]];
for (const [, srcset] of modelPicker.matchAll(/srcset="([^"]+)"/g)) {
  modelPosterSources.push(...srcset.split(', ').map(candidate => candidate.split(' ')[0]));
}
for (const source of modelPosterSources) {
  const {width, height} = await sharp(path.join(dist, source)).metadata();
  assert.equal(width * 9, height * 16, 'Preserve the native Model Picker poster aspect ratio');
}
assert(modelPicker.includes('loading="lazy"') && !modelPicker.includes(' poster='), 'Only the responsive poster should load on the tile');
assert.equal(title(cards[1]),'Income slider','Keep the separate desktop reel order');
assert(pieces.slice(0, 2).every(piece => piece.includes('loading="eager" data-work-lead')), 'Load the first visible images immediately');
assert(read('index.html').match(/loading="lazy" data-work-lead/g)?.length === 2, 'Defer both Work images until the home tab opens');
const portfolioRepo = 'https://github.com/AdiArya05/portfolio';
const catchApp = 'https://apps.apple.com/sg/app/catch-sg-buses/id6777373130';
const sojaSite = 'https://soja.framer.website/';
const destinations = {
  'Model Picker': 'https://model-orbit.vercel.app/',
  'ChatGPT Home Concept': 'https://x.com/adiarya05/status/2123719176288374971?a=tBvr7WMoqc8e53GH3nY&amp;s=20',
  'Liquid Glass Water Slider': 'https://liquid-glass-water-slider.vercel.app/',
  'Liquid Glass Button Interaction': 'https://x.com/adiarya05/status/2122124177226481913',
  'Dot In The Dynamic Island': 'https://x.com/adiarya05/status/2119647006507598210',
  'Split Screen on iPhone': 'https://x.com/adiarya05/status/2120347912890892565',
  'Catch Live Activity': catchApp,
  'Daymark Website': 'https://getdaymark.vercel.app/',
  'Daymark Logo': 'https://x.com/adiarya05/status/2128430388255289823?a=qupiLCkihwxuGMHyOXI&amp;s=20',
  'Sano Website': 'https://sano-refresh.vercel.app/',
  'Sano': 'https://sano-refresh.vercel.app/',
  'Vault Blueprint Film': '/media/vault-icon.png',
  'Income Slider': '/media/income-slider-portfolio-gray-4k.mp4',
  'Codex Usage Menu Bar': 'https://github.com/AdiArya05/codex-usage-menu-bar',
  'Music Player': `${portfolioRepo}/blob/main/dist/world-times.js`,
  'Sailorfy': 'https://sailorfy.framer.website/',
  'Catch Live Board': catchApp,
  'Scroll Controls': '/media/scroll-controls.webp',
  'Soja Onboarding': sojaSite,
  'Soja Recovery': sojaSite,
  'Soja Recovery Overview': sojaSite,
  'Catch Nearby': catchApp,
  'WayAuto Icon Mockup': '/work/wayauto/',
  'Klicky Icon Mockup': 'https://x.com/adiarya05/status/2121064745893810435',
};
for (const piece of pieces) {
  const name = title(piece);
  const link = piece.match(/data-viewer-link="([^"]+)"/)?.[1];
  assert.equal(link, destinations[name], `Wrong viewer destination for ${name}`);
  if (link?.startsWith('/media/')) assert(fs.existsSync(path.join(dist, link)), `Missing linked media for ${name}`);
  const caseStudy = piece.match(/data-viewer-case-study="([^"]+)"/)?.[1];
  assert.equal(caseStudy, link === catchApp ? '/work/catch/' : undefined, `Wrong second viewer destination for ${name}`);
  if (caseStudy) assert(piece.includes('data-viewer-action="App Store"'));
  const icon = piece.match(/data-viewer-icon="([^"]+)"/)?.[1];
  if (icon) assert(fs.existsSync(path.join(dist, icon)), `Missing viewer icon for ${name}`);
  assert(piece.includes('data-viewer-title="') && !piece.includes('catalog-caption'), `Show details only after opening ${name}`);
  assert(piece.includes('<button class="preview-open"') && piece.includes('aria-haspopup="dialog"'), `Keep the media preview for ${name}`);
  if (name === 'Codex Usage Menu Bar') assert(!piece.includes('Download for Mac'));
}
const toolbar = page.match(/<header class="reading-toolbar"[\s\S]*?<\/header>/)?.[0];
assert(toolbar?.includes('class="portfolio-nav"') && toolbar.includes('id="time-zones"'), 'Use the case studies opaque reading toolbar');
assert(page.includes('/typography.css') && page.includes('/work/reading-toolbar.css') && page.includes('/interface-controls.css'));
assert(page.includes('/interface-sounds.js') && page.includes('/world-times.js'));
const footer = page.match(/<footer class="explorations-footer"[^>]*>.*?<\/footer>/s)?.[0];
assert(footer?.includes('Back to home') && !footer.includes('Back to top') && page.includes('/back-to-top.js'));
assert(page.includes('<dialog') && page.includes('aria-labelledby="work-viewer-title"') && page.includes('class="modal-details viewer-details"'));
const desktopTiles = [...page.matchAll(/data-tile-src="([^"]+)"/g)];
assert.equal(desktopTiles.length, 8, 'Each recording has a lighter desktop preview');
for (const [, src] of desktopTiles) assert(fs.existsSync(path.join(dist, src)), 'Missing preview ' + src);
const previewVideo = page.match(/<video id="modal-video"[^>]*>/)?.[0];
assert(previewVideo && !/\scontrols(?:[\s=>])/.test(previewVideo), 'Work preview playback controls belong on the gallery tile');
assert(page.includes('viewport-fit=cover'));
assert(!page.includes('Previous Portfolio') && !page.includes('catch-live-board-motion') && !page.includes('soja-welcome.'));
for (const piece of pieces) {
  const image = piece.match(/<img class="card-media"[^>]+>/)?.[0];
  if (image) {
    const metadata = await sharp(path.join(dist,image.match(/src="([^"]+)"/)[1])).metadata();
    if (image.includes('-4k.webp')) assert(metadata.width >= 3840, 'Keep 4K assets at their native width');
    assert.equal(Number(image.match(/width="(\d+)"/)[1]),metadata.width);
    assert.equal(Number(image.match(/height="(\d+)"/)[1]),metadata.height);
    if (['Sano', 'Daymark Logo'].includes(title(piece))) {
      assert.deepEqual([metadata.width, metadata.height], [7680, 5760]);
      if (title(piece) === 'Daymark Logo') assert(!piece.includes('style="aspect-ratio:'), 'Use the shared 4:3 frame for the Daymark Logo and Model Picker row');
      const variants = image.match(/srcset="([^"]+)"/)[1].split(', ');
      for (const variant of variants) {
        const [src, descriptor] = variant.split(' ');
        const {width, height} = await sharp(path.join(dist, src)).metadata();
        assert.equal(descriptor, `${width}w`);
        assert.equal(width * metadata.height, height * metadata.width);
      }
    }
    if (['Daymark Logo', 'Daymark Website'].includes(title(piece))) {
      assert(image.includes('data-full-resolution'), 'Keep the Daymark 8K original available in the viewer');
      const viewerCandidates = image.match(/data-viewer-srcset="([^"]+)"/)[1];
      assert(viewerCandidates.includes('2560w') && viewerCandidates.includes('3840w'));
    }
    if (['Sano Website', 'Daymark Website'].includes(title(piece))) {
      const isDaymark = title(piece) === 'Daymark Website';
      assert.deepEqual([metadata.width, metadata.height], isDaymark ? [7680, 4320] : [2560, 1440]);
      assert(piece.includes('style="aspect-ratio:16/9"'), 'Use the full-width website ratio for the gallery card');
      assert(!image.includes('object-fit:cover'), 'Keep both ends of the website hero visible');
      const variants = image.match(/srcset="([^"]+)"/)[1].split(', ');
      for (const variant of variants) {
        const [src, descriptor] = variant.split(' ');
        const {width, height} = await sharp(path.join(dist, src)).metadata();
        assert.equal(descriptor, `${width}w`);
        assert.equal(width * 9, height * 16);
      }
    }
    assert(!piece.includes('max-width:700px'),'Visible phone images must load real media');
  } else {
    assert(piece.includes('muted loop playsinline') && piece.includes('preload="none"'));
    const video = piece.match(/<video[^>]+>/)[0];
    if (video.includes('width="3840" height="2880"')) {
      const poster = video.match(/data-poster="([^"]+)"/)[1];
      const {width, height} = await sharp(path.join(dist, poster)).metadata();
      assert.deepEqual([width, height], [3840, 2880], `${title(piece)} should have a native 4K poster`);
    }
  }
}
for (const match of page.matchAll(/<(?:img|script|link|a|video)\b[^>]*?\b(?:src|href|data-src|poster)="([^"]+)"/g)) {
  if (!match[1].startsWith('/') || match[1].startsWith('/_vercel/')) continue;
  const file = path.join(dist,match[1].split('?')[0]);
  assert(fs.existsSync(file),`Missing phone-page destination ${file}`);
}
for (const file of ['explorations/explorations.js']) new vm.Script(read(file),{filename:file});
assert(read('explorations/explorations.js').includes("PortfolioSounds?.play('image'"));
assert(read('explorations/explorations.js').includes('preventScroll:true'),'Closing a preview must retain the reading position');
console.log('PASS: responsive Work gallery, complete catalog parity, 4K stills, silent recording, live destinations, preview accessibility and shared sounds.');
