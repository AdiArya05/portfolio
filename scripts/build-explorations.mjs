import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import {workImageSizes, workMedia} from './work-media.mjs';

const dist = path.resolve(import.meta.dirname, '../dist');
const responsive = workMedia(dist);
const responsiveAttrs = (srcset, sizes = workImageSizes) => srcset ? ` srcset="${srcset}" sizes="${sizes}"` : '';
const catalog = await fs.readFile(new URL('./gallery-cards.html', import.meta.url), 'utf8');
const story = await fs.readFile(path.join(dist, 'work/catch/index.html'), 'utf8');
const toolbar = story.match(/<header class="reading-toolbar"[\s\S]*?<\/header>/)[0];
const cards = [...catalog.matchAll(/<article class="card"[\s\S]*?<\/article>/g)].map(match => match[0]);
const attribute = (card, name) => card.match(new RegExp(`${name}="([^"]*)"`))?.[1] || '';
// Pull these cards out for explicit placement in Work. The desktop reel keeps its own order.
const phoneLeadTitles = ['Income slider', 'Catch Live Activity'];
const phoneCards = [
  ...phoneLeadTitles.map(title => cards.find(card => attribute(card, 'data-title') === title)),
  ...cards.filter(card => !phoneLeadTitles.includes(attribute(card, 'data-title'))),
];
const portfolioRepo = 'https://github.com/AdiArya05/portfolio';
const portfolioSource = `${portfolioRepo}/blob/main/dist`;
const catchApp = 'https://apps.apple.com/sg/app/catch-sg-buses/id6777373130';
const sojaSite = 'https://soja.framer.website/';
const sanoSite = 'https://sano-refresh.vercel.app/';
const vaultIcon = '/media/vault-icon.png';
const projectDetails = (title, href, description = '') => {
  const project = [
    [/^WayAuto/, 'WayAuto', 'wayauto-icon-4k-7608a0c28ebf-384', 'App icon for an automatic driving log'],
    [/^Catch /, 'Catch', 'catch-blue-icon-4k-fd0defbc7a26-384', 'Singapore bus timings and Live Activities'],
    [/^Soja /, 'Soja', 'soja-orange-icon-4k-1126559fd61f-384', 'Sleep and recovery tools'],
    [/^Vault /, 'Vault', 'vault-icon-8cb90d898584-384', 'App icon blueprint film'],
    [/^Klicky /, 'Klicky', 'klicky-icon-4k-9d1cf7e91eaa-384', 'App icon mockup'],
  ].find(([pattern]) => pattern.test(title));
  const [, name, icon, summary] = project || [];
  const action = [
    [href === catchApp, 'App Store'],
    [href === vaultIcon, 'View icon'],
    [href?.startsWith('/work/'), 'Case study'],
    [href?.endsWith('.mp4'), 'View video'],
    [href?.startsWith('/media/'), 'View image'],
    [href?.startsWith('https://x.com/'), 'View post'],
    [href?.startsWith(portfolioSource), 'Source code'],
    [href?.startsWith('https://github.com/'), 'View repo'],
    [['Model Picker', 'Liquid Glass Water Slider'].includes(title), 'Try demo'],
  ].find(([matches]) => matches)?.[1] || 'Visit site';
  return [
    `data-viewer-title="${name || title}"`,
    `data-viewer-description="${description || summary || ''}"`,
    icon && `data-viewer-icon="/media/work-previews/${icon}.webp"`,
    href && `data-viewer-link="${href}" data-viewer-action="${action}"`,
    href === catchApp && `data-viewer-case-study="/work/catch/"`,
  ].filter(Boolean).join(' ');
};
const dotTitle = 'Dot In The Dynamic Island';
const dotPoster = '/media/dot-iphone-assistant.webp';
const desktopVideoTiles = new Map([
  ['/media/dot-iphone-assistant-4k.mp4', 'dot-iphone-assistant-4k-ca21f2fcfb74-1536.mp4'],
  ['/media/dot-split-screen-4k60.mp4', 'dot-split-screen-4k60-4de12828169a-1536.mp4'],
  ['/media/income-slider-portfolio-gray-4k.mp4', 'income-slider-portfolio-gray-4k-d518a7ed2c43-1536.mp4'],
  ['/media/liquid-glass-button-interaction-4k60.mp4', 'liquid-glass-button-interaction-4k60-7e66d518ba35-1536.mp4'],
  ['/media/liquid-glass-water-slider-updated-8k60.mp4', 'liquid-glass-water-slider-updated-8k60-f6f169493acb-1536.mp4'],
  ['/media/model-picker-4k60.mp4', 'model-picker-4k60-e1e804dbac39-1536.mp4'],
  ['/media/spotify-player-motion.mp4', 'spotify-player-motion-50bfcfe4c3e8-1536.mp4'],
]);
const motionTile = async (title, attributes, video, href = '', sharedTile) => {
  const original = attribute(video, 'data-src').split('?')[0];
  const tile = desktopVideoTiles.get(original);
  const tileSource = sharedTile || (tile && `/media/work-previews/${tile}`);
  const desktopTile = tileSource ? ` data-tile-src="${tileSource}"` : '';
  const phoneSource = sharedTile || original.replace(/\.mp4$/, '-phone.mp4');
  const poster = attribute(video, 'poster');
  const phonePoster = sharedTile ? poster : phoneSource.replace(/\.mp4$/, '-poster.webp');
  const autoplayOnOpen = title === dotTitle ? ' data-play-on-open' : '';
  const [desktop, phone] = await Promise.all([responsive(poster), responsive(phonePoster)]);
  const previewVideo = video.replace('<video ', `<video data-phone-src="${phoneSource}"${desktopTile}${autoplayOnOpen} `)
    .replace(' poster="', ' data-poster="');
  return `<article class="exploration" ${attributes} ${projectDetails(title, href, attribute(attributes, 'data-description'))} style="--work-ratio:${desktop.width}/${desktop.height}">
        <div class="motion-stage">
          <button class="preview-open" type="button" aria-haspopup="dialog" aria-label="Open ${title} preview">${previewVideo}<picture><source media="(max-width: 700px)" srcset="${phone.srcset || phonePoster}" sizes="${workImageSizes}"><img class="motion-poster" src="${poster}" width="${desktop.width}" height="${desktop.height}"${responsiveAttrs(desktop.srcset)} alt="" loading="lazy" decoding="async" /></picture></button>
          <button class="motion-toggle" type="button" aria-label="Play ${attribute(video, 'data-name')} preview" data-playing="false"><svg class="motion-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5.5c0-1.1 1.2-1.8 2.15-1.23l11 6.5a1.43 1.43 0 0 1 0 2.46l-11 6.5C8.2 20.3 7 19.6 7 18.5v-13Z" fill="currentColor" /></svg><svg class="motion-pause" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 4h2.25c.83 0 1.5.67 1.5 1.5v13c0 .83-.67 1.5-1.5 1.5H6.5c-.83 0-1.5-.67-1.5-1.5v-13c0-.83.67-1.5 1.5-1.5Zm8.75 0h2.25c.83 0 1.5.67 1.5 1.5v13c0 .83-.67 1.5-1.5 1.5h-2.25c-.83 0-1.5-.67-1.5-1.5v-13c0-.83.67-1.5 1.5-1.5Z" fill="currentColor" /></svg></button>
        </div>
      </article>`;
};
const catalogFeed = await Promise.all(phoneCards.map(async card => {
  const title = attribute(card, 'data-title').replace(/\b[a-z]/g, letter => letter.toUpperCase());
  const description = attribute(card, 'data-description');
  const route = attribute(card, 'data-case-study');
  const projectLink = attribute(card, 'data-link');
  const destination = route ? '' : projectLink;
  const href = route === '/work/soja/' ? sojaSite : projectLink;
  const label = attribute(card, 'data-link-label');
  const attributes = `data-title="${title}" data-description="${description}" data-destination="${destination}" data-action="${label}"${route ? ` data-case-study="${route}"` : ''}`;
  if (card.includes('data-motion=')) {
    const video = card.match(/<video[^>]+><\/video>/)[0];
    return motionTile(title, attributes, video, href || attribute(video, 'data-src'));
  }
  let image = card.match(/<img class="card-media"[^>]+>/)[0].replaceAll('="media/', '="/media/');
  image = image.replace(/>$/, `${responsiveAttrs((await responsive(attribute(image, 'src'))).srcset)}>`);
  return `<article class="exploration" ${attributes} ${projectDetails(title, href, description)} style="--work-ratio:${attribute(image, 'width')}/${attribute(image, 'height')}">
        <button class="preview-open" type="button" aria-haspopup="dialog" aria-label="Open ${title} preview">${image}</button>
      </article>`;
}));

