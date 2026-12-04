import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { drawingIdFromPath, drawingPath, trioIdFromPath, trioPath } from '../src/drawing-links.js';
import { formatPromptDate } from '../src/prompts.js';
import { drawingCaption } from '../src/text-format.js';
import { ROUND_MINUTES } from '../src/timed-game.js';
import { renderPageShell } from './page-shell.mjs';
import { publicPageFile } from './public-files.mjs';
import { informationPage } from './information-pages.mjs';
import { announcementMarkup, announcementPath } from '../src/announcement-format.js';

const escape = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const dateValid = value => /^\d{4}-\d{2}-\d{2}$/.test(value || '') && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
export function publicOrigin(env = process.env) {
  const value = env.APP_ORIGIN || (env.VERCEL_PROJECT_PRODUCTION_URL ? 'https://' + env.VERCEL_PROJECT_PRODUCTION_URL : env.VERCEL ? 'https://sketchlet.app' : 'http://localhost:5173');
  const url = new URL(value);
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.pathname !== '/' || url.search || url.hash) throw new Error('Invalid APP_ORIGIN');
  return url.origin;
}

export function socialTags(meta, origin) {
  const url = origin + meta.path, image = origin + '/social/wordmark-v2.png';
  return `<title>${escape(meta.title)}</title>
  <meta name="description" content="${escape(meta.description)}">
  <link rel="canonical" href="${escape(url)}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="sketchlet">
  <meta property="og:title" content="${escape(meta.title)}">
  <meta property="og:description" content="a little drawing every day">
  <meta property="og:url" content="${escape(url)}">
  <meta property="og:image" content="${escape(image)}">
  <meta property="og:image:secure_url" content="${escape(image)}">
  <meta property="og:image:type" content="image/png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="sketchlet — a little drawing every day, with a pixel paintbrush">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escape(meta.title)}">
  <meta name="twitter:description" content="a little drawing every day">
  <meta name="twitter:image" content="${escape(image)}">
  <meta name="twitter:image:alt" content="sketchlet — a little drawing every day, with a pixel paintbrush">`;
}

let logo;
export function socialImage() {
  // Local font rendering is independent of browser fonts and artwork storage.
  if (!logo) logo = renderBrandPreview()
    .catch(error => { logo = null; throw error; });
  return logo;
}

async function renderBrandPreview() {
  const fontfile = fileURLToPath(new URL('../src/assets/fonts/Unkempt-Bold.ttf', import.meta.url));
  const lettering = async (text, size, width) => sharp({text:{
    text:`<span foreground="#58345f">${text}</span>`, font:`Unkempt Bold ${size}`, fontfile, rgba:true,
  }}).resize({width}).png().toBuffer();
  const [name, tagline, brush] = await Promise.all([
    lettering('sketchlet', 140, 700), lettering('a little drawing every day', 40, 630),
    readFile(new URL('../src/assets/social-brush.svg', import.meta.url)).then(svg => sharp(svg).resize(160,160,{kernel:'nearest'}).png().toBuffer()),
  ]);
  const nameHeight = (await sharp(name).metadata()).height;
  const underline = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="720" height="18"><path d="M8 11 Q180 5 352 9 T710 10" fill="none" stroke="#79517d" stroke-width="5" stroke-linecap="round"/></svg>');
  return sharp({create:{width:1200,height:630,channels:4,background:'#D5D0D9'}}).composite([
    {input:brush,left:130,top:220}, {input:name,left:310,top:205},
    {input:underline,left:300,top:220+nameHeight},
    {input:tagline,left:345,top:260+nameHeight},
  ]).png().toBuffer();
}

const defaults = {
  trio: async id => (await import('./social-data.mjs')).socialTrio(id),
  announcements: async () => (await import('./social-data.mjs')).socialAnnouncements(),
  drawing: async id => (await import('./social-data.mjs')).socialDrawing(id),
  prompt: async date => (await import('./social-data.mjs')).socialPrompt(date),
  html: renderPageShell,
};

