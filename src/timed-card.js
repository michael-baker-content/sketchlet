import { cardText, cardCaption, cardBranding } from './share-card.js';
import { formatPromptDate } from './prompts.js';
import { setCloseIcon } from './close-button.js';
import { timedCardCaptions } from './timed-game.js';

export async function timedCard(entry) {
  await Promise.all([document.fonts.load('400 32px Unkempt').catch(()=>{}),document.fonts.load('700 64px Unkempt').catch(()=>{})]);
  const canvas = document.createElement('canvas'); canvas.width = 1200; canvas.height = 1200;
  const ctx = canvas.getContext('2d');
  if(!ctx)throw new Error('could not create the share card');
  ctx.fillStyle = '#d5d0d9'; ctx.fillRect(0,0,1200,1200);
  const images = await Promise.all(entry.images.map(src => new Promise((resolve,reject) => {
    const image = new Image(); image.onload = () => resolve(image); image.onerror = () => reject(new Error('could not load the share card images')); image.src = src;
  })));
  ctx.save();ctx.translate(24,8);ctx.scale(.96,.96);ctx.textAlign='center';
  const captions=timedCardCaptions(entry.prompts);
  // Numbered rounds read top-left → top-right → bottom-left. The remaining
  // quadrant holds attribution and branding, rather than a separate footer.
  const positions=[[120,80],[640,80],[120,640]];
  images.forEach((image,i) => {
    const [x,y]=positions[i],edge=440;
    ctx.beginPath();ctx.roundRect(x,y,edge,edge,44);ctx.fillStyle='#fff';ctx.fill();
    ctx.save();ctx.clip();
    const scale=Math.min(edge/image.naturalWidth,edge/image.naturalHeight);
    const width=image.naturalWidth*scale,height=image.naturalHeight*scale;
    ctx.drawImage(image,x+(edge-width)/2,y+(edge-height)/2,width,height);ctx.restore();
    ctx.lineWidth=5;ctx.strokeStyle='#b4afb8';ctx.stroke();
    // Keep a modest gap above captions while grouping the quadrants centrally.
    cardCaption(ctx,`0${i+1} · ${captions[i]}`,x+edge/2,y+edge+20,480,80,{align:'top'});
  });
  cardCaption(ctx,`${entry.displayName || 'someone'} drew three little drawings quickly`,860,740,480,140);
  cardText(ctx,formatPromptDate(entry.date),860,830,460,32);
  ctx.fillStyle='#aaa0b5';ctx.fillRect(680,856,360,6);
  cardBranding(ctx,860,976,{size:112,width:480,taglineSize:30,taglineOffset:60,rotation:0});
  ctx.restore();
  return new Promise((resolve,reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('could not create the share card')),'image/png'));
}
export async function downloadTimedCard(entry) {
  const blob = await timedCard(entry), url = URL.createObjectURL(blob);
  const link = document.createElement('a'); link.href = url; link.download = `sketchlet-trio-${entry.date}.png`; link.click();
  setTimeout(() => URL.revokeObjectURL(url),60000);
}
export function shareTimedCard(entry) {
  const trigger=document.activeElement;
  const dialog=document.createElement('dialog');dialog.className='share-card-dialog timed-card-dialog';
  dialog.setAttribute('aria-labelledby','timed-card-heading');
  dialog.innerHTML='<div class="share-card-heading"><h2 id="timed-card-heading">share card</h2><button type="button" class="web-button site-button utility" data-close aria-label="close share card">close</button></div><p class="share-card-status" role="status">creating your card…</p><img class="share-card-preview" alt="your three drawings and their prompts" hidden><div class="share-card-actions"><button type="button" class="web-button site-button primary" data-copy disabled>copy image</button><button type="button" class="web-button site-button" data-share hidden>share image</button><a class="web-button site-button" data-download hidden>download png</a></div>';
  setCloseIcon(dialog.querySelector('[data-close]'));
  document.body.append(dialog);dialog.showModal();
  const status=dialog.querySelector('[role="status"]'),copy=dialog.querySelector('[data-copy]'),share=dialog.querySelector('[data-share]'),download=dialog.querySelector('[data-download]');
  let blob,url,file;
  dialog.querySelector('[data-close]').onclick=()=>dialog.close();
  copy.onclick=async()=>{
    try { await navigator.clipboard.write([new ClipboardItem({'image/png':blob})]);status.textContent='image copied. Paste it into your message.'; }
    catch {status.textContent='image copying was blocked. Download the card to share it instead.';}
  };
  share.onclick=async()=>{
    try {await navigator.share({files:[file],title:'three little drawings · sketchlet'});}
    catch(error){if(error.name!=='AbortError')status.textContent='sharing was unavailable. Download the card to share it instead.';}
  };
  dialog.addEventListener('close',()=>{if(url)URL.revokeObjectURL(url);dialog.remove();if(trigger?.isConnected)trigger.focus();},{once:true});
  timedCard(entry).then(result=>{
    if(!dialog.open)return;
    blob=result;file=new File([blob],`sketchlet-trio-${entry.date}.png`,{type:'image/png'});url=URL.createObjectURL(blob);
    const preview=dialog.querySelector('img');preview.src=url;preview.hidden=false;
    download.href=url;download.download=file.name;download.hidden=false;
    copy.disabled=!(navigator.clipboard?.write && typeof ClipboardItem!=='undefined' && (!ClipboardItem.supports || ClipboardItem.supports('image/png')));
    share.hidden=!navigator.canShare?.({files:[file]});
    status.textContent='Your card is ready. Download it or share an image.';
  }).catch(()=>{if(dialog.open)status.textContent='could not create the card. Close this preview and try again.';});
}