const sanoImage = '/media/sano-4x3-7680.webp';
const sanoWebsiteImage = '/media/sano-web-design-hero-2560.webp';
const daymarkImage = '/media/daymark-4x3-7680.webp';
const extraMedia = [
  [
    'Sano',
    sanoImage,
    sanoSite,
    'White Sano wordmark over a painted sunset framed by a stone arcade',
    '/media/sano-4x3-768.webp 768w, /media/sano-4x3-1280.webp 1280w, /media/sano-4x3-1920.webp 1920w',
  ],
  [
    'Sano Website',
    sanoWebsiteImage,
    sanoSite,
    'Sano website hero with a Golden Gate Bridge illustration and white typography',
    '/media/sano-web-design-hero-768.webp 768w, /media/sano-web-design-hero-1280.webp 1280w, /media/sano-web-design-hero-1920.webp 1920w',
    '16/9',
  ],
  [
    'Daymark Website',
    '/media/daymark-website-hero-7680.webp',
    'https://getdaymark.vercel.app/',
    'Daymark website hero with white typography over a painted sunset framed by an arch',
    '/media/daymark-website-hero-768.webp 768w, /media/daymark-website-hero-1280.webp 1280w, /media/daymark-website-hero-1920.webp 1920w',
    '16/9',
    ['/media/daymark-website-hero-2560.webp 2560w', '/media/daymark-website-hero-3840.webp 3840w'],
  ],
  [
    'Daymark Logo',
    daymarkImage,
    'https://x.com/adiarya05/status/2128430388255289823?a=qupiLCkihwxuGMHyOXI&amp;s=20',
    'White Daymark wordmark over an illustrated sunset landscape with cypress trees',
    '/media/daymark-4x3-768.webp 768w, /media/daymark-4x3-1280.webp 1280w, /media/daymark-4x3-1920.webp 1920w',
  ],
  [
    'ChatGPT Home Concept',
    '/media/chatgpt-home-concept-3840.webp',
    'https://x.com/adiarya05/status/2123719176288374971?a=tBvr7WMoqc8e53GH3nY&amp;s=20',
    'ChatGPT home interface concept with a blue gradient, translucent controls, and Ready when you are on a neutral gray background',
    '/media/chatgpt-home-concept-960.webp 960w, /media/chatgpt-home-concept-1920.webp 1920w, /media/chatgpt-home-concept-3840.webp 3840w',
  ],
  ['Scroll Controls', '/media/scroll-controls.webp', '/media/scroll-controls.webp', 'Orange Back to top and clear glass Scroll down buttons on a gray background'],
  ['Codex Usage Menu Bar', '/media/codex-usage-menu-bar.webp', 'https://github.com/AdiArya05/codex-usage-menu-bar', 'Codex Usage in the macOS menu bar, showing weekly usage and reset credits in a glass popover'],
];
// Earlier Work pieces, in their own group so the current lineup keeps its order.
const restoredMedia = [
  ['Catch Nearby', '/media/catch-map-4k.webp', catchApp, 'Catch nearby bus stops map on an iPhone'],
  ['Soja Onboarding', '/media/soja-welcome-framed-4k.webp', sojaSite, 'Soja onboarding on an iPhone with an amber background and Apple sign-in'],
  ['Soja Recovery Overview', '/work/soja/media/final-overview.webp', sojaSite, 'Soja’s daily recovery timeline with scheduled wake-up, bright light and first meal times'],
];
const stillTile = async ([title, src, href, alt, srcset, aspectRatio, viewerVariants]) => {
  const {width, height, srcset: generated} = srcset
    ? await sharp(path.join(dist, src)).metadata()
    : await responsive(src);
  let viewer = '';
  if (width === 7680) {
    const larger = viewerVariants ?? (await responsive(src, [2560, 3840])).variants;
    const candidates = [srcset.split(', ').at(-1), ...larger].join(', ');
    viewer = ` data-viewer-srcset="${candidates}" data-full-resolution`;
  }
  const image = `<img class="card-media" src="${src}" width="${width}" height="${height}" alt="${alt}" loading="lazy" decoding="async"${responsiveAttrs(srcset || generated)}${viewer}>`;
  const frame = aspectRatio ? ` style="aspect-ratio:${aspectRatio}"` : '';
  return `<article class="exploration" data-title="${title}" ${projectDetails(title, href)} style="--work-ratio:${width}/${height}">
    <button class="preview-open" type="button" aria-haspopup="dialog" aria-label="Open ${title} preview"${frame}>${image}</button>
  </article>`;
};
const extraFeed = await Promise.all(extraMedia.map(stillTile));
const restoredFeed = await Promise.all(restoredMedia.map(stillTile));
const [wayAutoMockup, klickyMockup] = await Promise.all([
  ['WayAuto Icon Mockup', '/media/wayauto-mockup-detail.webp', '/work/wayauto/', 'WayAuto’s white coupe app icon in a blue dock'],
  ['Klicky Icon Mockup', '/media/klicky-mockup-detail.webp', 'https://x.com/adiarya05/status/2121064745893810435', 'Klicky’s black K key on a green circuit board in a glass dock'],
].map(stillTile));

