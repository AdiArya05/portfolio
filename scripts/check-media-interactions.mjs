import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const dist = new URL('../dist/', import.meta.url);
for (const file of ['index.html', 'interface-sounds.js']) {
  const source = fs.readFileSync(new URL(file, dist), 'utf8');
  const from = source.indexOf('function getAudioContext()');
  const to = source.indexOf("['pointerdown'", source.indexOf('function scheduleAudioEffect(', from));
  let now = 0, resumes = 0, resolveResume, rejectResume, options;
  const context = {state:'running',resume() {
    resumes++;
    return new Promise((resolve,reject) => {resolveResume = () => {context.state='running';resolve();}; rejectResume=reject;});
  }};
  const sandbox = {window:{AudioContext:function(input){options=input;return context;}},
    document:{documentElement:{dataset:{}}},navigator:{userActivation:{hasBeenActive:true}},performance:{now:()=>now}};
  vm.createContext(sandbox);
  vm.runInContext(`let audioContext = null, audioResumePromise = null;${source.slice(from,to)}`, sandbox);
  const schedule = sandbox.scheduleAudioEffect;
  let played = 0;
  schedule(() => played++);
  assert.equal(played,1,`${file}: warm effects must start synchronously`);
  assert.equal(options.latencyHint,'interactive');
  context.state='suspended';
  schedule(() => played++);schedule(() => played++);
  assert.equal(resumes,1,`${file}: suspended effects share a resume`);
  resolveResume();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(played,3);
  context.state='suspended';schedule(() => played++);now=601;resolveResume();
  await new Promise(resolve=>setImmediate(resolve));assert.equal(played,3,'discard stale sound after delayed activation');
  context.state='suspended';schedule(() => played++);rejectResume(new Error('blocked'));
  await new Promise(resolve=>setImmediate(resolve));assert.equal(played,3,'failed resume is silent and recoverable');
  schedule(() => played++);resolveResume();await new Promise(resolve=>setImmediate(resolve));assert.equal(played,4);
}
let finishClose, closingCalls=0, resets=0;
const events={},classes=new Set();
const dialog={open:false,classList:{add:x=>classes.add(x),remove:x=>classes.delete(x),contains:x=>classes.has(x)},addEventListener:(name,fn)=>events[name]=fn,
 showModal(){this.open=true;},close(){this.open=false;events.close();}};
const window={addEventListener(){},removeEventListener(){},PortfolioMediaMotion:{create:()=>({open(){},close(done){finishClose=done;},reset(){resets++;}})}};
vm.runInNewContext(fs.readFileSync(new URL('media-dialog.js',dist),'utf8'),{window});
const motion=window.PortfolioDialogMotion(dialog,()=>closingCalls++);
motion.open();motion.close();motion.close();
assert.equal(closingCalls,1,'rapid dismissal only emits one sound');assert(dialog.open,'keep top layer during exit');assert(classes.has('is-closing'));
finishClose();assert(!dialog.open);assert(!classes.has('is-closing'));assert.equal(resets,1);
motion.open();let prevented=false;events.cancel({preventDefault:()=>prevented=true});assert(prevented);finishClose();assert(!dialog.open);
// Exercise the actual spring and its cancellation/cleanup with a lightweight WAAPI model.
let reduce=false, squircle=false, latestTimer, animationProgress=0, sourceFit='contain';
let sourceBox={left:800,top:200,width:200,height:150,bottom:350};
const animations=[], source={isConnected:true,style:{visibility:''},getBoundingClientRect:()=>sourceBox,closest:()=>null};
const panelClasses=new Set();
const panel={style:{},querySelector:()=>null,classList:{add:x=>panelClasses.add(x),remove:x=>panelClasses.delete(x)},
 getBoundingClientRect:()=>({left:200,top:80,width:800,height:600}),
 animate(frames,options){const animation={frames,options,cancelled:false,effect:{getComputedTiming:()=>({progress:animationProgress})},finished:new Promise(()=>{}),cancel(){this.cancelled=true;}};animations.push(animation);return animation;}};
