import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { publicFile } from '../../backend/public-files.mjs';
import { renderPageShell } from '../../backend/page-shell.mjs';
import { ROUND_MS } from '../../src/timed-game.js';
import { trioPath } from '../../src/drawing-links.js';

const origin='https://sketchlet.test'; // Secure context exercises real Web Locks.
const id='11111111-1111-4111-8111-111111111111';
const entry={id,date:'2026-11-01',prompts:['a frog','a frog riding a bicycle','a frog riding a bicycle in a thunderstorm'],published:false,mine:true,images:[],url:trioPath(id,'a frog riding a bicycle in a thunderstorm')};
const pixel=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64');
async function fixture(page,state={started:false,published:false,uploads:[]}) {
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url()),path=url.pathname;
    if(url.origin!==origin)return route.abort();
    if(path==='/api/account/config')return route.fulfill({json:{enabled:false}});
    if(path==='/api/timed/today')return route.fulfill({json:{date:entry.date,entries:state.started?[{...entry,published:state.published}]:[]}});
    if(path==='/api/timed/start') {const created=!state.started;state.started=true;return route.fulfill({json:{...entry,created}});}
    const published={...entry,published:true,images:[0,1,2].map(i=>`/api/timed/entries/${id}/image/${i}`)};
    if(path==='/api/timed/gallery')return route.fulfill({json:state.galleryPages?.[url.searchParams.get('before') || 'first'] || {entries:[published],next:null}});
    if(path===`/api/timed/entries/${id}`)return route.fulfill({json:published});
    if(path.match(/\/image\/[0-2]$/))return route.fulfill({contentType:'image/png',body:pixel});
    if(path.match(/\/round\/[0-2]$/)) {state.uploads.push({path,body:route.request().postDataJSON()});return route.fulfill({json:{saved:true}});}
    if(path.endsWith('/publish')) {state.published=true;return route.fulfill({json:{...entry,published:true}});}
    if(path.startsWith('/api/'))return route.fulfill({status:404,json:{error:'unexpected API call'}});
    const file=publicFile(path);if(!file)return route.fulfill({status:404});
    const body=renderPageShell(file) ?? await readFile(new URL(`../../${file}`,import.meta.url));
    return route.fulfill({body,contentType:{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]});
  });
  return {state,errors};
}
async function draw(page) {
  const canvas=page.locator('#canvas');await canvas.scrollIntoViewIfNeeded();const box=await canvas.boundingBox();
  await page.mouse.move(box.x+box.width*.2,box.y+box.height*.4);await page.mouse.down();
  await page.mouse.move(box.x+box.width*.7,box.y+box.height*.5,{steps:5});await page.mouse.up();
}
async function saved(page) {
  return page.evaluate(async id=>{const {loadTimedSession}=await import('/src/timed-storage.js');return loadTimedSession(id);},id);
}
async function startOrResume(page,label='start drawing') {
  await page.getByRole('button',{name:label,exact:true}).click();
  // Click completion does not await the async draft checkpoint in resume().
  // The pause label appears only after the countdown has actually started.
  await expect(page.getByRole('button',{name:'pause',exact:true})).toBeVisible();
}
async function expireRound(page,phase) {
  await page.clock.fastForward(ROUND_MS+1000);
  // IndexedDB is asynchronous and is not advanced by the simulated clock.
  // Let expiry save its snapshot before advancing the completion animation.
  await expect.poll(async()=> (await saved(page))?.phase).toBe(phase);
  await page.clock.runFor(1100);
}
test('timed game pauses, recovers, preserves round snapshots and publishes one trio',async({page})=>{
  const {state,errors}=await fixture(page);await page.clock.install();
  await page.goto(`${origin}/timed`);await page.getByRole('button',{name:'play today',exact:true}).click();
  await expect(page.locator('#page-content a[href="/timed-gallery"]')).toHaveCount(0);
  await expect(page.getByRole('navigation',{name:'footer navigation'}).getByRole('link',{name:'gallery',exact:true})).toHaveAttribute('href','/gallery');
  await expect(page.locator('.timed-content h2')).toHaveText(entry.prompts[0]);
  await expect(page.getByText(entry.prompts[1],{exact:true})).toHaveCount(0);
  await startOrResume(page);
  await expect(page.locator('.timed-clock')).toHaveText('5:00');
  await draw(page);
  await page.clock.fastForward(30000);await page.getByRole('button',{name:'pause',exact:true}).click();
  const paused=await page.locator('.timed-clock').textContent();await page.clock.fastForward(60000);
  await expect(page.locator('.timed-clock')).toHaveText(paused);
  await expect.poll(async()=> (await saved(page))?.phase).toBe('paused');
  await page.reload();await page.getByRole('button',{name:'continue today’s game',exact:true}).click();
  await expect(page.locator('.timed-clock')).toBeVisible();await expect(page.locator('.timed-clock')).toHaveText(paused);
  await expect(page.getByRole('button',{name:'resume',exact:true})).toBeVisible();
  await startOrResume(page,'resume');await expireRound(page,'between');
  await expect(page.locator('.timed-content h2')).toHaveText(entry.prompts[1]);
  const first=(await saved(page)).images[0];await page.getByLabel('start fresh',{exact:true}).check();
  await startOrResume(page);
  expect((await saved(page)).document.strokes).toHaveLength(0);await draw(page);
  await page.getByRole('button',{name:'pause',exact:true}).click();
  await page.getByRole('button',{name:'finish round early',exact:true}).click();
  await expect(page.locator('.timed-content h2')).toHaveText(entry.prompts[2]);
  expect((await saved(page)).images[1]).toMatch(/^data:image\/png;base64,/);
  await startOrResume(page);
  expect((await saved(page)).document.strokes.length).toBeGreaterThan(0);
  await expireRound(page,'complete');
  await expect(page.locator('.timed-sequence figure')).toHaveCount(3);
  expect((await saved(page)).images[0]).toBe(first);
  await page.getByRole('button',{name:'share image',exact:true}).click();
  await expect(page.locator('.timed-card-dialog img')).toBeVisible();
  await expect.poll(()=>page.locator('.timed-card-dialog img').evaluate(image=>[image.naturalWidth,image.naturalHeight])).toEqual([1200,1200]);
  await expect(page.locator('.timed-card-dialog [data-download]')).toHaveAttribute('download','sketchlet-trio-2026-11-01.png');
  await page.locator('.timed-card-dialog [data-close]').click();
  page.once('dialog',dialog=>dialog.accept());await page.getByRole('button',{name:'publish to gallery',exact:true}).click();
  await expect(page.getByRole('link',{name:'open drawing link',exact:true})).toHaveAttribute('href',entry.url);
  await expect(page.locator('.timed-review-actions > *')).toHaveCount(4);
  expect(await page.getByRole('link',{name:'open drawing link',exact:true}).evaluate(link=>link.getClientRects().length)).toBe(1);
  expect(await page.locator('.timed-review-actions').evaluate(row=>row.scrollWidth<=row.clientWidth)).toBe(true);
  expect(state.uploads).toHaveLength(3);expect(state.published).toBe(true);expect(errors).toEqual([]);
});
test('full-screen timer stays visible and a second tab cannot play the same session',async({page,context})=>{
  const {state,errors}=await fixture(page);await page.setViewportSize({width:320,height:650});await page.goto(`${origin}/timed`);
  await page.getByRole('button',{name:'play today',exact:true}).click();await startOrResume(page);
  await expect(page.locator('.timed-clock')).toHaveCSS('font-size','36px');
  await expect(page.locator('.timed-clock-pencil')).toHaveCSS('animation-name','timed-pencil');
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect(page.locator('.timed-clock-pencil')).toHaveCSS('animation-name','none');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.locator('.focus-launch').click();await expect(page.locator('.drawing-focus .timed-clock')).toBeVisible();
  expect(await page.locator('.drawing-focus').evaluate(dialog=>dialog.scrollWidth<=dialog.clientWidth && dialog.scrollHeight<=dialog.clientHeight)).toBe(true);
  const tools=await page.locator('.drawing-focus .focus-tools').boundingBox();
  expect(tools.y+tools.height).toBeLessThanOrEqual(650);
  expect((await page.locator('#canvas').boundingBox()).width).toBeGreaterThan(160);
  await page.locator('.drawing-focus').getByRole('button',{name:'pause',exact:true}).click();
  await expect(page.locator('.timed-clock-pencil')).toHaveCSS('animation-name','none');
  await page.locator('.drawing-focus .focus-close').click();await expect(page.locator('.studio .timed-clock')).toBeVisible();
  const other=await context.newPage();await fixture(other,state);await other.goto(`${origin}/timed`);
  await other.getByRole('button',{name:'continue today’s game',exact:true}).click();
  await expect(other.getByRole('status').filter({hasText:'already open in another tab'})).toBeVisible();
  await other.close();expect(errors).toEqual([]);
});
test('timed gallery groups the three images without starting the drawing editor',async({page})=>{
  const {errors}=await fixture(page);await page.goto(`${origin}/timed-gallery?entry=${id}`);
  await expect(page).toHaveURL(origin+entry.url);
  await page.reload();
  await expect(page.locator('.timed-gallery article')).toHaveCount(1);
  const heading=await page.locator('.panel-title').boundingBox();
  const actions=await page.locator('.timed-page-actions').boundingBox();
  const drawings=await page.locator('.timed-gallery').boundingBox();
  expect(actions.y).toBeGreaterThanOrEqual(heading.y+heading.height);
  expect(actions.y).toBeGreaterThanOrEqual(drawings.y+drawings.height);
  await expect(page.locator('.timed-sequence figure')).toHaveCount(3);
  await expect(page.locator('.timed-entry-meta')).toHaveText('nov. 1, 2026');
  await expect(page.locator('.timed-entry-card .gallery-entry-author')).toHaveText('by anonymous');
  await expect(page.locator('.timed-entry-prompt')).toHaveText('"A frog ... riding a bicycle ... in a thunderstorm"');
  await expect(page.locator('.timed-sequence figcaption')).toHaveCount(0);
  await expect(page.locator('#canvas')).toHaveCount(0);expect(errors).toEqual([]);
});