export async function handlePublicPage(req, res, url, dependencies = {}) {
  const deps = { ...defaults, ...dependencies };
  if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405, { Allow: 'GET, HEAD' }); res.end(); return; }
  try {
    const origin = dependencies.origin || publicOrigin();
    const path = url.pathname;
    if (/^\/draw(?:\/|\.html)?$/.test(path)) {
      const html=renderPageShell('draw.html').replace(/<title>[\s\S]*?<\/title>/,socialTags({path:'/draw',title:'choose a drawing mode — sketchlet',description:'Play three little drawings, take your time with the untimed daily prompt, or explore free draw.'},origin));
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
      res.end(req.method==='HEAD'?undefined:html);return;
    }
    const trioId=trioIdFromPath(path) || (path.replace(/\/$/,'')==='/timed-gallery' ? url.searchParams.get('entry') : null);
    if(trioId || path.startsWith('/t/')) {
      if(!trioId || !uuid.test(trioId))throw Object.assign(new Error('not found'),{status:404});
      const row=await deps.trio(trioId);
      if(!row)throw Object.assign(new Error('not found'),{status:404});
      const meta={path:trioPath(row.id,row.prompts[2]),title:`${drawingCaption(row.name,row.prompts[2])} in three drawings on sketchlet`,
        description:`Three interpretations by ${row.name || 'someone'}, drawn on ${formatPromptDate(row.date)}. Explore the whole trio on sketchlet.`};
      const html=renderPageShell('timed-gallery.html').replace(/<title>[\s\S]*?<\/title>/,socialTags(meta,origin));
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store'});
      res.end(req.method==='HEAD' ? undefined : html);return;
    }
    if (/^\/timed(?:-gallery)?(?:\/|\.html)?$/.test(path)) {
      const gallery = path.startsWith('/timed-gallery');
      const file = gallery ? 'timed-gallery.html' : 'timed.html';
      const html = renderPageShell(file).replace(/<title>[\s\S]*?<\/title>/,socialTags({path:gallery?'/timed-gallery':'/timed',title:gallery?'timed gallery - sketchlet':'three little drawings - sketchlet',description:`Three drawings. ${ROUND_MINUTES} minutes each. One idea that grows with every round.`},origin));
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
      res.end(req.method === 'HEAD' ? undefined : html);return;
    }
    if (path === '/free-draw' || path === '/free-draw/' || path === '/free-draw.html') {
      const html = renderPageShell('free-draw.html').replace(/<title>[\s\S]*?<\/title>/, socialTags({path:'/free-draw',title:'free draw — sketchlet',description:'Experiment with the drawing tools. Your canvas stays on this device.'}, origin));
      res.writeHead(200, {'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
      res.end(req.method === 'HEAD' ? undefined : html); return;
    }
    if (path === '/profile' || path === '/profile/' || path === '/profile.html') {
      res.writeHead(200, { 'Content-Type':'text/html; charset=utf-8', 'Cache-Control':'private, no-store', 'X-Robots-Tag':'noindex, nofollow' });
      res.end(req.method === 'HEAD' ? undefined : renderPageShell('profile.html')); return;
    }
    const information = informationPage(path);
    if (information) {
      const slug = path.replace(/^\//, '').replace(/\/$/, '').replace(/\.html$/, '');
      let html = renderPageShell(`${slug}.html`).replace(/<title>[\s\S]*?<\/title>/, socialTags({ path:`/${slug}`, title:`${information.label} — sketchlet`, description:information.description || (information.draft === false ? 'Send Michael a note about sketchlet.' : 'A draft information page for sketchlet.') }, origin));
      if (slug === 'info') {
        let announcements;
        try { announcements = announcementMarkup(await deps.announcements()); }
        catch { announcements = '<p>Announcements are temporarily unavailable. Please try again later.</p>'; }
        html = html.replace('<!-- announcements -->',announcements);
      }
      res.writeHead(200, { 'Content-Type':'text/html; charset=utf-8', 'Cache-Control':'no-store', ...(information.draft === false ? {} : { 'X-Robots-Tag':'noindex, nofollow' }) });
      res.end(req.method === 'HEAD' ? undefined : html); return;
    }
    if (path === '/admin' || path === '/admin/') {
      // Only the sign-in shell is public. Admin data is always session-gated.
      res.writeHead(200, { 'Content-Type':'text/html; charset=utf-8', 'Cache-Control':'private, no-store',
        // Same-origin form POSTs must retain Origin for the admin CSRF check.
        'X-Robots-Tag':'noindex, nofollow', 'Referrer-Policy':'same-origin' });
      res.end(req.method === 'HEAD' ? undefined : renderPageShell('admin.html')); return;
    }
    if (path === '/robots.txt') {
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' });
      res.end(req.method === 'HEAD' ? undefined : 'User-agent: *\nAllow: /\n'); return;
    }
    const drawingImage = path.match(/^\/social\/drawing\/([^/]+)\.png$/)?.[1];
    const promptImage = path.match(/^\/social\/prompt\/(\d{4}-\d{2}-\d{2})\.png$/)?.[1];
    const isImage = path.startsWith('/social/');
    if (isImage) {
      // Old image URLs now return the same logo, including artwork-preview URLs
      // previously advertised to crawlers. Never retrieve drawings for previews.
      const known = ['/social/wordmark-v2.png', '/social/paintbrush-v1.png', '/social/site.png', '/social/gallery.png'].includes(path)
        || (drawingImage && uuid.test(drawingImage)) || (promptImage && dateValid(promptImage));
      if (!known) throw Object.assign(new Error('not found'), { status: 404 });
      const bytes = await socialImage();
      res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=300, s-maxage=3600', 'Content-Length': bytes.length });
      res.end(req.method === 'HEAD' ? undefined : bytes); return;
    }
    const id = drawingIdFromPath(path);
    const date = path.replace(/\/$/, '') === '/gallery' ? url.searchParams.get('date') : null;
    let meta = { path: '/', title: 'sketchlet - a little drawing every day',
      description: `Three drawings. ${ROUND_MINUTES} minutes each. Play today's timed game, or choose untimed drawing and free draw.` };
    let row = null;
    if (id) {
      row = await deps.drawing(id);
      if (!row) throw Object.assign(new Error('not found'), { status: 404 });
      const author = row.name || 'someone';
      meta = { path: drawingPath(row.id, row.prompt),
        title: `${drawingCaption(row.name, row.prompt)} on sketchlet`,
        description: `“${row.prompt}” by ${author}, drawn on ${formatPromptDate(row.date)}. View and rate this drawing on sketchlet.` };
    } else if (date) {
      if (!dateValid(date)) throw Object.assign(new Error('not found'), { status: 404 });
      row = await deps.prompt(date);
      if (!row) throw Object.assign(new Error('not found'), { status: 404 });
      meta = { path: `/gallery?date=${date}`, title: `${row.prompt} - sketchlet gallery`,
        description: `Explore the drawings for “${row.prompt}” on ${formatPromptDate(date)}.` };
    } else if (path === '/gallery' || path === '/gallery/') {
      meta = { ...meta, path: '/gallery', title: 'gallery - sketchlet', description: 'Explore timed drawing trios and individual untimed drawings in two distinct galleries.' };
    } else if (/^\/untimed(?:\/|\.html)?$/.test(path)) {
      meta={path:'/untimed',title:'untimed drawing — sketchlet',description:'One shared daily prompt, at your own pace. Draw, review, and share your interpretation.'};
    } else if (/^\/untimed-gallery\/?$/.test(path)) {
      meta={path:'/untimed-gallery',title:'untimed gallery — sketchlet',description:'Explore individual drawings from the untimed daily game, browse prompts, and rate the community’s creations.'};
    } else if (path !== '/') {
      throw Object.assign(new Error('not found'), { status: 404 });
    }
    const untimed=/^\/untimed(?:\/|\.html)?$/.test(path);
    let html = await deps.html(publicPageFile(url) || 'gallery.html');
    if (path === '/' || untimed) {
      try {
        const [latest] = await deps.announcements();
        if (latest) html = html.replace('</main>',`<aside class="home-announcement" aria-label="latest announcement"><div class="panel-title"><h2>from Michael</h2><span aria-hidden="true">✉</span></div><div class="home-announcement-body reading-copy"><p class="home-announcement-label">Latest site news</p><a href="${escape(announcementPath(latest))}">${escape(latest.title)}</a>${latest.description ? `<p>${escape(latest.description)}</p>` : ''}</div></aside></main>`);
      } catch {
        // Keep the destination visible when the preview cannot be retrieved.
        html = html.replace('</main>','<aside class="home-announcement" aria-label="latest announcement"><div class="panel-title"><h2>from Michael</h2><span aria-hidden="true">✉</span></div><div class="home-announcement-body reading-copy"><a href="/info#announcements">news &amp; notes about new sketchlet features</a><p>The latest announcement could not load. Visit Info to try again.</p></div></aside></main>');
      }
    }
    const body = html.replace(/<title>[\s\S]*?<\/title>/, socialTags(meta, origin));
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': id || untimed ? 'private, no-store' : path === '/' ? 'no-store' : 'public, max-age=0, s-maxage=300' });
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch (error) {
    const status = error.status === 404 ? 404 : 503;
    res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' });
    res.end(req.method === 'HEAD' ? undefined : `<!doctype html><html lang="en"><title>sketchlet</title><body><h1>${status === 404 ? 'drawing or gallery not found' : 'temporarily unavailable'}</h1><p><a href="/">back to sketchlet</a></p></body></html>`);
  }
}