const recoveryIndex = phoneCards.findIndex(card => attribute(card, 'data-title') === 'Soja Recovery');
const [sano, sanoWebsite, daymarkWebsite, daymarkLogo, chatHomeConcept, scrollControls, codexUsage] = extraFeed;
const landscapeMotionTile = (title, poster, source, href, width = 3840, height = 2880, sharedTile) => {
  const compatibility = title === 'Liquid Glass Water Slider' ? ' data-fallback-src="/media/liquid-glass-water-slider-updated-4k60.mp4" data-codec="hvc1"' : '';
  const video = `<video${compatibility} class="card-media" width="${width}" height="${height}" poster="${poster}" data-src="${source}" data-name="${title}" preload="none" muted loop playsinline disablepictureinpicture tabindex="-1" aria-hidden="true"></video>`;
  return motionTile(title, `data-title="${title}"`, video, href, sharedTile);
};
const dot = await landscapeMotionTile(dotTitle, dotPoster, '/media/dot-iphone-assistant-4k.mp4', 'https://x.com/adiarya05/status/2119647006507598210');
const modelPicker = await landscapeMotionTile('Model Picker', '/media/model-picker-poster-4k.webp', '/media/model-picker-4k60.mp4', 'https://model-orbit.vercel.app/', 3840, 2160);
const liquidWaterSlider = await landscapeMotionTile('Liquid Glass Water Slider', '/media/liquid-glass-water-slider-updated-poster-4k.webp', '/media/liquid-glass-water-slider-updated-8k60.mp4', 'https://liquid-glass-water-slider.vercel.app/', 7680, 4320);
const dotSplitScreen = await landscapeMotionTile('Split Screen on iPhone', '/media/dot-split-screen-poster-4k.webp', '/media/dot-split-screen-4k60.mp4', 'https://x.com/adiarya05/status/2120347912890892565');
const liquidGlass = await landscapeMotionTile(
  'Liquid Glass Button Interaction',
  '/media/liquid-glass-button-interaction-matched-4k.webp',
  '/media/liquid-glass-button-interaction-4k60.mp4?v=matched-background',
  'https://x.com/adiarya05/status/2122124177226481913',
);
const musicPlayer = await landscapeMotionTile(
  'Music Player',
  '/media/spotify-player-motion-4k.webp',
  '/media/spotify-player-motion.mp4?v=4k-stream',
  `${portfolioSource}/world-times.js`,
);
const vaultBlueprint = await landscapeMotionTile('Vault Blueprint Film', '/media/vault-blueprint-film-detail.webp',
  '/media/vault-blueprint-8s.mp4', vaultIcon, 1600, 1199, '/media/vault-blueprint-tile.mp4');
