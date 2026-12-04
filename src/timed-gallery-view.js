import { timedSequence, timedEntryHeader } from './timed-view.js';
import { downloadTimedCard, shareTimedCard } from './timed-card.js';
import { setCloseIcon } from './close-button.js';
import { openReport } from './report-dialog.js';

let groupNumber=0;
export function openTimedEntry(entry,trigger) {
  const dialog=document.createElement('dialog');dialog.className='timed-expand-dialog';
  dialog.setAttribute('aria-labelledby','timed-expand-title');
  dialog.innerHTML='<div class="share-card-heading"><h2 id="timed-expand-title"></h2><button type="button" class="web-button site-button utility" data-close aria-label="close expanded drawing">close</button></div><div class="timed-expand-content"></div><p class="timed-expand-status reading-copy" role="status"></p><div class="timed-share-actions"></div>';
  dialog.querySelector('h2').textContent=`drawing by ${entry.displayName || 'anonymous'}`;
  setCloseIcon(dialog.querySelector('[data-close]'));
  const content=dialog.querySelector('.timed-expand-content'),actions=dialog.querySelector('.timed-share-actions'),status=dialog.querySelector('[role="status"]');
  content.append(timedEntryHeader(entry,{showAuthor:false}),timedSequence(entry.images,entry.prompts,{showCaptions:false}));
  const link=document.createElement('a');link.className='web-button site-button';link.textContent='drawing link';link.href=entry.url;actions.append(link);
  function action(label,run) {
    const button=document.createElement('button');button.className='web-button site-button';button.type='button';button.textContent=label;
    button.onclick=async()=>{
      button.disabled=true;
      try {await run();} catch(error) {if(dialog.open && error.name!=='AbortError')status.textContent=error.message || 'could not complete this action. Please try again.';}
      finally {button.disabled=false;}
    };actions.append(button);
  }
  action('copy link',async()=>{await navigator.clipboard.writeText(new URL(entry.url,location.origin).href);if(dialog.open)status.textContent='link copied';});
  action('download card',()=>downloadTimedCard(entry));
  action('share image',()=>shareTimedCard(entry));
  const report = document.createElement('button');
  report.type = 'button'; report.className = 'web-button site-button'; report.textContent = 'report trio';
  report.onclick = () => openReport({ id:entry.id, prompt:entry.prompts[2] },report,{ timed:true });
  actions.append(report);
  dialog.querySelector('[data-close]').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{dialog.remove();if(trigger?.isConnected)trigger.focus({preventScroll:true});},{once:true});
  document.body.append(dialog);dialog.showModal();
  return dialog;
}

// Persist this renderer while paginating: a prompt's next page joins its
// existing section, and repeated entries never produce duplicate cards.
export function createTimedGallery(root,{headingLevel=2}={}) {
  const groups=new Map(),seen=new Set(),dialogs=new Set();
  function append(entry) {
    if(seen.has(entry.id))return;seen.add(entry.id);
    const key=JSON.stringify([entry.date,entry.prompts]);
    let group=groups.get(key);
    if(!group) {
      const section=document.createElement('section');section.className='timed-prompt-group';section.dataset.date=entry.date;
      const header=timedEntryHeader(entry,{showAuthor:false,promptHeading:true,headingLevel});
      const heading=header.querySelector('.timed-entry-prompt');heading.id=`timed-prompt-${++groupNumber}`;section.setAttribute('aria-labelledby',heading.id);
      const cards=document.createElement('div');cards.className='timed-prompt-entries';section.append(header,cards);
      group={section,cards};groups.set(key,group);
      const older=[...root.children].find(child=>child.dataset.date<entry.date);
      if(older)root.insertBefore(section,older);else root.append(section);
    }
    const card=document.createElement('article');card.className='timed-entry-card';
    if(entry.removed) {
      card.classList.add('timed-entry-removed');
      const notice=document.createElement('p');notice.className='reading-copy';
      notice.textContent=entry.reason || 'This trio was removed from the gallery.';
      card.append(notice);group.cards.append(card);return;
    }
    const author=document.createElement('p');author.className='gallery-entry-author';author.textContent=`by ${entry.displayName || 'anonymous'}`;
    const expand=document.createElement('button');expand.type='button';expand.className='web-button site-button timed-entry-expand';expand.setAttribute('aria-label','expand');expand.setAttribute('aria-haspopup','dialog');
    expand.innerHTML='<svg class="timed-expand-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5M3 3l6 6m12-6-6 6M3 21l6-6m12 6-6-6"/></svg><span class="timed-expand-label">expand</span>';
    expand.onclick=()=>{
      const dialog=openTimedEntry(entry,expand);dialogs.add(dialog);
      dialog.addEventListener('close',()=>dialogs.delete(dialog),{once:true});
    };
    const row=document.createElement('div');row.className='timed-entry-toolbar';row.append(author,expand);
    card.append(row,timedSequence(entry.images,entry.prompts,{showCaptions:false}));
    group.cards.append(card);
  }
  return {append,dispose() {
    for(const dialog of dialogs)dialog.close();
    dialogs.clear();groups.clear();seen.clear();root.replaceChildren();
  }};
}
