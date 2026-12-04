import { api } from './api-client.js';
import { loadEditor } from './editor-loader.js';
import { revealPage, startupError } from './page-startup.js';
import { createDocument } from './model.js';
import { ROUND_MS, ROUND_MINUTES, clockLabel, remainingTime } from './timed-game.js';
import { loadTimedSession, saveTimedSession, checkTimedStorage } from './timed-storage.js';
import { downloadTimedCard, shareTimedCard } from './timed-card.js';
import { submissionFits } from './upload-limits.js';
import { timedFigure, timedSequence } from './timed-view.js';

const $ = selector => document.querySelector(selector);
let editor, session, entry, runningAt = 0, remainingAtStart = 0, busy = false, releaseGame, resuming = false, away = false;
function element(tag,text,className) { const node = document.createElement(tag); if(text)node.textContent=text; if(className)node.className=className; return node; }
const panel = $('#page-content');
const title = $('#page-heading'); title.textContent = 'three little drawings';
const content = element('div',null,'timed-content'); panel.querySelector('.empty-state').replaceWith(content);
const notice = element('p',null,'reading-copy'); notice.setAttribute('role','status'); panel.append(notice);
function report(error) { if(error?.name !== 'AbortError') notice.textContent = error?.message || 'could not save this timed game. Keep this page open and try again.'; }
function button(label,action,parent=content) {
  const node = element('button',label,'web-button site-button'); node.type='button';
  node.onclick = async () => { if(busy)return; busy=true; node.disabled=true; try { await action(); } catch(error) { report(error); } finally {busy=false;node.disabled=false;} };
  parent.append(node); return node;
}
function timeLeft() { return session.phase === 'running' ? remainingTime(remainingAtStart,runningAt,performance.now()) : session.remaining; }
async function persist() {
  if(!session)return;
  session.document = editor.timedDocument();
  await saveTimedSession({...session,remaining:timeLeft()});
  const status=$('#save-status');if(status && status.textContent!=='draft saved')status.textContent='draft saved';
}
function backgroundSave() { persist().catch(error => { pause(false);const status=$('#save-status');if(status)status.textContent='saving unavailable';report(error); }); }
let clock, pauseButton;
const timerBar = element('div',null,'timed-clock-bar');
const clockFace=element('div',null,'timed-clock-face');
const clockCaption=element('span','time left','timed-clock-caption');
const clockTrack=element('div',null,'timed-clock-track');clockTrack.setAttribute('aria-hidden','true');
clockTrack.append(element('span',null,'timed-clock-ink'),element('span',null,'timed-clock-pencil'));
const timerStatus = element('span');timerStatus.setAttribute('role','status');timerStatus.className='timed-pause-status';
clock = element('span',clockLabel(ROUND_MS),'timed-clock'); clock.setAttribute('role','timer'); clock.setAttribute('aria-label','time remaining'); clock.setAttribute('aria-live','off');
pauseButton = element('button','pause','web-button site-button'); pauseButton.type='button';
pauseButton.onclick = () => { if(session.phase==='running') pause(); else resume().catch(report); };
const finishButton = element('button',null,'web-button site-button timed-finish-round');
finishButton.type = 'button';
finishButton.setAttribute('aria-label','finish round early');
finishButton.title = 'finish round early';
finishButton.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 21V4"/><path d="M5 5c5-4 9 4 15 0v10c-6 4-10-4-15 0" fill="#fff"/></svg>';
finishButton.onclick = () => finishRound({early:timeLeft()>0}).catch(report);
clockFace.append(clockCaption,clock);
timerBar.append(clockFace,pauseButton,finishButton,clockTrack,timerStatus);
function showClock() {
  timerBar.hidden = !session || !['running','paused'].includes(session.phase);
  finishButton.disabled = timerBar.hidden;
  if(!session)return;
  const remaining=timeLeft();
  const label=clockLabel(remaining);if(clock.textContent!==label)clock.textContent=label;
  timerBar.style.setProperty('--remaining',String(remaining / ROUND_MS));
  timerBar.dataset.state=session.phase;
  const caption=`round ${session.round+1} · time left`;if(clockCaption.textContent!==caption)clockCaption.textContent=caption;
  const action=session.phase === 'running' ? 'pause' : 'resume';if(pauseButton.textContent!==action)pauseButton.textContent=action;
  const status=session.phase==='paused'?'paused':'';
  if(timerStatus.textContent!==status)timerStatus.textContent=status;
}
function moveClock() {
  const focus = $('.drawing-focus[open]');
  const parent = focus?.querySelector('.focus-info') || $('.mobile-sketch-info .focus-info') || $('.studio-top');
  if(parent && timerBar.parentNode!==parent) parent.append(timerBar);
}
function pause(save=true) {
  if(session?.phase !== 'running')return;
  session.remaining = timeLeft(); session.phase = 'paused'; editor.lockDrawing(true);
  if(session.remaining===0) { finishRound().catch(report); return; }
  showClock(); notice.textContent = 'paused. Resume when you’re ready.';
  if(save)backgroundSave();
}
async function resume() {
  if(resuming || away || document.hidden || !session || session.phase!=='paused')return;
  resuming=true;
  try {
  // Persist the paused checkpoint before accepting new marks.
  await persist();
  if(away || document.hidden || session.phase!=='paused')return;
  remainingAtStart = session.remaining; runningAt = performance.now(); session.phase='running';
  editor.lockDrawing(false); notice.textContent=''; showClock();
  } finally {resuming=false;}
}
async function finishRound({ early = false } = {}) {
  if(!session || !['running','paused'].includes(session.phase))return;
  session.remaining=0; editor.lockDrawing(true);
  const image = editor.timedImage(); session.images[session.round]=image;
  if(session.round===2) session.phase='complete';
  else { session.round++; session.phase='between'; session.remaining=ROUND_MS; }
  finishButton.disabled = true;
  let saveError;
  try { await persist(); } catch(error) { saveError=error; }
  $('.drawing-focus[open]')?.close();
  $('.studio').hidden=true; $('.intro').hidden=true; timerBar.hidden=true;
  if (!early) {
    notice.textContent='time’s up!';
    content.replaceChildren(element('h2','time’s up!','timed-times-up'));
    await new Promise(resolve => setTimeout(resolve,matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 900));
  }
  renderSession();
  const heading=content.querySelector('h2') || title;heading.tabIndex=-1;heading.focus({preventScroll:true});
  if(saveError)report(new Error(session.phase==='complete' ? 'could not save this trio on your device. Keep this page open and download your card.' : 'could not save this round on your device. Keep this page open and free some storage before continuing.'));
}
function shareControls(target,data) {
  const actions=element('div',null,'timed-review-actions');target.append(actions);
  button('download card',() => downloadTimedCard(data),actions);
  button('share image',() => shareTimedCard(data),actions);
  if(data.published) {
    const link=element('a','open drawing link','web-button site-button');link.href=data.url;actions.append(link);
    button('copy link',async()=>{ await navigator.clipboard.writeText(new URL(data.url,location.origin).href);notice.textContent='link copied'; },actions);
  }
  return actions;
}
function renderSession() {
  content.replaceChildren(); notice.textContent=''; showClock();
  if(session.phase==='complete') {
    title.textContent='your three little drawings';
    content.append(timedSequence(session.images,entry.prompts));
    const actions=shareControls(content,{...entry,images:session.images});
    if(!entry.published) button('publish to gallery',async()=>{
      if(!confirm('Publish all three drawings? They will be public and final.'))return;
      for(let i=0;i<3;i++) {
        const payload={image:session.images[i]};
        if(!submissionFits(payload))throw new Error('one drawing is too large to upload. Your trio is still saved on this device.');
        notice.textContent=`saving drawing ${i+1} of 3…`;
        await api(`/api/timed/entries/${entry.id}/round/${i}`,payload);
      }
      entry=await api(`/api/timed/entries/${entry.id}/publish`,{});renderSession();
    },actions);
    return;
  }
  if(session.phase==='between') {
    title.textContent=`round ${session.round+1} of 3`;
    if(session.round)content.append(timedFigure(session.images[session.round-1],entry.prompts[session.round-1],session.round-1));
  content.append(element('h2',entry.prompts[session.round]),element('p',`${ROUND_MINUTES} minutes. Pause whenever you need.`,'reading-copy'));
    let choice;
    if(session.round) {
      const field=element('fieldset');field.append(element('legend','your next canvas'));
      for(const [value,label] of [['keep','keep drawing'],['fresh','start fresh']]) {
        const wrapper=element('label'),input=document.createElement('input');input.type='radio';input.name='next-canvas';input.value=value;input.checked=value==='keep';wrapper.append(input,document.createTextNode(label));field.append(wrapper);
      }
      content.append(field);choice=field;
    }
    button('start drawing',async()=>{
      if(!session.round || choice?.querySelector('input:checked')?.value==='fresh')await editor.restoreTimedDocument(createDocument());
      session.phase='paused';session.remaining=ROUND_MS;await persist();showStudio();await resume();
      $('.studio').scrollIntoView({block:'start'});$('#canvas').focus({preventScroll:true});
    });
  } else { showStudio(); }
}
function showStudio() {
  content.replaceChildren(element('p',`round ${session.round+1} of 3 · ${entry.date}`,'reading-copy'));
  $('.intro').hidden=false;$('.studio').hidden=false;
  $('.intro').replaceChildren();const heading=element('div',null,'daily-heading');
  const text=element('div');text.append(element('p',entry.date,'prompt-date'),element('h1',entry.prompts[session.round]));heading.append(text);$('.intro').append(heading);
  $('#drawing-heading').textContent=`round ${session.round+1}: ${entry.prompts[session.round]}`;
  $('.studio-title').textContent=`round ${session.round+1} of 3`;
  editor.lockDrawing(session.phase!=='running'); moveClock();showClock();
}
async function openEntry(next) {
  if(next.removed)throw new Error(next.reason || 'this trio was removed from the gallery.');
  if(next.published) { location.assign(next.url);return; }
  if(!navigator.locks)throw new Error('this browser cannot safely protect a timed game across tabs. Please use a current browser.');
  const acquired = await new Promise((resolve,reject)=>{
    navigator.locks.request(`sketchlet-timed:${next.id}`,{ifAvailable:true},async lock=>{
      if(!lock){resolve(false);return;}
      resolve(true);await new Promise(release=>{releaseGame=release;});
    }).catch(reject);
  });
  if(!acquired)throw new Error('this game is already open in another tab. Close that tab, then try again.');
  entry=next;
  try {
  const saved=await loadTimedSession(next.id);
  if(!saved && !next.created && next.date!==today.date)throw new Error('this unfinished game lives on the device where it was started.');
  if(!saved && !next.created)throw new Error('the saved canvas is unavailable on this device. This daily game cannot be restarted.');
  editor ||= await loadEditor();await editor.setTimedDay(entry.date);
  session=saved || {id:entry.id,date:entry.date,round:0,phase:'between',remaining:ROUND_MS,roundMs:ROUND_MS,images:[],document:createDocument()};
  if(session.phase==='running')session.phase='paused';
  await editor.restoreTimedDocument(session.document);editor.lockDrawing(true);
  editor.onDocumentChange(backgroundSave);
  editor.onBeforeEdit(() => {
    if(session.phase !== 'running')return false;
    if(timeLeft()===0){finishRound().catch(report);return false;}
    return true;
  });
  await persist();
  new MutationObserver(moveClock).observe($('.drawing-focus'),{attributes:true,attributeFilter:['open']});
  $('.drawing-focus').addEventListener('close',moveClock);
  matchMedia('(max-width:760px), (min-width:761px) and (max-width:1100px) and (orientation:portrait)').addEventListener('change',moveClock);
  renderSession();
  } catch(error) { releaseGame?.();throw error; }
}
let today;
async function start() {
  today=await api('/api/timed/today');
  content.replaceChildren(element('p',`Three drawings. ${ROUND_MINUTES} minutes each. One idea that grows with every round.`,'reading-copy'));
  const current=today.entries.find(item=>item.date===today.date);
  if(current?.removed)content.append(element('p',current.reason || 'today’s trio was removed from the gallery.','reading-copy'));
  else if(current)button(current.published?'see today’s trio':'continue today’s game',()=>openEntry(current));
  else button('play today',async()=>{await openDraftCheck();const next=await api('/api/timed/start',{});await openEntry(next);});
  for(const older of today.entries.filter(item=>item.date!==today.date))button(`continue ${older.date}`,()=>openEntry(older));
  content.append(element('p','Unfinished games stay on this device. Finish with the guest or account you start with.','reading-copy'));
  await revealPage();
}
async function openDraftCheck() {
  // Require working storage before reserving a nonrepeatable daily game.
  if(!navigator.locks)throw new Error('this browser cannot safely protect a timed game across tabs. Please use a current browser.');
  try { await checkTimedStorage(); } catch { throw new Error('this game needs working draft storage. Please allow storage for sketchlet and free some space before starting.'); }
}
setInterval(()=>{
  if(session?.phase!=='running')return;
  showClock();if(timeLeft()===0)finishRound().catch(report);
},100);
setInterval(()=>{if(session?.phase==='running')backgroundSave();},1000);
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
window.addEventListener('pagehide',()=>{pause();});
window.addEventListener('blur',()=>{away=true;pause();});
window.addEventListener('focus',()=>{away=false;});
start().catch(startupError);
