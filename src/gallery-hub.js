import { api } from './api-client.js';
import { timedSequence } from './timed-view.js';
import { formatPromptDate } from './prompts.js';
import { createTimedGallery } from './timed-gallery-view.js';

export function mountGalleryHub() {
  for(const kind of ['timed','untimed']) {
    const root=document.querySelector(`#${kind}-gallery-previews`),section=root.closest('section');
    const showAuthors=!root.closest('.home-galleries');
    const status=section.querySelector('[role="status"]'),retry=section.querySelector('[data-retry]');
    let busy=false;
    async function load() {
      if(busy)return;busy=true;retry.hidden=true;
      try {
        const data=await api(kind==='timed'?'/api/timed/gallery':'/api/archive');
        const limit=Number(root.dataset.limit) || (kind==='timed'?2:3);
        const entries=(kind==='timed'?data.entries:data).slice(0,limit);
        if(kind==='timed' && showAuthors) {
          root.replaceChildren();const gallery=createTimedGallery(root);entries.forEach(gallery.append);
          status.textContent=entries.length?'':'The first trio is still waiting to be shared.';return;
        }
        const cards=entries.map(entry=>{
          const card=document.createElement('a');card.className=`mode-preview mode-preview-${kind}`;
          card.href=kind==='timed'?entry.url:`/gallery?date=${encodeURIComponent(entry.date)}`;
          const date=document.createElement('time');date.className='gallery-entry-date timed-entry-date';date.dateTime=entry.date;date.textContent=formatPromptDate(entry.date);
          const author=document.createElement('p');author.className='gallery-entry-author';
          author.textContent=kind==='timed'?`by ${entry.displayName || 'anonymous'}`:`cover by ${entry.coverDisplayName || 'anonymous'}`;
          if(kind==='timed') {
            card.append(date,timedSequence(entry.images,entry.prompts,{abbreviated:true}));
          } else {
            const copy=document.createElement('div');copy.className='mode-preview-copy';
            const title=document.createElement('h3');title.textContent=entry.prompt;
            copy.append(date,title);card.append(copy);
            if(showAuthors)copy.append(author);
            const image=new Image();image.src=entry.image;image.alt=entry.prompt;image.width=image.height=240;image.loading='lazy';
            card.append(image);
          }
          return card;
        });
        root.replaceChildren(...cards);
        status.textContent=entries.length?'':kind==='timed'?'The first trio is still waiting to be shared.':'No untimed drawings yet.';
      } catch {
        root.replaceChildren();status.textContent='Previews are unavailable. You can still open this gallery.';retry.hidden=false;
      } finally {busy=false;}
    }
    retry.onclick=load;load();
  }
}
