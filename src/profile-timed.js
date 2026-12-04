import { createTimedGallery } from './timed-gallery-view.js';

// Mount per identity, alongside the untimed preview. Failures do not block Profile.
export function mountProfileTimed(root,request) {
  let active=true,busy=false,cursor=null;
  root.setAttribute('aria-labelledby','profile-timed-heading');
  root.innerHTML='<h2 id="profile-timed-heading">your timed drawings</h2><p>Your published trios appear here, newest first. Unfinished games stay on the device where you started them; continue in <a href="/timed">timed play</a>.</p><div class="profile-timed-list timed-gallery"></div><p class="profile-timed-status reading-copy" role="status" aria-live="polite"></p><button type="button" class="web-button site-button utility profile-timed-more" hidden>older timed drawings</button>';
  const list=root.querySelector('.profile-timed-list'),status=root.querySelector('[role="status"]');
  const more=root.querySelector('.profile-timed-more');
  const gallery=createTimedGallery(list,{headingLevel:3});
  async function load() {
    if(!active || busy)return;
    busy=true;more.disabled=true;more.hidden=true;status.textContent='loading your timed drawings.';
    try {
      const result=await request('/api/timed/mine'+(cursor?`?before=${encodeURIComponent(cursor)}`:''));
      if(!active)return;
      result.entries.forEach(entry=>gallery.append(entry));cursor=result.next;
      status.textContent=list.children.length?'':'no published timed drawings yet. Finish a game and publish your trio to see it here.';
      more.textContent='older timed drawings';more.hidden=!cursor;
    } catch(error) {
      if(active) {status.textContent=error.message;more.textContent='retry timed drawings';more.hidden=false;}
    } finally {busy=false;if(active)more.disabled=false;}
  }
  more.onclick=load;
  load();
  return ()=>{active=false;gallery.dispose();root.replaceChildren();};
}