const cover={style:{},setAttribute(){},removed:false,remove(){this.removed=true;},getContext:()=>({drawImage(){}})};
vm.runInNewContext(fs.readFileSync(new URL('media-motion.js',dist),'utf8'),{window,innerHeight:900,
 document:{createElement:()=>cover},
 CSS:{supports:()=>squircle},
 matchMedia:()=>({matches:reduce}),getComputedStyle:element=>({borderRadius:'20px',transform:'none',objectFit:element===source?sourceFit:'contain',objectPosition:'20% 50%'}),
 setTimeout:fn=>{latestTimer=fn;return 1;},clearTimeout(){}});
assert.equal(window.PortfolioMediaMotion.duration,360);
assert.equal(window.PortfolioMediaMotion.springAt(0),0);assert.equal(window.PortfolioMediaMotion.springAt(1),1);
assert(window.PortfolioMediaMotion.springAt(.2)>.3,'respond immediately rather than easing in slowly');
let completed=0;const morph=window.PortfolioMediaMotion.create(panel);
morph.open(source);assert.equal(source.style.visibility,'hidden');assert.equal(animations[0].frames.length,61);
assert(animations[0].frames[0].transform.includes('600px,120px'));assert.equal(animations[0].options.duration,360);
const staleFinish=latestTimer;
morph.close(()=>completed++);assert(animations[0].cancelled);staleFinish();assert.equal(completed,0,'cancelled opening cannot finish a closing transition');
latestTimer();assert.equal(completed,1);assert.equal(source.style.visibility,'');
reduce=true;morph.open(source);morph.close(()=>completed++);assert.equal(completed,2,'reduced motion completes immediately');
reduce=false;morph.open(source);sourceBox={...sourceBox,top:-600,bottom:-450};morph.close(()=>completed++);assert.equal(completed,3,'offscreen origin closes without a broken flight');
assert.equal(source.style.visibility,'');
// A portrait recording inside a wide viewer must not squash as it leaves its tile.
sourceBox={left:800,top:200,width:200,height:200*4/3,bottom:200+200*4/3};
source.width=1080;source.height=1440;
const fittedVideo={width:1080,height:1440,getBoundingClientRect:()=>({left:200,top:80,width:800,height:500,bottom:580})};
panel.querySelector=selector=>selector.includes('video:not')?fittedVideo:null;
const videoMorph=window.PortfolioMediaMotion.create(panel);videoMorph.open(source);
const scales=animations.at(-1).frames[0].transform.match(/scale\(([^,]+),([^\)]+)\)/);
assert(Math.abs(Number(scales[1])-Number(scales[2]))<1e-10,'letterboxed video retains its aspect ratio at the thumbnail');
videoMorph.reset();assert.equal(source.style.visibility,'');
// Closing a cropped Work preview mid-flight keeps its exact transform and mask.
sourceFit='cover';
source.width=1920;source.height=1080;
sourceBox={left:800,top:200,width:300,height:225,bottom:425};
fittedVideo.width=1920;fittedVideo.height=1080;
const workMorph=window.PortfolioMediaMotion.create(panel,{openDuration:280,closeDuration:220,fitCover:true});
let opened=0, closed=0;
workMorph.open(source,()=>opened++);
const entry=animations.at(-1);
assert.equal(entry.options.duration,280);
const coverScales=entry.frames[0].transform.match(/scale\(([^,]+),([^\)]+)\)/);
assert(Math.abs(Number(coverScales[1])-Number(coverScales[2]))<1e-10,'cropped thumbnail must not stretch');
const staleOpen=latestTimer;
animationProgress=.25;
workMorph.close(()=>closed++);
const exit=animations.at(-1);
assert.equal(exit.options.duration,220);
assert.equal(exit.frames[0].transform,entry.frames[15].transform);
assert.equal(exit.frames[0].clipPath,entry.frames[15].clipPath);
staleOpen();assert.equal(opened,0);
latestTimer();assert.equal(closed,1);assert.equal(source.style.visibility,'');
workMorph.open(source,()=>opened++);
const reversing=animations.at(-1);
let reversed=false, rate=0;
reversing.reverse=()=>{reversed=true;};
reversing.updatePlaybackRate=value=>{rate=value;};
workMorph.close(()=>closed++);
assert.equal(animations.at(-1),reversing,'quick dismissal reuses the current animation');
assert(reversed);
assert.equal(rate,-280/220);
latestTimer();assert.equal(opened,0);assert.equal(closed,2);assert.equal(source.style.visibility,'');
// The squircle eases in viewport pixels, independently of spring overshoot.
squircle=true;
const smoothMorph=window.PortfolioMediaMotion.create(panel,{openDuration:280,closeDuration:220,fitCover:true});
smoothMorph.open(source);
const visibleRadii=animations.at(-1).frames.map(frame => {
  const scales=frame.transform.match(/scale\(([^,]+),([^\)]+)\)/);
  return parseFloat(frame.borderRadius)*Math.min(Number(scales[1]),Number(scales[2]));
});
assert(visibleRadii.every(radius=>Math.abs(radius-20)<.0001),'screen-space rounding stays stable while the preview scales');
smoothMorph.reset();
// Keep the original spring and preserve its last frame through native dialog removal.
source.tagName='VIDEO';
let sourceTime=2, seeks=0, dismissed=0;
Object.defineProperty(source,'currentTime',{get:()=>sourceTime,set:value=>{sourceTime=value;seeks++;}});
fittedVideo.currentTime=6;
smoothMorph.open(source);
latestTimer();
smoothMorph.close(()=>{assert(!landing.cancelled,'preserve the thumbnail-sized frame through dialog removal');dismissed++;});
const landing=animations.at(-1);
const x=landing.frames.map(frame=>parseFloat(frame.transform.split('(')[1]));
const distance=x.at(-1)-x[0];
const progress=x.map(position=>(position-x[0])/distance);
assert(progress.every((value,index)=>Math.abs(value-window.PortfolioMediaMotion.springAt(index/60))<.0001),
  'settled return follows the thumbnail spring');