const [incomeSlider, catchLiveActivity, ...remainingFeed] = catalogFeed.filter((_, index) => index !== recoveryIndex);
const liveBoard = remainingFeed.find(card => attribute(card, 'data-title') === 'Catch Live Board');
const lead = (tile, priority = '') => tile.replace('loading="lazy"', `loading="eager" data-work-lead${priority}`);
const sailorfy = remainingFeed.find(card => attribute(card, 'data-title') === 'Sailorfy');
const [catchNearby, sojaOnboarding, sojaOverview, ...remainingRestored] = restoredFeed;
const workFeed = [
  lead(catchLiveActivity, ' fetchpriority="high"'), lead(daymarkWebsite), dot,
  wayAutoMockup, sanoWebsite, vaultBlueprint, liquidWaterSlider, daymarkLogo, sailorfy, modelPicker, liveBoard, sano,
  klickyMockup, dotSplitScreen, liquidGlass, incomeSlider, chatHomeConcept, catalogFeed[recoveryIndex],
  codexUsage, scrollControls, sojaOnboarding, musicPlayer, catchNearby, sojaOverview,
  ...remainingFeed.filter(card => card !== liveBoard && card !== sailorfy), ...remainingRestored,
];

const indexPath = path.join(dist, 'index.html');
const index = await fs.readFile(indexPath, 'utf8');
const identityMarker = /<!-- portfolio-identity:start -->\n([\s\S]*?)\s*<!-- portfolio-identity:end -->/;
const identity = index.match(identityMarker)[1]
  .replace(/^ {2}/gm, '')
  .replace('<h1 class="intro-name" id="intro-name">', '<p class="intro-name">')
  .replace('</h1>', '</p>');
