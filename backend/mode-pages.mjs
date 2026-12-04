import { ROUND_MINUTES } from '../src/timed-game.js';

// Server-rendered mode descriptions share the same small drawing vignettes.
function paper(index) {
  return `<span class="mode-paper"><svg viewBox="0 0 100 100" aria-hidden="true"><path d="M24 69 Q17 39 39 32 Q57 19 73 40 Q89 60 67 75 Q47 88 24 69Z"/><path d="M32 41 Q35 26 42 40 M59 37 Q67 23 69 42 M37 54h1 M61 53h1 M41 65q10 8 17-1"/>${index>0?'<path d="M17 83l18-12m24 6 19 10M9 87h27m26 4h28"/>':''}${index>1?'<path d="m12 16 3-7 3 7 7 3-7 3-3 7-3-7-7-3ZM79 12l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z"/>':''}</svg><b>0${index+1}</b></span>`;
}
function modeArt(type) {
  return `<div class="mode-art mode-art-${type}" aria-hidden="true">${type==='timed'?[0,1,2].map(paper).join(''):paper(0)}</div>`;
}
function gallerySection(kind,{level=2,compact=false}={}) {
  const timed=kind==='timed';
  const heading=timed?'the timed gallery':'the untimed gallery';
  const description=timed?'Watch the prompt grow across three rounds, and see how each artist follows it.':'A single prompt, interpreted at each artist’s own pace. Browse by day and rate individual drawings.';
  return `<section class="mode-gallery ${timed?'mode-featured':'mode-untimed'}" aria-labelledby="${kind}-gallery-heading"><div class="mode-gallery-heading"><div><p class="mode-eyebrow">${timed?'featured · three drawings per entry':'untimed · one drawing per entry'}</p><h${level} id="${kind}-gallery-heading">${heading}</h${level}><p class="reading-copy">${description}</p></div><a class="web-button site-button${timed?' primary':''}" href="/${kind}-gallery">${timed?'explore timed trios':'explore untimed drawings'}</a></div>
    <div class="mode-gallery-previews${timed?'':' mode-single-previews'}" id="${kind}-gallery-previews"${compact?' data-limit="1"':''}></div><p class="mode-preview-status reading-copy" role="status">${timed?'loading trios…':'loading drawings…'}</p><button class="web-button site-button" data-retry="${kind}" hidden>try again</button>
  </section>`;
}
export const homeContent=`
  <div class="mode-hero"><div class="mode-hero-copy">
    <p class="mode-eyebrow">today’s featured game · timed</p><h2>three little drawings</h2>
    <p class="reading-copy">One idea, with a new twist each round. Make three drawings, with ${ROUND_MINUTES} minutes for each.</p>
    <ol class="mode-stages"><li>a subject</li><li>an action</li><li>one more twist</li></ol>
    <p class="reading-copy">Keep your canvas or start fresh between rounds. Pause whenever you need.</p>
    <div class="mode-actions"><a class="web-button site-button primary" href="/timed">play today</a><a class="mode-text-link" href="/draw">explore all drawing modes →</a></div>
  </div>${modeArt('timed')}</div>
  <nav class="mode-home-links" aria-label="more ways to draw"><a href="/untimed">today’s untimed prompt</a><a href="/free-draw">open free draw</a></nav>`;
export const homeGalleries=`<section class="home-galleries flow-panel" aria-labelledby="home-galleries-heading"><div class="panel-title"><h2 id="home-galleries-heading">from the galleries</h2></div><div class="mode-page home-gallery-body"><div class="home-gallery-columns">${gallerySection('timed',{level:3,compact:true})}${gallerySection('untimed',{level:3,compact:true})}</div></div></section>`;
export const drawContent=`
  <div class="mode-introduction reading-copy"><p>Choose how you’d like to draw today. Each daily game has its own entry; free draw is yours to explore.</p></div>
  <div class="mode-options">
    <article class="mode-option mode-featured"><div><p class="mode-eyebrow">featured daily game · timed</p><h2>three little drawings</h2><p class="reading-copy">Three rounds. ${ROUND_MINUTES} minutes each. A subject becomes an action, then takes one more twist. Continue your drawing or start fresh each round.</p><p class="mode-detail">Pause anytime · one trio per day · a gallery of trios</p><a class="web-button site-button primary" href="/timed">play timed</a></div>${modeArt('timed')}</article>
    <article class="mode-option mode-untimed"><div><p class="mode-eyebrow">daily game · untimed</p><h2>a little drawing, at your pace</h2><p class="reading-copy">One shared daily prompt and as much time as you need. Your unfinished draft saves on this device; publish one final drawing for the day.</p><p class="mode-detail">No timer · one drawing per day · its own gallery</p><a class="web-button site-button" href="/untimed">draw untimed</a></div>${modeArt('untimed')}</article>
    <article class="mode-option mode-free"><div><p class="mode-eyebrow">your own canvas</p><h2>free draw</h2><p class="reading-copy">Follow an idea, test a tool, or simply doodle. Your practice canvas stays on this device, separately from both daily games.</p><p class="mode-detail">No prompt or timer · download to keep · no public gallery</p><a class="web-button site-button" href="/free-draw">open free draw</a></div>${modeArt('free')}</article>
  </div>`;
export const galleryContent=`
  <div class="mode-introduction reading-copy"><p>Two daily games, two ways to see an idea. Timed drawings belong together as trios; untimed drawings each have their own frame.</p></div>
  ${gallerySection('timed')}${gallerySection('untimed')}`;