smoothMorph.prepareReturn();
assert.equal(sourceTime,6);
assert.equal(source.style.visibility,'hidden');
latestTimer();
assert.equal(dismissed,1);
assert.equal(seeks,1,'prepare the hidden video early and avoid seeking again on reveal');
assert.equal(source.style.visibility,'');
smoothMorph.reset();
assert(landing.cancelled);
// A slow decoder uses the preview's last frame without keeping the dialog open.
source.currentSrc='/media/model-picker.mp4';
source.readyState=1;source.seeking=true;
fittedVideo.readyState=2;fittedVideo.currentTime=9;fittedVideo.videoWidth=1920;fittedVideo.videoHeight=1080;
const frameEvents=new Map();
source.addEventListener=(event,listener)=>frameEvents.set(event,listener);
source.removeEventListener=event=>frameEvents.delete(event);
const thumbnailLayer={style:{visibility:''},append(frame){this.frame=frame;}};
source.closest=selector=>selector==='.preview-open'?thumbnailLayer:null;
smoothMorph.open(source);
latestTimer();
let delayedDismissals=0;
smoothMorph.close(()=>delayedDismissals++);
const docked=animations.at(-1);
smoothMorph.prepareReturn();
latestTimer();
assert.equal(delayedDismissals,1);
assert.equal(thumbnailLayer.frame,cover);
assert.equal(cover.width,1280);
assert.equal(cover.height,720);
assert(!docked.cancelled);
smoothMorph.reset();
assert(docked.cancelled);
assert(!cover.removed,'preserve the cover after native dialog cleanup');
source.seeking=false;source.readyState=2;
frameEvents.get('seeked')();
assert(cover.removed);
assert.equal(frameEvents.size,0);
for (const route of ['work/catch/index.html','work/soja/index.html','work/index.html']) {
 const html=fs.readFileSync(new URL(route,dist),'utf8');
 const consumer=route !== 'work/index.html'?'/work/case-study.js':'/explorations/explorations.js';
 assert(html.indexOf('/media-motion.js')<html.indexOf('/media-dialog.js'),'spring must load before native adapter');
 assert(html.indexOf('/media-dialog.js')<html.indexOf(consumer),`${route}: dialog controller loads before route handler`);
}
console.log('PASS: immediate warm sounds, shared cold activation, stale/failure recovery, thumbnail spring, cancellation, source restoration, Escape and reduced motion.');