test('timed gallery merges prompt groups across pages and expands sharing options in a modal',async({page})=>{
  const make=(id,date,name)=>({...entry,id,date,displayName:name,published:true,url:trioPath(id,entry.prompts[2]),images:[0,1,2].map(i=>`/api/timed/entries/${id}/image/${i}`)});
  const newest=make(id,'2026-11-01','newest artist');
  const older=make('22222222-2222-4222-8222-222222222222','2026-10-31','first artist');
  const another=make('33333333-3333-4333-8333-333333333333','2026-10-31','second artist');
  const {errors}=await fixture(page,{started:false,published:false,uploads:[],galleryPages:{
    first:{entries:[older,newest],next:'next'},next:{entries:[another,newest],next:null},
  }});
  await page.goto(`${origin}/timed-gallery`);
  const groups=page.locator('.timed-prompt-group');await expect(groups).toHaveCount(2);
  await expect(groups.nth(0)).toHaveAttribute('data-date','2026-11-01');
  await page.getByRole('button',{name:'older drawings',exact:true}).click();
  await expect(groups).toHaveCount(2);
  await expect(groups.nth(1).locator('.timed-entry-card')).toHaveCount(2);
  await expect(page.locator('.timed-entry-card')).toHaveCount(3);
  await expect(page.locator('.timed-entry-card a')).toHaveCount(0);
  await expect(page.locator('.timed-entry-card .timed-entry-heading')).toHaveCount(0);
  const expand=groups.nth(0).getByRole('button',{name:'expand',exact:true});await expand.click();
  const modal=page.getByRole('dialog',{name:'drawing by newest artist',exact:true});
  await expect(modal).toBeVisible();await expect(modal.locator('figure')).toHaveCount(3);
  await expect(modal.getByRole('link',{name:'drawing link',exact:true})).toHaveAttribute('href',newest.url);
  for(const name of ['copy link','download card','share image'])await expect(modal.getByRole('button',{name,exact:true})).toBeVisible();
  await page.keyboard.press('Escape');await expect(modal).toHaveCount(0);await expect(expand).toBeFocused();
  expect(errors).toEqual([]);
});
test('unavailable local storage does not consume the daily game',async({page})=>{
  const {state}=await fixture(page);
  await page.addInitScript(()=>{
    const original=IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction=function(...args){
      if(args[1]==='readwrite')throw new DOMException('blocked','QuotaExceededError');
      return original.apply(this,args);
    };
  });
  await page.goto(`${origin}/timed`);await page.getByRole('button',{name:'play today',exact:true}).click();
  await expect(page.getByRole('status').filter({hasText:'needs working draft storage'})).toBeVisible();
  expect(state.started).toBe(false);
});