const mobileIdentity = identity.replace('class="portfolio-introduction"', 'class="portfolio-introduction mobile-portfolio-introduction"');

const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>Work — Aditya Arya</title>
  <meta name="description" content="Interfaces, websites and motion studies by Aditya Arya." />
  <meta name="theme-color" content="#fafafa" />
  <link rel="icon" href="/media/aditya-arya-icon.png?v=20261206-portrait" />
  <link rel="canonical" href="https://adiarya.com/work" />
  <script src="/media-motion.js?v=20261206-viewer-polish" defer></script>
  <script src="/media-dialog.js?v=20261206-full-article" defer></script>
  <link rel="stylesheet" href="/typography.css?v=20261115-thin-cursor" />
  <link rel="stylesheet" href="/work/case-study.css?v=20261206-article-page" />
  <link rel="stylesheet" href="/world-times.css?v=20261019-v17" />
  <link rel="stylesheet" href="/interface-controls.css?v=20261019-v26" />
  <link rel="stylesheet" href="/work/reading-toolbar.css?v=20261019-v25" />
  <link rel="stylesheet" href="/explorations/explorations.css?v=20261206-catch-viewer" />
  <script src="/media-sounds.js?v=20261021-v28" defer></script>
  <script src="/interface-sounds.js?v=20261022-v28" defer></script>
  <script src="/world-times.js?v=20261201-spotify-history" defer></script>
  <script src="/work-availability.js?v=20261130-island-settle" defer></script>
  <script src="/explorations/explorations.js?v=20261206-work-spacing" defer></script>
  <script src="/motion-gallery.js?v=20261201-retina-video" defer></script>
  <script src="/story-glass.js?v=20261019-v22" defer></script>
  <link rel="stylesheet" href="/media-dialog.css?v=20261022-v1" />
  <link rel="stylesheet" href="/media-motion.css?v=20261206-media-viewer" />
  <link rel="stylesheet" href="/portfolio-pages.css?v=20261206-equal-work-columns" />
  <script type="module">
    const platform = navigator.userAgentData?.platform || navigator.platform;
    if (/^Mac/i.test(platform) && !navigator.maxTouchPoints) {
      import('/portrait-motion.mjs?v=20261206-mac-release');
    }
  </script>
  <link rel="stylesheet" href="/work-availability.css?v=20261130-matching-pill" />
  <script src="/back-to-top.js?v=3" defer></script>
  <script src="/portfolio-nav.js?v=20261117-name-visibility" defer></script>
  <script src="/fluid-buttons.js?v=5" defer></script>
  <script src="/scroll-blur.js?v=20261121" defer></script>
</head>
<body class="reading-page explorations-view portfolio-section">
  ${toolbar.replace('href="/work/">Work', 'href="/work/" aria-current="page">Work').replace('href="/stories/" aria-current="page"','href="/stories/"')}
${identity}
  <main id="explorations" class="explorations-page">
    <header class="explorations-header">
      <h1>Work</h1>
    </header>
    <section class="explorations-feed work-collage" aria-label="Selected work">
      ${workFeed.join('\n      ')}
    </section>
    <section class="work-contact" aria-label="Get in touch">
      <p>That's the work. If you made it this far, let's talk.</p>
      <p>2 slots open this month for new projects.</p>
      <div class="work-contact-actions">
        <a data-liquid-glass href="https://cal.com/aditya-arya/design">Book a call</a>
        <a data-liquid-glass href="mailto:adityaarya1021@gmail.com">Email</a>
        <a data-liquid-glass href="https://x.com/adiarya05" aria-label="X"></a>
      </div>
    </section>
    <footer class="explorations-footer"><a class="back-link" data-liquid-glass href="/"><svg class="glass-symbol" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.5" fill="currentColor"/><path d="M17 12H7m4-4-4 4 4 4" fill="none" stroke="white" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Back to home</span></a></footer>
  </main>
  <dialog id="media-viewer" aria-labelledby="work-viewer-title" autofocus>
    <div class="viewer-stage">
      <img id="modal-image" alt="" hidden />
      <video id="modal-video" muted loop playsinline disablepictureinpicture hidden aria-label="Animation playback"></video>
      <button class="viewer-original" type="button" hidden>Load 8K</button>
    </div>
    <section class="modal-details viewer-details">
      <img class="viewer-icon" alt="" width="36" height="36" hidden />
      <div class="viewer-copy">
        <h2 id="work-viewer-title"></h2>
        <p class="viewer-description" hidden></p>
      </div>
      <div class="viewer-actions" hidden>
        <a class="viewer-action" hidden><span></span><span aria-hidden="true">→</span></a>
        <a class="viewer-action viewer-case-study" hidden>Case study <span aria-hidden="true">→</span></a>
      </div>
    </section>
    <button class="viewer-close" type="button" aria-label="Close project preview"><span class="viewer-touch-label" aria-hidden="true">×&nbsp; Close</span><span class="viewer-key-label" aria-hidden="true">Esc to cancel</span></button>
  </dialog>
