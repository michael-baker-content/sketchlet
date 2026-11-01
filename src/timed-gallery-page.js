import { api } from './api-client.js';
import { revealPage, startupError } from './page-startup.js';
import { createTimedGallery } from './timed-gallery-view.js';
import { trioIdFromPath } from './drawing-links.js';
const panel=document.querySelector('#page-content');
const list=document.createElement('div');list.className='timed-gallery timed-gallery-grouped';panel.querySelector('.empty-state').replaceWith(list);
const gallery=createTimedGallery(list);
const notice=document.createElement('p');notice.setAttribute('role','status');panel.append(notice);
const navigation=document.createElement('nav');navigation.className='timed-page-actions';navigation.setAttribute('aria-label','timed drawing actions');panel.append(navigation);
function button(label,action,parent) {
  const node=document.createElement('button');node.type='button';node.className='web-button site-button';node.textContent=label;
  node.onclick=async()=>{node.disabled=true;try{await action();}catch(error){if(error.name!=='AbortError')notice.textContent=error.message;}finally{node.disabled=false;}};parent.append(node);return node;
}
function render(entry) {
  gallery.append(entry);
}
async function start() {
  const galleries=document.createElement('a');galleries.href='/gallery';galleries.textContent='all galleries';galleries.className='web-button site-button';navigation.append(galleries);
  const play=document.createElement('a');play.href='/timed';play.textContent='play today';play.className='web-button site-button';navigation.append(play);
  const id=trioIdFromPath(location.pathname) || new URLSearchParams(location.search).get('entry');
  if(id) {
    if(!/^[a-f0-9-]{36}$/i.test(id))throw new Error('timed drawing not found');
    const entry=await api(`/api/timed/entries/${id}`);if(!entry.published)throw new Error('this trio has not been published');history.replaceState(null,'',entry.url);render(entry);
    const all=document.createElement('a');all.href='/timed-gallery';all.textContent='all timed drawings';all.className='web-button site-button';navigation.append(all);
  } else {
    let cursor=null;
    const more=button('older drawings',async()=>load(),navigation);
    async function load() {
      const page=await api('/api/timed/gallery'+(cursor?`?before=${encodeURIComponent(cursor)}`:''));
      page.entries.forEach(render);cursor=page.next;more.hidden=!cursor;
      if(!list.children.length)notice.textContent='No trios yet. Yours could be the first.';
    }
    await load();
  }
  await revealPage();
}
start().catch(startupError);