test('completed older timed snapshots stay complete when the round duration increases',async({page})=>{
  await fixture(page);await page.goto(`${origin}/timed`);
  await page.getByRole('button',{name:'play today',exact:true}).click();
  await expect(page.locator('.timed-content h2')).toHaveText(entry.prompts[0]);
  const image=`data:image/png;base64,${pixel.toString('base64')}`;
  const restored=await page.evaluate(async({id,image})=>{
    const {loadTimedSession,saveTimedSession}=await import('/src/timed-storage.js');
    const record=await loadTimedSession(id);
    await saveTimedSession({...record,phase:'complete',round:2,remaining:0,roundMs:180000,images:[image,image,image]});
    const first=await loadTimedSession(id),second=await loadTimedSession(id);
    return [first,second].map(({phase,round,remaining,images})=>({phase,round,remaining,images}));
  },{id,image});
  expect(restored).toEqual([0,1].map(()=>({phase:'complete',round:2,remaining:0,images:[image,image,image]})));
});

for(const previous of [
  {label:'two-minute',roundMs:null,expected:'4:30'},
  {label:'three-minute',roundMs:180000,expected:'3:30'},
]) {
  test(`older ${previous.label} drafts gain only the additional time once when reopened`,async({page})=>{
    await fixture(page);await page.goto(`${origin}/timed`);
    await page.getByRole('button',{name:'play today',exact:true}).click();
    await expect(page.locator('.timed-content h2')).toHaveText(entry.prompts[0]);
    await page.evaluate(async ({id,roundMs})=>{
      const {openDraftDatabase}=await import('/src/draft-storage.js'),db=await openDraftDatabase();
      await new Promise((resolve,reject)=>{
        const tx=db.transaction('drafts','readwrite'),store=tx.objectStore('drafts'),key=`timed-session-v1:${id}`;
        const request=store.get(key);
        request.onsuccess=()=>{
          const record=request.result;
          if(roundMs===null)delete record.roundMs;else record.roundMs=roundMs;
          record.phase='paused';record.remaining=90000;store.put(record,key);
        };
        tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);
      });
    },{id,roundMs:previous.roundMs});
    for(let i=0;i<2;i++) {
      await page.reload();
      await page.getByRole('button',{name:/continue today.s game/}).click();
      await expect(page.locator('.timed-clock')).toHaveText(previous.expected);
      expect((await saved(page)).roundMs).toBe(ROUND_MS);
    }
  });
}
