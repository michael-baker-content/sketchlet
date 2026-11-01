import { api } from './api-client.js';
import { counted } from './text-format.js';
import { easternDate, promptForDate, formatPromptDate } from './prompts.js';
import { createRatingSkips } from './rating-session.js';
import { drawingPath, drawingIdFromPath } from './drawing-links.js';

export async function startPage({ page, today = null, editor = null, loadEditor = null, storageUnavailable = false }) {
const $ = selector => document.querySelector(selector);
const main = $('main');
// Fragment links move focus within a view; only path/query changes load a view.
const pageAddress = () => location.pathname + location.search;
let navigationAddress = pageAddress();
let studio = $('.studio'), intro = $('.intro');
let editorUI = null;
const panel = $('#page-content');
const homeAnnouncement = $('.home-announcement');
function parkAnnouncement() {
  if (homeAnnouncement && (panel.contains(homeAnnouncement) || document.querySelector('.completed-home-content')?.contains(homeAnnouncement))) panel.after(homeAnnouncement);
  document.querySelector('.completed-home-content')?.remove();
}
const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let state = today || { date: easternDate(), prompt: promptForDate(easternDate()), submission: null, streak: 0 };
const connected = !!today;
let queue = [], queueIndex = 0, viewGeneration = 0;
let viewController = null;
let disposeHighlights = () => {};
function beginView() { disposeHighlights(); disposeHighlights = () => {}; viewController?.abort(); viewController = new AbortController(); return ++viewGeneration; }
function viewApi(path) { return api(path, undefined, { signal: viewController.signal }); }
window.addEventListener('pagehide', () => { beginView(); });
// A restored document may contain a canceled loading view or yesterday's status.
window.addEventListener('pageshow', event => { if (event.persisted) window.location.reload(); });
let ratingStorage;
try { ratingStorage = sessionStorage; } catch {}
const ratingSkips = createRatingSkips(ratingStorage);
let pendingRating = null, directRating = false;
const nameStorageKey = 'sketchlet.displayName';
let displayName = '';
try { displayName = localStorage.getItem(nameStorageKey) || ''; } catch {}
function rememberName(name) {
  displayName = name;
  try { localStorage.setItem(nameStorageKey, name); } catch {}
}
function authorMarkup(drawing) {
  const name = drawing.displayName ?? (drawing.mine ? displayName : '');
  return `<span class="drawing-author"${drawing.mine ? ' data-own-author' : ''}>by ${escape(name || 'anonymous')}</span>`;
}
async function saveName(value) {
  const profile = await api('/api/profile', { displayName: value });
  rememberName(profile.displayName);
  if (state.submission) state.submission.displayName = displayName;
  document.querySelectorAll('[data-own-author]').forEach(element => { element.textContent = `by ${displayName || 'anonymous'}`; });
}
const notice = document.createElement('div'); notice.className = 'preview-notice'; notice.setAttribute('role','status'); notice.textContent = 'connecting to the gallery…'; notice.hidden=true; main.prepend(notice);
function prepareIntro() {
  if (intro) intro.innerHTML = '<div class="daily-heading"><div><p class="prompt-date"></p><h1></h1></div></div>';
}
prepareIntro();
const nameDialog = document.createElement('dialog');
nameDialog.className = 'submission-dialog';
nameDialog.setAttribute('aria-labelledby','name-heading');
nameDialog.innerHTML = '<form><h2 id="name-heading">add a name to rate</h2><label class="name-field">name<input id="profile-name" required maxlength="32" autocomplete="nickname"></label><p>your name also appears on your drawings.</p><p id="name-error" role="alert"></p><div class="dialog-actions"><button class="web-button site-button utility" type="button" id="cancel-name">cancel</button><button class="web-button site-button primary" id="save-name">save name</button></div></form>';
document.body.append(nameDialog);
let savingName = false;
function openProfile() {
  if (nameDialog.open) return;
  $('#profile-name').value = displayName; $('#name-error').textContent = '';
  nameDialog.showModal(); $('#profile-name').focus();
}
$('#cancel-name').onclick = () => { if (!savingName) nameDialog.close(); };
nameDialog.addEventListener('cancel', event => { if (savingName) event.preventDefault(); });
nameDialog.addEventListener('close', () => {
  const canceled = pendingRating; pendingRating = null;
  if (canceled?.generation === viewGeneration) openArchive();
});
nameDialog.querySelector('form').onsubmit = async event => {
  event.preventDefault(); if (savingName) return;
  if (!$('#profile-name').value.trim()) { $('#name-error').textContent = 'enter a name to rate drawings.'; return; }
  savingName = true;
  const controls = nameDialog.querySelectorAll('input,button'); controls.forEach(control => { control.disabled = true; });
  try {
    await saveName($('#profile-name').value);
    const resume = pendingRating; pendingRating = null; nameDialog.close();
    if (resume?.generation === viewGeneration) resume.run();
  } catch (error) { $('#name-error').textContent = error.message; }
  finally { savingName = false; controls.forEach(control => { control.disabled = false; }); }
};
function header() {
  if (!intro) return;
  $('.prompt-date').textContent=formatPromptDate(state.date);
  $('.daily-heading h1').textContent=`"${state.prompt}"`;
  if ($('#drawing-heading')) $('#drawing-heading').textContent=`today's prompt: "${state.prompt}"`;
  if ($('.studio-title')) $('.studio-title').textContent=`today's prompt: "${state.prompt}"`;
}
async function adoptDay(next) {
  const changed = next.date !== state.date;
  if (editor && !next.submission) await editor.setPromptDay(next.date);
  state = next; header();
  rememberName(next.displayName || '');
  if (editorUI) $('#review-drawing').disabled = !connected;
  if (changed) editorUI?.dayChanged();
  return changed;
}
header();
function show(content) {
  parkAnnouncement();
  disposeHighlights(); disposeHighlights = () => {};
  if (intro) intro.hidden = true;
  hideEditor(); panel.hidden = false; panel.innerHTML = content;
  mountGalleryNavigation();
  const heading = panel.querySelector('#page-heading');
  if (heading) {
    heading.tabIndex = -1;
    document.title = `${heading.textContent} — sketchlet`;
    heading.focus();
  }
}
function mountGalleryNavigation() {
  if(page!=='gallery')return;
  const navigation=document.createElement('nav');navigation.className='gallery-mode-links';navigation.setAttribute('aria-label','gallery navigation');
  navigation.innerHTML='<a href="/gallery">all galleries</a><a href="/timed-gallery">timed trios</a><a href="/untimed-gallery" aria-current="page">untimed drawings</a>';
  navigation.lastElementChild.onclick=event=>{
    if(event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)return;
    event.preventDefault();openArchive();
  };
  panel.querySelector('.panel-title')?.after(navigation);
}
function title(text, back = ['/gallery','/untimed-gallery'].includes(location.pathname.replace(/\/$/,'')) ? 'gallery' : 'home') { return `<div class="panel-title"><h1 id="page-heading">${escape(text)}</h1><button class="web-button site-button utility" id="back-home" data-return="${back}">${back === 'gallery' ? 'back to gallery' : 'back to untimed'}</button></div>`; }
function wireHome() { const button=$('#back-home'); button.onclick=button.dataset.return==='gallery'?()=>{openArchive();}:home; }
function errorScreen(error) {
  show(title('could not load')+`<div class="empty-state"><p>${escape(error.message)}</p><button class="web-button site-button utility" id="retry-page">try again</button></div>`);
  $('#retry-page').onclick = () => window.location.reload();
  wireHome();
}
function showLoading(label) {
  parkAnnouncement();
  if (intro) intro.hidden = true;
  hideEditor();
  panel.hidden = false;
  panel.innerHTML = `<div class="panel-title"><h1 id="page-heading">${escape(label)}</h1></div><div class="empty-state" role="status">loading…</div>`;
  mountGalleryNavigation();
  document.title = `${label} — sketchlet`;
}
function hideEditor() { if (studio) studio.hidden=true; if (editorUI) editorUI.bar.hidden=true; }
function ratingText(drawing) { return drawing.count ? `${counted(drawing.average.toFixed(1), 'star')} · ${counted(drawing.count, 'rating')}` : 'no ratings yet'; }
function syncHeaderLinks() {
  const galleryPage = location.pathname.startsWith('/untimed-gallery') || location.pathname.startsWith('/gallery') || location.pathname.startsWith('/d/') || ['gallery', 'rate'].includes(new URLSearchParams(location.search).get('view'));
  for (const [id, current] of [['open-home', location.pathname === '/'], ['open-archive', galleryPage], ['open-draw', page === 'home']]) {
    const link = $('#' + id);
    if (current) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
  }
}
syncHeaderLinks();
window.addEventListener('popstate', syncHeaderLinks);
function route(path) {
  if (pageAddress() !== path) window.history.pushState({}, '', path);
  navigationAddress = pageAddress();
  syncHeaderLinks();
}
function home() { window.location.assign('/untimed'); }
function addReportButton(drawing, container) {
  if (drawing.mine || drawing.removed) return;
  const button = document.createElement('button'); button.className = 'web-button site-button'; button.type = 'button'; button.textContent = 'report drawing';
  button.onclick = async () => {
    button.disabled = true;
    try { const { openReport } = await import('./report-dialog.js'); if (button.isConnected) openReport(drawing,button); }
    catch { button.textContent = 'try reporting again'; }
    finally { button.disabled = false; }
  };
  container.append(button);
}
function showDrawing(drawing) {
  if (drawing.removed) {
    show(title('your drawing') + `<div class="empty-state"><p>your drawing for “${escape(drawing.prompt)}” is not public.</p><p>${escape(drawing.reason)}</p><p>it still counts as your submission for ${escape(formatPromptDate(drawing.date))}. a replacement cannot be submitted.</p></div>`);
    wireHome(); return;
  }
  show(title(drawing.mine?'your drawing':drawing.prompt)+`<div class="submission-layout"><img class="finished-drawing" alt="${escape(drawing.prompt)}"><div class="submission-info"><h2>${escape(drawing.prompt)}</h2><p><time class="display-date">${escape(formatPromptDate(drawing.date))}</time></p><p class="rating-total">${escape(ratingText(drawing))}</p>${drawing.mine && today?`<div class="streak-box"><strong>${counted(state.streak, 'day')}</strong><span>drawing streak</span></div>`:''}<div class="drawing-actions"><button class="web-button site-button" id="copy-drawing-link" type="button">copy link</button><button class="web-button site-button" id="share-drawing-card" type="button">share card</button><button class="web-button site-button" id="start-rating">rate drawings</button></div><p class="muted share-status" id="share-status" role="status"></p>${!drawing.mine && drawing.myVote?`<p>your rating: ${drawing.myVote} / 5</p>`:''}</div></div>`);
  panel.querySelector('img').src=drawing.image;
  if (drawing.mine) {
    const freeActions = document.createElement('div'); freeActions.className = 'free-draw-actions';
    freeActions.setAttribute('role','group'); freeActions.setAttribute('aria-label','free draw options');
    panel.querySelector('.drawing-actions').after(freeActions);
    const freeDraw = document.createElement('a'); freeDraw.className = 'web-button site-button';
    freeDraw.href = '/free-draw?start=blank'; freeDraw.textContent = 'free draw: blank canvas';
    freeActions.append(freeDraw);
    const continueDrawing = document.createElement('a'); continueDrawing.className = 'web-button site-button';
    continueDrawing.href = '/free-draw?drawing=' + encodeURIComponent(drawing.id);
    continueDrawing.textContent = 'free draw from this drawing';
    freeActions.append(continueDrawing);
  }
  addReportButton(drawing,panel.querySelector('.drawing-actions'));
  panel.querySelector('.submission-info h2').insertAdjacentHTML('afterend', authorMarkup(drawing));
  const copyButton = $('#copy-drawing-link'), shareStatus = $('#share-status');
  const shareUrl = new URL(drawingPath(drawing.id, drawing.prompt), location.origin).href;
  copyButton.onclick = async () => {
    copyButton.disabled = true;
    shareStatus.replaceChildren();
    try {
      await navigator.clipboard.writeText(shareUrl);
      shareStatus.textContent = 'link copied!';
    } catch {
      shareStatus.textContent = 'copying was blocked. you can copy the address from this link: ';
      const link = document.createElement('a');
      link.href = shareUrl; link.textContent = 'drawing link';
      shareStatus.append(link);
    } finally { copyButton.disabled = false; }
  };
  const cardButton = $('#share-drawing-card');
  cardButton.onclick = async () => {
    cardButton.disabled = true;
    try {
      const { openShareCard } = await import('./share-card.js');
      if (cardButton.isConnected) openShareCard(drawing, cardButton);
    } catch {
      if (cardButton.isConnected) shareStatus.textContent = 'could not open the share card. please try again.';
    } finally { cardButton.disabled = false; }
  };
  if (location.pathname.startsWith('/d/')) {
    window.history.replaceState({}, '', drawingPath(drawing.id, drawing.prompt) + location.search);
    navigationAddress = pageAddress();
  }
  wireHome();
  $('#start-rating').textContent = drawing.mine ? 'rate drawings' : drawing.myVote ? 'edit rating' : 'rate drawing';
  $('#start-rating').onclick=()=>startRating(drawing.mine ? null : drawing.id);
  // Rating is available independently of submitting a drawing.
}
async function startRating(drawingId = null){
  if (page === 'home') {
    window.location.assign(drawingId ? '/gallery?view=rate&drawing=' + encodeURIComponent(drawingId) : '/gallery?view=rate');
    return;
  }
  const generation=beginView();
  try {
    const profile = await viewApi('/api/profile');
    if(generation!==viewGeneration)return;
    if (!profile.displayName?.trim()) {
      pendingRating={generation,run:()=>startRating(drawingId)};
      openProfile(true); return;
    }
    rememberName(profile.displayName);
    route(drawingId ? `/gallery?view=rate&drawing=${encodeURIComponent(drawingId)}` : '/gallery?view=rate');
    const result = drawingId ? [await viewApi(`/api/drawings/${encodeURIComponent(drawingId)}`)] : await viewApi(`/api/queue?skip=${encodeURIComponent(ratingSkips.ids().join(','))}`);
    if(generation!==viewGeneration)return;
    if(drawingId && result[0].mine){route(result[0].url);showDrawing(result[0]);return;}
    directRating=!!drawingId;queue=result;queueIndex=0;renderRating();
  } catch(error) {
    if(generation!==viewGeneration)return;
    if(error.code==='name_required'){pendingRating={generation,run:()=>startRating(drawingId)};openProfile(true);}
    else errorScreen(error);
  }
}
function renderRating(){
  const drawing=queue[queueIndex];
  if(!drawing){
    show(title('rating break','home')+`<div class="empty-state"><p>you’ve reached the end of this batch.</p><button class="web-button site-button utility" id="more-ratings">check for more drawings</button>${ratingSkips.ids().length?'<button class="web-button site-button utility" id="review-skipped">include skipped drawings</button>':''}</div>`);
    const navigation = document.createElement('div');
    navigation.className = 'panel-navigation';
    const backToday = $('#back-home');
    backToday.before(navigation);
    const backGallery = document.createElement('button');
    backGallery.className = 'web-button site-button utility';backGallery.textContent = 'back to gallery';
    backGallery.onclick = () => { route('/gallery');openArchive(); };
    navigation.append(backGallery, backToday);
    wireHome();$('#more-ratings').onclick=()=>startRating();
    if($('#review-skipped'))$('#review-skipped').onclick=()=>{ratingSkips.clear();startRating();};return;
  }
  show(title('rate a drawing')+`<div class="rating-layout"><p><time class="display-date">${escape(formatPromptDate(drawing.date))}</time> · ${escape(drawing.prompt)}</p><img class="rating-drawing" alt="${escape(drawing.prompt)}"><fieldset class="star-picker"><legend>your rating</legend>${[1,2,3,4,5].map(n=>`<label><input type="radio" name="stars" value="${n}" aria-label="${counted(n, 'star')}"><span aria-hidden="true">☆</span></label>`).join('')}</fieldset><p id="rating-status" class="muted" role="status">choose 1–5 stars</p><div class="rating-actions"><button class="web-button site-button utility" id="skip-rating">skip</button><button class="web-button site-button primary" id="save-rating" disabled>save rating</button></div></div>`);
  wireHome();let selected=drawing.myVote || 0, imageReady=false, votePending=false;
  addReportButton(drawing,panel.querySelector('.rating-actions'));
  const ratingImage=panel.querySelector('.rating-drawing');
  const stars=panel.querySelector('.star-picker');
  const ratingStatus=$('#rating-status'), saveRating=$('#save-rating');
  stars.disabled=true;
  ratingStatus.textContent='loading drawing…';
  if(selected){
    panel.querySelector(`[name="stars"][value="${selected}"]`).checked=true;
    panel.querySelectorAll('.star-picker span').forEach((span,i)=>span.textContent=i<selected?'★':'☆');
    saveRating.textContent='update rating';
  }
  ratingImage.onload=()=>{imageReady=true;stars.disabled=false;saveRating.disabled=!selected;ratingStatus.textContent=selected?`your rating: ${counted(selected, 'star')}`:'choose 1–5 stars';};
  ratingImage.onerror=()=>{imageReady=false;stars.disabled=true;saveRating.disabled=true;ratingStatus.textContent='could not load this drawing. you can skip it.';};
  ratingImage.src=drawing.image;
  panel.querySelector('.rating-drawing').insertAdjacentHTML('beforebegin', authorMarkup(drawing));
  panel.querySelectorAll('[name="stars"]').forEach(radio=>radio.onchange=()=>{if(!imageReady || votePending)return;selected=Number(radio.value);panel.querySelectorAll('.star-picker span').forEach((span,i)=>span.textContent=i<selected?'★':'☆');$('#save-rating').disabled=false;$('#rating-status').textContent=`${counted(selected, 'star')} selected`;});
  $('#skip-rating').textContent=directRating?'back to drawing':'skip';
  $('#skip-rating').onclick=()=>{if(votePending)return;if(directRating){route(drawing.url);showDrawing(drawing);return;}ratingSkips.add(drawing.id);queueIndex++;renderRating();};
  $('#save-rating').onclick=async()=>{
    if(votePending || !imageReady || !selected)return;
    votePending=true;stars.disabled=true;
    const generation=viewGeneration;const button=$('#save-rating'),skip=$('#skip-rating'),status=$('#rating-status');button.disabled=skip.disabled=true;status.textContent='saving rating…';
    try{const updated=await api(`/api/drawings/${drawing.id}/vote`,{stars:selected});if(generation!==viewGeneration)return;if(directRating){route(updated.url);showDrawing(updated);return;}queueIndex++;renderRating();}
    catch(error){if(generation!==viewGeneration)return;votePending=false;stars.disabled=false;status.textContent=error.message;button.disabled=skip.disabled=false;if(error.code==='name_required'){pendingRating={generation,run:()=>startRating(drawing.id)};openProfile(true);}}
  };
}
async function openArchive(){
  if (page === 'home') { window.location.assign('/untimed-gallery'); return; }
  route('/untimed-gallery');
  const generation=beginView();
  showLoading('gallery');
  try{
    const days=await viewApi('/api/archive');if(generation!==viewGeneration)return;
    show(title('untimed gallery','home')+`<div class="gallery-actions"><button class="web-button site-button primary" id="gallery-rate">rate drawings</button></div><div class="archive-grid prompt-grid">${days.length?days.map(day=>`<button class="archive-card prompt-card" data-date="${escape(day.date)}"><img src="${escape(day.image)}" alt="drawing for ${escape(day.prompt)}" loading="lazy" decoding="async"><span>${escape(day.prompt)}</span><small><time class="display-date">${escape(formatPromptDate(day.date))}</time>${counted(day.count, 'drawing')}</small></button>`).join(''):'<p>no drawings yet. yours could be the first.</p>'}</div>`);wireHome();
    $('#gallery-rate').onclick=()=>startRating();
    panel.querySelectorAll('[data-date]').forEach(card=>{
      const day=days.find(item=>item.date===card.dataset.date);
      const author=document.createElement('span');author.className='gallery-entry-author';author.textContent=`cover by ${day.coverDisplayName || 'anonymous'}`;
      card.querySelector('small').before(author);
    });
    panel.querySelectorAll('[data-date]').forEach(button=>button.onclick=()=>gallery(button.dataset.date));
  }catch(error){if(generation===viewGeneration)errorScreen(error);}
}
// The main gallery navigation opens the mode hub; in-view back buttons keep
// browsing the untimed archive without replacing it with another game.

async function personalGallery() {
  route('/gallery?view=mine');
  const generation = beginView();
  show(title('your gallery') + '<div class="information-copy"><p>Your drawings, newest first. <a href="/profile">Back to your profile</a>.</p></div><div class="archive-grid personal-gallery"></div><div class="gallery-actions"><button class="web-button site-button utility" id="personal-gallery-more" hidden>load more</button><p role="status" id="personal-gallery-status"></p></div>');
  wireHome();
  const list = $('.personal-gallery'), more = $('#personal-gallery-more'), status = $('#personal-gallery-status');
  let next = null, busy = false;
  async function loadMore() {
    if (busy) return;
    busy = true; more.disabled = true; status.textContent = 'loading your drawings…';
    try {
      const result = await viewApi('/api/profile/drawings' + (next ? '?before=' + encodeURIComponent(next) : ''));
      if (generation !== viewGeneration) return;
      for (const drawing of result.drawings) {
        const card = document.createElement(drawing.removed ? 'article' : 'a');
        card.className = 'archive-card';
        if (!drawing.removed) card.href = drawing.url;
        card.innerHTML = `${drawing.removed ? '' : `<img src="${escape(drawing.image)}" alt="${escape(drawing.prompt)}" loading="lazy" decoding="async">`}<span>${escape(drawing.prompt)}</span><small><time>${escape(formatPromptDate(drawing.date))}</time>${drawing.removed ? `<br>${escape(drawing.reason)}` : ''}</small>`;
        list.append(card);
      }
      next = result.next; more.hidden = !next; more.textContent = 'load more';
      status.textContent = list.children.length ? '' : 'no drawings yet. save your first drawing to the gallery to see it here.';
    } catch (error) {
      if (generation !== viewGeneration) return;
      status.textContent = error.message; more.hidden = false; more.textContent = 'try again';
    } finally { busy = false; more.disabled = false; }
  }
  more.onclick = loadMore;
  await loadMore();
}
async function gallery(day){
  route(`/gallery?date=${encodeURIComponent(day)}`);
  const generation=beginView();
  showLoading('gallery');
  try{
    const items=await viewApi(`/api/gallery?date=${encodeURIComponent(day)}`);if(generation!==viewGeneration)return;
    show(title(items[0]?.prompt||'gallery')+`<div class="archive-grid">${items.map(d=>`<button class="archive-card" data-id="${escape(d.id)}"><img src="${escape(d.image)}" alt="${escape(d.prompt)}"><span>${d.mine?'your drawing':'view drawing'}</span><small>${escape(ratingText(d))}</small></button>`).join('')||'<p>no drawings for this prompt yet.</p>'}</div>`);wireHome();
    panel.querySelectorAll('[data-id]').forEach(card => {
      const drawing = items.find(item => item.id === card.dataset.id);
      card.querySelector('small').insertAdjacentHTML('afterbegin', authorMarkup(drawing));
    });
    panel.querySelectorAll('[data-id]').forEach(button=>button.onclick=()=>{beginView();const drawing=items.find(d=>d.id===button.dataset.id);route(drawing.url);showDrawing(drawing);});
  }catch(error){if(generation===viewGeneration)errorScreen(error);}
}
function mountHomeContent(container,generation,dayPanel = null) {
  const columns = document.createElement('div'); columns.className = 'welcome-columns';
  const highlights = document.createElement('section'); highlights.className = 'home-highlights'; highlights.setAttribute('aria-labelledby','highlights-heading');
  highlights.innerHTML = '<div class="panel-title"><h2 id="highlights-heading">recent favorites</h2></div><p class="highlights-description reading-copy">Explore more drawings and rate your favorites in the <a href="/gallery">gallery</a>.</p><div class="highlights-grid"></div><p class="highlights-status" role="status">loading recent favorites…</p><button class="web-button site-button utility" hidden>try again</button>';
  const dayColumn = document.createElement('div'); dayColumn.className = 'welcome-day-column';
  if (dayPanel) dayColumn.append(dayPanel);
  if (homeAnnouncement) dayColumn.append(homeAnnouncement);
  const pretendAd = document.createElement('aside'); pretendAd.className = 'pretend-ad';
  pretendAd.setAttribute('aria-label','sketchlet account promotion');
  pretendAd.innerHTML = `<p class="pretend-ad-label">a word from our sponsor: us.</p><div class="pretend-ad-content"><svg viewBox="0 0 64 64" aria-hidden="true" focusable="false" shape-rendering="crispEdges"><path fill="#51405f" d="M8 34h8v-8h8v-8h8v-8h16v8h8v24h-8v8h-8v8H16v-8H8z"/><path fill="#d49ebc" d="M16 34h8v-8h8v-8h12v8h8v12h-8v8H28v-8H16z"/><path fill="#f4e6bb" d="M16 38h8v8h16v4H20v-4h-4z"/><path fill="#fff7df" d="M4 8h4v4h4v4H8v4H4v-4H0v-4h4zm48 44h4v4h4v4h-4v4h-4v-4h-4v-4h4z"/></svg><div><h2>stay awhile!</h2><p class="pretend-ad-tagline">your doodles.<br>more places.</p><p class="pretend-ad-copy">Sign in to keep your submitted drawings together across devices.</p></div></div><a class="pretend-ad-link" href="/profile">sign in or visit your profile →</a><p class="pretend-ad-fineprint">free to join. guest drawing is always welcome.</p>`;
  dayColumn.append(pretendAd);
  columns.append(dayColumn,highlights); container.append(columns);
  import('./home-highlights.js').then(({mountHomeHighlights}) => {
    if (generation === viewGeneration && highlights.isConnected) disposeHighlights = mountHomeHighlights(highlights,api);
  }).catch(() => { if (highlights.isConnected) highlights.querySelector('[role=status]').textContent = 'recent favorites are unavailable.'; });
}

async function load() {
  const generation = beginView();
  if (page === 'home') {
    await adoptDay(today);
    if (generation !== viewGeneration) return;
    if (state.submission) {
      showDrawing(state.submission);
      const extras = document.createElement('section'); extras.className = 'completed-home-content flow-panel';
      extras.setAttribute('aria-labelledby','completed-home-heading');
      extras.innerHTML = '<div class="panel-title"><h2 id="completed-home-heading">more from sketchlet</h2></div>';
      panel.after(extras);
      mountHomeContent(extras,generation);
      return;
    }
    if (!editor) {
      if (!loadEditor) throw new Error('drawing tools are unavailable. please reload.');
      show(`<div class="panel-title"><h1 id="page-heading">today's drawing</h1></div><div class="drawing-welcome"><p class="display-date">${escape(formatPromptDate(state.date))}</p><h2>today's prompt: "${escape(state.prompt)}"</h2><p>draw your interpretation. a quick doodle is welcome.</p><ul><li>your draft saves on this device.</li><li>one drawing per day — final once saved to the gallery.</li><li>a new prompt arrives at midnight eastern.</li></ul>${storageUnavailable ? '<p role="status">local draft storage is unavailable. your drawing may not survive a reload.</p>' : ''}<button class="web-button site-button primary" id="begin-drawing">begin drawing</button><p id="begin-status" role="status"></p></div>`);
      const dayPanel = document.createElement('section'); dayPanel.className = 'welcome-day'; dayPanel.setAttribute('aria-labelledby','page-heading');
      dayPanel.append(...panel.childNodes);
      mountHomeContent(panel,generation,dayPanel);
      $('#begin-drawing').onclick = async () => {
        const button = $('#begin-drawing'); button.disabled = true; button.textContent = 'opening…';
        try {
          // Reading the introduction can cross midnight or another tab's save.
          const next = await api('/api/today');
          if (next.date !== today.date || next.submission) { today = next; await load(); return; }
          editor = await loadEditor();
          studio = $('.studio'); intro = $('.intro');
          prepareIntro();
          await attachEditor();
          today = next; await load();
          $('#canvas').focus({ preventScroll: true });
        } catch (error) { errorScreen(error); }
      };
      return;
    }
    parkAnnouncement();
    intro.hidden=false; panel.hidden=true; studio.hidden=false; editorUI.bar.hidden=false;
    editor.showDraftStatus();
    document.title='sketchlet - a little drawing every day';
    return;
  }
  const params = new URLSearchParams(location.search);
  const id = drawingIdFromPath(location.pathname);
  showLoading(id ? 'drawing' : 'gallery');
  try {
    if (location.pathname.startsWith('/d/') && !id) throw new Error('drawing not found');
    if (params.get('view') === 'rate') { await startRating(params.get('drawing')); return; }
    if (params.get('view') === 'mine') { await personalGallery(); return; }
    if (id) {
      const drawing = await viewApi('/api/drawings/' + id);
      if (generation === viewGeneration) showDrawing(drawing);
    } else if (params.has('date')) await gallery(params.get('date'));
    else await openArchive();
  } catch (error) { if (generation === viewGeneration) errorScreen(error); }
}
window.addEventListener('popstate', () => {
  const address = pageAddress();
  if (address === navigationAddress) return;
  navigationAddress = address;
  load().catch(errorScreen);
});
async function attachEditor() {
  const { createSubmissionControls } = await import('./submission.js');
  editorUI = createSubmissionControls({
    studio, editor, getState: () => state, isConnected: () => connected,
    getDisplayName: () => displayName, saveName, adoptDay, home, showDrawing, notice, api,
    revision: () => viewGeneration, isCurrent: value => value === viewGeneration,
  });
}
if (editor) await attachEditor();
if (today) rememberName(today.displayName || '');
if (page === 'home') {
  let checkingDay = false;
  async function checkDay(force = false) {
    if (editorUI?.saving || checkingDay || document.hidden || (!force && easternDate() === state.date)) return;
    checkingDay = true;
    try {
      const next = await api('/api/today');
      // A new day or a submission from another tab changes which home page is needed.
      if (next.date !== state.date && editor && !next.submission) {
        // Preserve/finish the old day's draft before changing its canvas.
        await adoptDay(next);
      } else if (next.date !== state.date || next.submission?.id !== state.submission?.id) {
        window.location.reload();
      }
    } catch { /* Submission independently checks the server date. */ }
    finally { checkingDay = false; }
  }
  setInterval(() => checkDay(), 15000);
  window.addEventListener('focus', () => checkDay(true));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkDay(true); });
}
await load();
}