</body>
</html>
`;

await fs.mkdir(path.join(dist, 'explorations'), {recursive:true});
await fs.writeFile(path.join(dist, 'work/index.html'), html);
console.log(`Built Work gallery with ${workFeed.length} media tiles.`);

await fs.writeFile(path.join(dist, 'explorations/index.html'), `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex"><meta http-equiv="refresh" content="0; url=/work/"><title>Work — Aditya Arya</title></head>
<body><a href="/work/">Continue to Work</a></body></html>\n`);

async function optimizeSectionImages(page, section) {
  const main = page.match(/<main\b[\s\S]*?<\/main>/)[0];
  const icons = section === 'icons';
  const widths = icons ? [384, 640, 896, 1280] : undefined;
  const images = await Promise.all([...main.matchAll(/<img\b[^>]*>/g)].map(async ([image]) => {
    let sizes = '(max-width: 700px) 1px, (max-width: 1320px) 55vw, 660px';
    if (icons) sizes = image.includes('class="klicky-icon"')
      ? '(max-width: 1320px) 37vw, 455px' : '(max-width: 1320px) 33vw, 390px';
    const {srcset} = await responsive(attribute(image, 'src'), widths);
    const base = image.replace(/ (?:srcset|sizes|loading)="[^"]*"/g, '');
    return [image, base.replace(/>$/, ` loading="lazy"${responsiveAttrs(srcset, sizes)}>`)];
  }));
  const updated = new Map(images);
  return page.replace(main, () => main.replace(/<img\b[^>]*>/g, image => updated.get(image)));
}

// The home document owns the tabs. Keep the individual documents as direct-link fallbacks.
const linkedSections = await Promise.all([['stories', identity], ['icons', mobileIdentity]].map(async ([name, markup]) => {
  const file = path.join(dist, name, 'index.html');
  const page = await optimizeSectionImages((await fs.readFile(file, 'utf8')).replace(identityMarker,
    () => `<!-- portfolio-identity:start -->\n${markup}\n  <!-- portfolio-identity:end -->`), name);
  await fs.writeFile(file, page);
  return [name, page];
}));
const panels = await Promise.all([
  ['work', html],
  ...linkedSections,
].map(async ([name, page]) => {
  const main = page.match(/<main\b[\s\S]*?<\/main>/)[0]
    .replace('<main ', `<main data-portfolio-panel="${name}" aria-label="${name === 'stories' ? 'Explorations' : name[0].toUpperCase() + name.slice(1)}" hidden `)
    .replace(/<header class="explorations-header">[\s\S]*?<\/header>\s*/, '')
    .replace(/<h1>[^<]+<\/h1>\s*/, '')
    .replace('data-liquid-glass href="/">','data-liquid-glass href="#index">')
    .replaceAll(/loading="eager" data-work-lead( fetchpriority="high")?/g, 'loading="lazy" data-work-lead$1');
  if (name !== 'work') return main;
  const dialog = page.match(/<dialog\b[\s\S]*?<\/dialog>/)[0].replaceAll('id="modal-', 'id="work-modal-');
  return `${main}\n    ${dialog}`;
}));
await fs.writeFile(indexPath, index.replace(
  /<!-- portfolio-tabs:start -->[\s\S]*?<!-- portfolio-tabs:end -->/,
  `<!-- portfolio-tabs:start -->\n    ${panels.join('\n    ')}\n    <!-- portfolio-tabs:end -->`
));
