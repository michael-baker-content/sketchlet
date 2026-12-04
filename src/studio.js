import { COLORS, BACKGROUND_COLORS, DEFAULT_INK_COLOR, colorEntry, BRUSH_SIZE_MIN, BRUSH_SIZE_MAX, validBrushSize, CANVAS_SIZE, createDocument, draftKey, restoreDraft, validDocument, History } from './model.js';
import { BRUSH_SHAPES, DRAWING_TOOLS, createBrushRenderer, roughVertices } from './brushes.js';
import { fillRuns, drawFill } from './fill.js';
import { openDraftDatabase, readDraft } from './draft-storage.js';
import { createStrokeCache, createActivePencilCache, watchCanvasRecovery } from './canvas-cache.js';
import { setCloseIcon } from './close-button.js';
import { canvasPoint, appendPointerSamples, pointerPosition, DRAWING_MARGIN } from './pointer-input.js';

const $ = s => document.querySelector(s);
const canvas = $('#canvas');
const drawingSurface = document.createElement('div');
drawingSurface.className = 'drawing-surface';
drawingSurface.style.setProperty('--drawing-margin', `${DRAWING_MARGIN}px`);
$('#canvas-frame').before(drawingSurface);
drawingSurface.append($('#canvas-frame'));
const eventRects = new WeakMap();
function inputRect(event) {
  if (!event) return canvas.getBoundingClientRect();
  if (!eventRects.has(event)) eventRects.set(event, canvas.getBoundingClientRect());
  return eventRects.get(event);
}
const ctx = canvas.getContext('2d');
const ink = document.createElement('canvas');
ink.width = ink.height = CANVAS_SIZE;
const inkCtx = ink.getContext('2d');
const committedInk = document.createElement('canvas');
committedInk.width = committedInk.height = CANVAS_SIZE;
const committedCtx = committedInk.getContext('2d');
const strokeCache = createStrokeCache(committedCtx, CANVAS_SIZE, drawStroke);
let history = new History();
const imageStrokes = new WeakMap();
async function prepareImageStroke(stroke) {
  const image = new Image(); image.src = stroke.image;
  await image.decode();
  if (image.naturalWidth !== CANVAS_SIZE || image.naturalHeight !== CANVAS_SIZE) throw new Error('could not restore the free-draw image');
  imageStrokes.set(stroke,image);
}
let tool = 'brush', color = DEFAULT_INK_COLOR, size = 14, brushStyle = 'brush', brushShape = 'circle';
const toolSizes = new Map();
const sizeKey = () => tool === 'eraser' ? 'eraser' : brushStyle;
function restoreToolSize() { size = toolSizes.get(sizeKey()) ?? 14; }
function sizeControl(focus = false) {
  const shapes = `<circle cx="50" cy="50" r="48"/><rect x="2" y="2" width="96" height="96"/><polygon points="${roughOutline}"/>`;
  return `<span class="size-control"><span class="size-adjustment"><input type="range" ${focus ? 'data-focus="size"' : 'id="brush-size"'} data-brush-size min="${BRUSH_SIZE_MIN}" max="${BRUSH_SIZE_MAX}" step="1" value="14" aria-label="brush size"><span class="size-readout" aria-hidden="true">14 px</span></span><span class="size-preview" aria-hidden="true"><i><svg viewBox="0 0 100 100" aria-hidden="true" focusable="false"><g class="preview-outline">${shapes}</g><g class="preview-ink">${shapes}</g></svg></i></span></span>`;
}
// Views subscribe after their controls are constructed. State changes call this
// directly; markup and synthetic input events are never the source of truth.
let syncToolViews = () => {};
const paletteViews = [];
let drawShapedStroke = createBrushRenderer(() => document.createElement('canvas'));
const activePencilCache = createActivePencilCache(inkCtx, CANVAS_SIZE,
  (context, stroke, samples) => drawShapedStroke(context, stroke, samples));
const canvasAvailable = watchCanvasRecovery([ctx, inkCtx, committedCtx], () => {
  strokeCache.invalidate();
  activePencilCache.invalidate();
  // Legacy pencil patterns may also have lost their backing storage.
  drawShapedStroke = createBrushRenderer(() => document.createElement('canvas'));
}, () => render());
let active = null, pointerId = null, ready = false, db = null, saveTimer, toastTimer;
let promptDay = null, saveQueue = Promise.resolve(), dayQueue = Promise.resolve();
// Drawing gestures should never open an image menu or start a native drag.
for (const type of ['contextmenu', 'dragstart', 'selectstart']) {
  drawingSurface.addEventListener(type, event => event.preventDefault());
}
const eraserCursor = document.createElement('div');
eraserCursor.className = 'eraser-cursor';
eraserCursor.setAttribute('aria-hidden', 'true');
const roughOutline = roughVertices.map(([x, y]) => `${50 + x * 48},${50 + y * 48}`).join(' ');
eraserCursor.innerHTML = `<svg viewBox="0 0 100 100"><polygon points="${roughOutline}" class="cursor-outline"/><polygon points="${roughOutline}"/></svg>`;
$('#canvas-frame').append(eraserCursor);
let cursorPoint = null, touchContact = null;
function updateEraserCursor(event) {
  if (event?.type === 'pointerdown' && event.pointerType === 'touch' && event.isPrimary) touchContact = event.pointerId;
  if (event && event.isPrimary === false) return;
  if (event) cursorPoint = { ...pointerPosition(event), type: event.pointerType };
  if (!cursorPoint) {
    eraserCursor.classList.remove('visible');
    canvas.style.cursor = 'none';
    return;
  }
  const rect = inputRect(event);
  const visible = cursorPoint &&
    cursorPoint.x >= rect.left && cursorPoint.x <= rect.right &&
    cursorPoint.y >= rect.top && cursorPoint.y <= rect.bottom &&
    (cursorPoint.type !== 'touch' || touchContact !== null);
  eraserCursor.classList.toggle('visible', !!visible);
  const filling = tool === 'brush' && brushStyle === 'fill';
  eraserCursor.dataset.shape = filling ? 'circle' : brushShape;
  eraserCursor.dataset.tool = tool;
  eraserCursor.dataset.input = cursorPoint.type;
  canvas.style.cursor = 'none';
  if (!visible) return;
  eraserCursor.style.width = `${filling ? 10 : Math.max(3, size / CANVAS_SIZE * rect.width)}px`;
  eraserCursor.style.height = `${filling ? 10 : Math.max(3, size / CANVAS_SIZE * rect.height)}px`;
  eraserCursor.style.left = `${canvas.offsetLeft + cursorPoint.x - rect.left}px`;
  eraserCursor.style.top = `${canvas.offsetTop + cursorPoint.y - rect.top}px`;
}
drawingSurface.addEventListener('pointerenter', updateEraserCursor);
drawingSurface.addEventListener('pointermove', updateEraserCursor);
drawingSurface.addEventListener('pointerdown', updateEraserCursor);
for (const eventName of ['pointerup', 'pointercancel', 'lostpointercapture']) drawingSurface.addEventListener(eventName, event => {
  if (event.pointerId === touchContact) touchContact = null;
  if (event.isPrimary === false) return;
  if (event.pointerType === 'touch' || eventName === 'pointercancel') { cursorPoint = null; eraserCursor.classList.remove('visible'); }
});
drawingSurface.addEventListener('pointerleave', () => { if (touchContact !== null) return; cursorPoint = null; eraserCursor.classList.remove('visible'); });
window.addEventListener('blur', () => { touchContact = null; cursorPoint = null; eraserCursor.classList.remove('visible'); });
new ResizeObserver(() => { updateEraserCursor(); syncToolViews(); }).observe(canvas);
document.addEventListener('scroll', () => { cursorPoint = null; eraserCursor.classList.remove('visible'); }, true);

function toast(message) { $('#toast').textContent = message; $('#toast').classList.add('visible'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('#toast').classList.remove('visible'), 2600); }
function drawStroke(context, stroke) {
  if (stroke.tool === 'image') {
    const image = imageStrokes.get(stroke);
    if (!image) throw new Error('the starting image is not ready');
    context.drawImage(image,0,0,CANVAS_SIZE,CANVAS_SIZE); return;
  }
  if (stroke.tool === 'fill') { drawFill(context, stroke); return; }
  if (stroke.shape !== undefined) { drawShapedStroke(context, stroke); return; }
  // Retain the original renderer for saved strokes without an explicit shape.
  context.save();
  context.globalCompositeOperation = stroke.tool === 'eraser' ? 'destination-out' : 'source-over';
  context.lineCap = context.lineJoin = 'round'; context.lineWidth = stroke.size; context.strokeStyle = context.fillStyle = stroke.color;
  const points = stroke.points;
  if (stroke.tool === 'brush' && stroke.style === 'rough') {
    // Deterministic irregular stamps keep saved drafts and undo visually identical.
    let stampIndex = 0;
    const stamp = (x, y) => {
      const seed = stampIndex++;
      context.beginPath();
      for (let vertex = 0; vertex < 9; vertex++) {
        const noise = Math.sin(seed * 12.9898 + vertex * 78.233) * 43758.5453;
        const radius = stroke.size * (.29 + (noise - Math.floor(noise)) * .3);
        const angle = vertex / 9 * Math.PI * 2 + seed * .7;
        const px = x + Math.cos(angle) * radius, py = y + Math.sin(angle) * radius;
        if (vertex === 0) context.moveTo(px, py); else context.lineTo(px, py);
      }
      context.closePath(); context.fill();
    };
    stamp(...points[0]);
    const spacing = Math.max(1, stroke.size * .18);
    let distanceToNext = spacing;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      let distance = distanceToNext;
      for (; distance <= length; distance += spacing) {
        const fraction = distance / length;
        stamp(a[0] + (b[0] - a[0]) * fraction, a[1] + (b[1] - a[1]) * fraction);
      }
      distanceToNext = distance - length;
    }
    context.restore(); return;
  }
  if (stroke.tool === 'brush' && stroke.style === 'dashed') context.setLineDash([stroke.size * 2.5, stroke.size * 2]);
  if (points.length === 1) { context.beginPath(); context.arc(points[0][0], points[0][1], stroke.size / 2, 0, Math.PI * 2); context.fill(); }
  else { context.beginPath(); context.moveTo(...points[0]); for (let i = 1; i < points.length - 1; i++) { const next = points[i + 1]; context.quadraticCurveTo(...points[i], (points[i][0] + next[0]) / 2, (points[i][1] + next[1]) / 2); } context.lineTo(...points.at(-1)); context.stroke(); }
  context.restore();
}
function render() {
  if (!canvasAvailable()) return false;
  strokeCache.sync(history.document.strokes);
  if (!activePencilCache.sync(active, history.document.strokes, committedInk)) {
    inkCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    inkCtx.drawImage(committedInk, 0, 0);
    if (active) drawStroke(inkCtx, active);
  }
  ctx.fillStyle = history.document.background; ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE); ctx.drawImage(ink, 0, 0);
  $('#canvas-hint').classList.toggle('hidden', history.document.strokes.length > 0 || !!active);
  return canvasAvailable();
}
function syncControls() {
  $('#undo').disabled = !ready || !history.past.length; $('#redo').disabled = !ready || !history.future.length;
  $('#clear').disabled = !ready || !history.document.strokes.length;
  for (const button of document.querySelectorAll('[data-background]')) { const selected = button.dataset.background === history.document.background; button.classList.toggle('selected', selected); button.setAttribute('aria-pressed', selected); }
  syncToolViews();
}
let statusTimer;
export function showDraftStatus() {
  clearTimeout(statusTimer);
  const status = $('#save-status');
  if (!status.getClientRects().length || getComputedStyle(status).visibility === 'hidden' || document.querySelector('.drawing-focus[open]')) return;
  status.classList.remove('status-expired');
  statusTimer = setTimeout(() => status.classList.add('status-expired'), 5000);
}
function setDraftStatus(message) {
  const status = $('#save-status');
  status.textContent = message; status.hidden = false;
  status.classList.remove('status-expired');
  showDraftStatus();
}
document.addEventListener('sketchlet:page-ready', showDraftStatus);
let documentChanged = null;
let beforeEdit = null;
export function onDocumentChange(callback) { documentChanged = callback; }
export function onBeforeEdit(callback) { beforeEdit = callback; }
// Check the deadline before input changes the document, even if a timer task was delayed.
for (const type of ['pointerdown','pointermove','pointerup','click','change','keydown']) {
  document.addEventListener(type,event => {
    if (!beforeEdit || !event.target.closest?.('.drawing-surface,.toolbox,.focus-tools,.history-actions')) return;
    if (!beforeEdit()) { event.preventDefault(); event.stopImmediatePropagation(); }
  },true);
}
function changed() { render(); syncControls(); scheduleSave(); documentChanged?.(); }
function selectTool(next) {
  if (!['brush', 'eraser'].includes(next)) return;
  tool = next;
  restoreToolSize();
  syncToolViews(); updateEraserCursor();
}
function selectColor(value, background = false) {
  if (!ready || !COLORS.some(entry => entry.value === value)) return;
  if (background) {
    if (active || history.document.background === value) return;
    history.commit({ ...history.document, background: value }); changed();
  } else {
    color = value; selectTool('brush');
  }
}
for (const background of [false, true]) {
  for (const entry of background ? BACKGROUND_COLORS : COLORS) {
    const button = document.createElement('button'); button.className = 'swatch'; button.style.setProperty('--color', entry.value); button.style.setProperty('--check', entry.name === 'Midnight' ? '#FFFFFF' : '#343044');
    const rgb = entry.value.slice(1).match(/../g).map(channel => parseInt(channel, 16));
    button.style.setProperty('--check', rgb[0] * .299 + rgb[1] * .587 + rgb[2] * .114 < 140 ? '#FFFFFF' : '#343044');
    button.title = entry.name.toLowerCase(); button.setAttribute('aria-label', `${entry.name.toLowerCase()} ${background ? 'background' : 'ink'}`); button.setAttribute('aria-pressed', false);
    if (background) button.dataset.background = entry.value; else button.dataset.ink = entry.value;
    button.addEventListener('click', () => selectColor(entry.value, background));
    $(background ? '#background-palette' : '#palette').append(button);
  }
}
// Keep the swatch palettes inside native disclosure controls for keyboard and touch use.
for (const background of [false, true]) {
  const palette = $(background ? '#background-palette' : '#palette');
  const picker = document.createElement('details');
  picker.className = 'color-picker';
  const summary = document.createElement('summary');
  summary.innerHTML = '<span class="selected-color-chip" aria-hidden="true"></span><span class="selected-color-name"></span><span class="picker-arrow" aria-hidden="true">▾</span>';
  picker.append(summary);
  palette.before(picker);
  picker.append(palette);
  const update = () => {
    const value = background ? history.document.background : color;
    const selected = colorEntry(value);
    summary.querySelector('.selected-color-chip').style.background = value;
    summary.querySelector('.selected-color-name').textContent = selected.name.toLowerCase();
    summary.setAttribute('aria-label', `${background ? 'background' : 'foreground'}: ${selected.name.toLowerCase()}`);
    summary.title = `${background ? 'background' : 'foreground'}: ${selected.name.toLowerCase()}`;
  };
  palette.addEventListener('click', event => { if (!event.target.closest('button')) return; update(); picker.open = false; summary.focus(); });
  picker.addEventListener('toggle', () => { if (picker.open) for (const other of document.querySelectorAll('.color-picker')) if (other !== picker) other.open = false; });
  picker.addEventListener('keydown', event => { if (event.key === 'Escape') { picker.open = false; summary.focus(); } });
  paletteViews.push(update);
  update();
}
document.addEventListener('click', event => { for (const picker of document.querySelectorAll('.color-picker')) if (!picker.contains(event.target)) picker.open = false; });
$('#brush').onclick = () => selectTool('brush'); $('#eraser').onclick = () => selectTool('eraser');
document.querySelectorAll('.section-label h2').forEach((heading, index) => { heading.textContent = ['Tools', 'Color', 'Brush size', 'Background'][index]; });
$('.studio-title').textContent = "today's prompt";
setDraftStatus('ready');
const editLabel = document.createElement('span');
editLabel.className = 'history-label';
editLabel.id = 'history-label';
editLabel.textContent = 'edit';
$('.history-actions').prepend(editLabel);
$('.history-actions').setAttribute('role', 'group');
$('.history-actions').setAttribute('aria-labelledby', 'history-label');
for (const id of ['undo', 'redo']) {
  const button = $('#' + id);
  const label = document.createElement('span');
  label.className = 'history-button-text';
  for (const node of [...button.childNodes]) if (node.nodeType === Node.TEXT_NODE) label.append(node);
  button.append(label);
}
const styleSection = document.createElement('div');
styleSection.className = 'tool-section brush-style-section';
styleSection.innerHTML = '<label class="brush-select-label">drawing tools<select id="brush-style"></select></label>';
const shapeSection = document.createElement('div');
shapeSection.className = 'tool-section brush-shape-section';
shapeSection.innerHTML = '<label class="brush-select-label">brush shape<select id="brush-shape"></select></label>';
document.querySelector('.sizes').closest('.tool-section').after(styleSection);
styleSection.after(shapeSection);
for (const [select, options] of [[$('#brush-shape'), BRUSH_SHAPES], [$('#brush-style'), DRAWING_TOOLS]]) {
  for (const value of options) select.add(new Option(value, value));
}
function selectShape(value) { if (!BRUSH_SHAPES.includes(value)) return; brushShape = value; syncToolViews(); updateEraserCursor(); }
function selectStyle(value) { if (!DRAWING_TOOLS.includes(value)) return; brushStyle = value; restoreToolSize(); syncToolViews(); updateEraserCursor(); }
$('#brush-shape').onchange = event => selectShape(event.target.value);
$('#brush-style').onchange = event => selectStyle(event.target.value);
function selectSize(next) {
  if (!validBrushSize(next)) return;
  size = next;
  toolSizes.set(sizeKey(), size);
  syncToolViews(); updateEraserCursor();
}
document.querySelector('.sizes').innerHTML = sizeControl();
$('#brush-size').oninput = event => selectSize(Number(event.target.value));
// Keep desktop controls in the same functional order as the shared compact
// layout, while retaining the existing buttons, palettes and state handlers.
const desktopOptions=document.createElement('div');desktopOptions.className='desktop-tool-options';
const desktopInk=document.createElement('div');desktopInk.className='desktop-ink-row';
desktopOptions.append($('#brush').closest('.tool-section'),styleSection,shapeSection);
desktopInk.append($('.sizes').closest('.tool-section'),$('#palette').closest('.tool-section'),$('#background-palette').closest('.tool-section'));
$('.toolbox').prepend(desktopOptions,desktopInk);
for(const section of [...desktopOptions.querySelectorAll('.section-label'),...desktopInk.querySelectorAll('.section-label')]) {
  for(const node of [...section.childNodes])if(node.nodeType===Node.TEXT_NODE)node.remove();
}
for(const id of ['brush','eraser']) {
  const button=$('#'+id),label=document.createElement('span');label.className='desktop-tool-label';
  for(const node of [...button.childNodes])if(node.nodeType===Node.TEXT_NODE)label.append(node);
  button.append(label);
  button.title = label.textContent.trim().toLowerCase();
}
$('#undo').onclick = () => { if (ready && !active && history.undo()) changed(); };
$('#redo').onclick = () => { if (ready && !active && history.redo()) changed(); };
$('#clear').onclick = () => { if (!ready || active || !history.document.strokes.length) return; history.commit({ ...history.document, strokes: [] }); changed(); toast('Fresh canvas. Undo brings your drawing back.'); };
drawingSurface.addEventListener('pointerdown', event => {
  if (!ready || active || !event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return;
  const rect = inputRect(event), target = pointerPosition(event);
  const margin = tool === 'brush' && brushStyle === 'fill' ? 0 : DRAWING_MARGIN;
  if (target.x < rect.left - margin || target.x > rect.right + margin || target.y < rect.top - margin || target.y > rect.bottom + margin) return;
  if (tool === 'brush' && brushStyle === 'fill') {
    event.preventDefault();
    if (!render()) { toast('canvas recovering. please try again.'); return; }
    const [x, y] = canvasPoint(event, rect, CANVAS_SIZE);
    try {
      const runs = fillRuns(ctx.getImageData(0, 0, CANVAS_SIZE, CANVAS_SIZE), x, y, color);
      if (!canvasAvailable()) { toast('canvas recovering. please try again.'); return; }
      if (runs.length) {
        history.commit({ ...history.document, strokes: [...history.document.strokes, { tool: 'fill', color, runs }] });
        changed();
      }
    } catch { toast('could not fill this area. please try again.'); }
    return;
  }
  event.preventDefault(); pointerId = event.pointerId; drawingSurface.setPointerCapture(pointerId);
  active = { tool, color, size, extended:true, style: tool === 'eraser' ? 'brush' : brushStyle, shape: brushShape, points: [canvasPoint(event, rect, CANVAS_SIZE, true)] };
  if (tool === 'brush' && brushStyle === 'pencil') {
    active.seed = crypto.getRandomValues(new Uint32Array(1))[0];
    active.pencilVersion = 2;
  }
  if (tool === 'brush' && brushStyle === 'spray') active.sprayVersion = 5;
  render();
});
let frame = null;
drawingSurface.addEventListener('pointermove', event => {
  if (!active || event.pointerId !== pointerId) return;
  if (active.style === 'line') active.points[1] = canvasPoint(event, inputRect(event), CANVAS_SIZE, true);
  else appendPointerSamples(active.points, event, inputRect(event), CANVAS_SIZE, true);
  if (frame === null) frame = requestAnimationFrame(() => { frame = null; render(); });
});
function finish(event) {
  if (!active || event.pointerId !== pointerId) return;
  if (active.style === 'line' && event.type === 'pointerup') active.points[1] = canvasPoint(event, canvas.getBoundingClientRect(), CANVAS_SIZE, true);
  else if (event.type === 'pointerup') appendPointerSamples(active.points, event, inputRect(event), CANVAS_SIZE, true);
  if (active.style === 'line' && ['pointercancel', 'lostpointercapture'].includes(event.type)) {
    if (frame !== null) { cancelAnimationFrame(frame); frame = null; }
    active = null; pointerId = null; render(); return;
  }
  // changed() paints the committed stroke immediately; a queued preview would
  // otherwise repaint that same result on the next animation frame.
  if (frame !== null) { cancelAnimationFrame(frame); frame = null; }
  history.commit({ ...history.document, strokes: [...history.document.strokes, active] });
  active = null; pointerId = null; changed();
}
drawingSurface.addEventListener('pointerup', finish); drawingSurface.addEventListener('pointercancel', finish); drawingSurface.addEventListener('lostpointercapture', finish);
document.addEventListener('keydown', event => {
  if (!ready || active || event.altKey || canvas.closest('[hidden]')) return;
  // Text editing and secondary dialogs own their keyboard shortcuts.
  if (event.target instanceof Element && event.target.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"])')) return;
  if (document.querySelector('dialog[open]:not(.drawing-focus)')) return;
  if (beforeEdit && !beforeEdit()) return;
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') { event.preventDefault(); if (event.shiftKey ? history.redo() : history.undo()) changed(); }
});
$('#download').onclick = () => {
  if (!ready) return;
  if (!render()) { toast('canvas recovering. please try again.'); return; }
  canvas.toBlob(blob => { if (!blob || !canvasAvailable()) { toast('Could not save the image. Please try again.'); return; } const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = 'sketchlet.png'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 60000); toast('PNG downloaded.'); }, 'image/png');
};
function scheduleSave() {
  // The timed controller saves document + clock state in one transaction.
  if (promptDay?.startsWith('timed:')) return;
  setDraftStatus('saving…'); clearTimeout(saveTimer); saveTimer = setTimeout(() => persist(), 200);
}
async function persist() {
  if (!promptDay) return;
  if (promptDay.startsWith('timed:')) return;
  if (!db) { setDraftStatus('saving unavailable'); return; }
  // Capture the date and document together before any async work or day switch.
  const day = promptDay, record = { day, document: history.document };
  saveQueue = saveQueue.catch(() => {}).then(() => new Promise((resolve, reject) => {
    const tx = db.transaction('drafts', 'readwrite');
    tx.objectStore('drafts').put(record, draftKey(day));
    tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error);
  }));
  try { await saveQueue; if (day === promptDay) setDraftStatus('draft saved'); }
  catch { if (day === promptDay) setDraftStatus('couldn’t save draft'); }
}
document.addEventListener('visibilitychange', () => { if (document.hidden && ready) { clearTimeout(saveTimer); persist(); } });
window.addEventListener('pagehide', () => { if (ready) { clearTimeout(saveTimer); persist(); } });
async function initialize() {
  try {
    db = await openDraftDatabase();
  } catch { setDraftStatus('saving unavailable'); }
  render(); syncControls();
}
render(); syncControls();
const initialized = initialize();
export function setPromptDay(day) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error('Invalid draft day');
  return setDraftScope(day);
}
export function setFreeDraw() { return setDraftScope('free-draw'); }
// Timed play uses the same renderer and history, with an independent draft scope.
export function setTimedDay(day) { return setDraftScope(`timed:${day}`); }
export function lockDrawing(locked) {
  if (active) finish({ pointerId });
  ready = !locked;
  $('.toolbox').inert = locked;
  drawingSurface.inert = locked;
  syncControls(); syncToolViews();
}
// Committed History documents are immutable; storage snapshots before queuing writes.
export function timedDocument() { return history.document; }
export async function restoreTimedDocument(document) {
  if (!validDocument(document)) throw new Error('could not restore this timed drawing');
  if (document.strokes[0]?.tool === 'image') await prepareImageStroke(document.strokes[0]);
  history = new History(structuredClone(document)); strokeCache.invalidate(); render(); syncControls();
}
export function timedImage() {
  if (active) finish({ pointerId });
  if (!render()) throw new Error('canvas recovering. please try again.');
  return canvas.toDataURL('image/png');
}
export function hasFreeDrawing() {
  return promptDay === 'free-draw' && (history.document.strokes.length > 0 || history.document.background !== '#FFFFFF');
}
export async function startFreeDrawing(imageUrl = null) {
  if (!ready || active || promptDay !== 'free-draw') throw new Error('finish your stroke before starting a new canvas');
  const document = createDocument();
  if (imageUrl) {
    const image = new Image(); image.src = imageUrl; await image.decode();
    const source = window.document.createElement('canvas'); source.width = source.height = CANVAS_SIZE;
    source.getContext('2d').drawImage(image,0,0,CANVAS_SIZE,CANVAS_SIZE);
    const stroke = {tool:'image',image:source.toDataURL('image/png')};
    await prepareImageStroke(stroke); document.strokes.push(stroke);
  }
  history.commit(document); changed();
  clearTimeout(saveTimer); await persist();
}
function setDraftScope(day) {
  draftKey(day);
  dayQueue = dayQueue.catch(() => {}).then(async () => {
    await initialized;
    if (promptDay === day) return;
    ready = false; $('.toolbox').inert = true; syncToolViews(); clearTimeout(saveTimer);
    if (active) { history.commit({ ...history.document, strokes: [...history.document.strokes, active] }); active = null; pointerId = null; }
    await persist();
    promptDay = day; history = new History(); strokeCache.invalidate(); cursorPoint = null;
    $('#save-status').hidden = false;
    render(); syncControls(); updateEraserCursor();
    try {
      const saved = db ? await readDraft(db, day) : null;
      const restored = restoreDraft(saved, day);
      if (restored.strokes[0]?.tool === 'image') {
        try { await prepareImageStroke(restored.strokes[0]); }
        catch { throw Object.assign(new Error('could not restore the starting image. please reload.'), {imageRestore:true}); }
      }
      history = new History(restored);
      setDraftStatus(!db ? 'saving unavailable' : saved?.day === day ? 'draft restored' : 'fresh canvas');
    } catch (error) { if (error.imageRestore) throw error; setDraftStatus('saving unavailable'); }
    ready = true; $('.toolbox').inert = false; render(); syncControls();
    syncFocusInfo();
  });
  return dayQueue;
}
export function captureDraft(day) {
  if (!ready || promptDay !== day) throw new Error('the prompt changed. please review the current canvas.');
  if (active) throw new Error('finish your stroke before saving.');
  if (!render()) throw new Error('canvas recovering. please try saving again.');
  return { date: promptDay, image: canvas.toDataURL('image/png') };
}

// Move the existing canvas into a modal workspace; its pixels, listeners and
// history stay intact. Color menus use a bounded dialog to show real swatches.
const focusButton = document.createElement('button');
focusButton.className = 'web-button focus-launch';
focusButton.textContent = 'full screen';
focusButton.setAttribute('aria-haspopup', 'dialog');
$('.studio-top').append(focusButton);
const focusView = document.createElement('dialog');
focusView.className = 'drawing-focus';
focusView.setAttribute('aria-label', 'full screen drawing');
focusView.innerHTML = `<div class="focus-info"><div class="focus-info-top"><p class="focus-date"><span class="focus-brand">sketchlet * </span><span class="focus-date-value"></span></p></div><h2 class="focus-prompt"></h2></div>
  <div class="focus-actions"><div class="focus-history"></div><button class="web-button focus-close" aria-label="close full screen drawing"></button></div>
  <div class="focus-canvas"></div>
  <div class="focus-tools" aria-label="drawing tools">
    <label>tools<select data-focus="tool"><option value="brush">draw</option><option value="eraser">erase</option></select></label>
    <label>drawing tools<select data-focus="style"></select></label>
    <label>brush shape<select data-focus="shape"></select></label>
    <div class="focus-ink-row">
      <label class="focus-size-label">brush size${sizeControl(true)}</label>
      <div class="focus-color-control"><select data-focus="color" aria-label="foreground color"></select></div>
      <div class="focus-color-control"><select data-focus="background" aria-label="background color"></select></div>
    </div>
  </div>`;
document.body.append(focusView);
setCloseIcon(focusView.querySelector('.focus-close'));
const sharedInfo = focusView.querySelector('.focus-info');
const sharedTools = focusView.querySelector('.focus-tools');
const normalInfo = document.createElement('div');
normalInfo.className = 'mobile-sketch-info';
const normalActions = document.createElement('div');
normalActions.className = 'mobile-sketch-actions focus-actions';
const normalTools = document.createElement('div');
normalTools.className = 'mobile-sketch-tools';
$('.studio-body').prepend(normalInfo, normalActions);
$('.studio-body').append(normalTools);
const launchHome = document.createComment('full screen button home');
focusButton.before(launchHome);
// Keep this aligned with the stacked studio breakpoint in src/styles/flow.css.
const stackedLayout = window.matchMedia('(max-width:760px), (min-width:761px) and (max-width:1100px) and (orientation:portrait)');
const unsupportedFocusLayout = window.matchMedia('(orientation:landscape) and (max-width:1100px)');
function syncFocusInfo() {
  const date = $('.prompt-date')?.textContent.split(' · ')[0] ?? '';
  const free = promptDay === 'free-draw';
  sharedInfo.querySelector('.focus-date-value').textContent = free ? 'just for you' : date;
  sharedInfo.querySelector('.focus-prompt').textContent = free ? 'free draw' : `today's prompt: ${$('.daily-heading h1')?.textContent ?? ''}`;
}
const focusInfoObserver = new MutationObserver(syncFocusInfo);
focusInfoObserver.observe($('.intro'), { subtree: true, childList: true, characterData: true });
const focusSelect = name => sharedTools.querySelector(`[data-focus="${name}"]`);
for (const [name, options] of [['shape', BRUSH_SHAPES], ['style', DRAWING_TOOLS]]) {
  for (const value of options) focusSelect(name).add(new Option(value, value));
}
for (const name of ['color', 'background']) for (const entry of name === 'background' ? BACKGROUND_COLORS : COLORS) {
  const option = document.createElement('option');
  option.value = entry.value; option.textContent = entry.name.toLowerCase();
  focusSelect(name).append(option);
}
const colorMenu = document.createElement('dialog');
colorMenu.className = 'color-menu';
colorMenu.setAttribute('aria-labelledby', 'color-menu-title');
colorMenu.innerHTML = '<div class="color-menu-heading"><h2 id="color-menu-title"></h2><button type="button" class="web-button" aria-label="close colors">×</button></div><div class="color-menu-options"></div>';
document.body.append(colorMenu);
setCloseIcon(colorMenu.querySelector('.color-menu-heading button'));
let activeColorMenu = null;
colorMenu.querySelector('.color-menu-heading button').onclick = () => colorMenu.close();
colorMenu.addEventListener('click', event => { if (event.target === colorMenu) colorMenu.close(); });
for (const entry of COLORS) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'color-menu-option';
  button.dataset.color = entry.value;
  const swatch = document.createElement('span');
  swatch.className = 'color-menu-swatch';
  swatch.style.backgroundColor = entry.value;
  swatch.setAttribute('aria-hidden', 'true');
  button.append(swatch, document.createTextNode(entry.name.toLowerCase()));
  button.onclick = () => {
    selectColor(entry.value, activeColorMenu === 'background');
    colorMenu.close();
  };
  colorMenu.querySelector('.color-menu-options').append(button);
}
for (const name of ['color', 'background']) {
  const select = focusSelect(name);
  select.hidden = true;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'focus-color-menu';
  button.dataset.colorMenu = name;
  button.setAttribute('aria-haspopup', 'dialog');
  button.innerHTML = '<span class="color-menu-swatch" aria-hidden="true"></span><span class="color-menu-value visually-hidden"></span>';
  select.after(button);
  button.onclick = () => {
    activeColorMenu = name;
    const options = colorMenu.querySelector('.color-menu-options');
    for (const entry of name === 'background' ? BACKGROUND_COLORS : COLORS) {
      options.append(options.querySelector(`[data-color="${entry.value}"]`));
    }
    colorMenu.querySelector('h2').textContent = name === 'color' ? 'foreground' : 'background';
    for (const option of colorMenu.querySelectorAll('.color-menu-option')) {
      option.setAttribute('aria-pressed', String(option.dataset.color === (name === 'background' ? history.document.background : color)));
    }
    colorMenu.showModal();
    colorMenu.querySelector('[aria-pressed="true"]')?.focus();
  };
}
function syncFocusTools() {
  $('#download').disabled = !ready;
  focusSelect('tool').value = tool;
  focusSelect('size').value = String(size);
  focusSelect('style').value = brushStyle;
  focusSelect('shape').value = brushShape;
  focusSelect('color').value = color;
  focusSelect('background').value = history.document.background;
  for (const name of ['color', 'background']) {
    const value = name === 'background' ? history.document.background : color;
    const label = colorEntry(value).name.toLowerCase();
    const button = sharedTools.querySelector(`[data-color-menu="${name}"]`);
    button.querySelector('.color-menu-swatch').style.backgroundColor = value;
    button.querySelector('.color-menu-value').textContent = label;
    button.setAttribute('aria-label', `${name === 'color' ? 'foreground' : 'background'}: ${label}`);
    button.title = `${name === 'color' ? 'foreground' : 'background'}: ${label}`;
    button.disabled = !ready;
  }
  for (const select of sharedTools.querySelectorAll('select')) select.disabled = !ready;
  focusSelect('style').disabled = !ready || tool === 'eraser';
  $('#brush-style').disabled = tool === 'eraser';
  const filling = tool === 'brush' && brushStyle === 'fill';
  focusSelect('size').disabled = focusSelect('shape').disabled = !ready || filling;
  $('#brush-shape').disabled = !ready || filling;
  const diameter = size / CANVAS_SIZE * canvas.getBoundingClientRect().width;
  for (const slider of document.querySelectorAll('[data-brush-size]')) {
    slider.disabled = !ready || filling;
    slider.value = String(size);
    slider.setAttribute('aria-valuetext', `${size} of ${BRUSH_SIZE_MAX}`);
    const control = slider.closest('.size-control');
    control.querySelector('.size-readout').textContent = `${size} px`;
    const preview = control.querySelector('.size-preview i');
    preview.style.width = preview.style.height = `${diameter}px`;
    preview.dataset.shape = brushShape;
    preview.dataset.tool = tool;
    preview.style.setProperty('--preview-ink',color);
    control.querySelector('.size-preview').title = `${tool === 'eraser' ? 'eraser footprint' : colorEntry(color).name.toLowerCase()}, ${size} image pixels`;
  }
}
focusSelect('tool').onchange = event => selectTool(event.target.value);
focusSelect('size').oninput = event => { selectSize(Number(event.target.value)); };
focusSelect('style').onchange = event => selectStyle(event.target.value);
focusSelect('shape').onchange = event => selectShape(event.target.value);
focusSelect('color').onchange = event => selectColor(event.target.value);
focusSelect('background').onchange = event => selectColor(event.target.value, true);
syncToolViews = () => {
  for (const id of ['brush', 'eraser']) {
    $('#' + id).classList.toggle('selected', id === tool);
    $('#' + id).setAttribute('aria-pressed', String(id === tool));
  }
  for (const button of document.querySelectorAll('[data-ink]')) {
    const selected = button.dataset.ink === color;
    button.classList.toggle('selected', selected); button.setAttribute('aria-pressed', String(selected));
  }
  $('#brush-shape').value = brushShape; $('#brush-style').value = brushStyle;
  $('#color-name').textContent = colorEntry(color).name;
  $('#color-hex').textContent = color;
  for (const update of paletteViews) update();
  syncFocusTools();
};
syncToolViews();
const canvasHome = document.createComment('canvas home');
const historyHome = document.createComment('history home');
const canvasFrame = drawingSurface, historyActions = $('.history-actions');
canvasFrame.before(canvasHome); historyActions.before(historyHome);
function arrangeNormalStudio() {
  if (focusView.open) return;
  if (stackedLayout.matches) {
    normalInfo.append(sharedInfo);
    normalActions.append(historyActions, focusButton);
    normalTools.append(sharedTools);
  } else {
    focusView.prepend(sharedInfo);
    focusView.append(sharedTools);
    historyHome.after(historyActions);
    launchHome.after(focusButton);
  }
  syncFocusInfo(); syncFocusTools();
}
stackedLayout.addEventListener('change', arrangeNormalStudio);
let focusScroll = 0;
function sizeFocusView() {
  if (!focusView.open) return;
  const viewport = window.visualViewport;
  focusView.style.width = `${Math.max(320, viewport?.width ?? window.innerWidth)}px`;
  focusView.style.height = `${viewport?.height ?? window.innerHeight}px`;
  focusView.style.left = `${viewport?.offsetLeft ?? 0}px`;
  focusView.style.top = `${viewport?.offsetTop ?? 0}px`;
  const area = focusView.querySelector('.focus-canvas');
  const layout = getComputedStyle(focusView);
  const sideTools = window.matchMedia('(orientation:landscape) and (max-height:600px)').matches;
  const sharedHeader = window.matchMedia('(min-width:700px) and (min-height:601px)').matches;
  const infoHeight = sharedInfo.offsetHeight;
  const actionsHeight = focusView.querySelector('.focus-actions').offsetHeight;
  const headerHeight = sharedHeader ? Math.max(infoHeight, actionsHeight) : infoHeight + actionsHeight;
  const availableHeight = sideTools ? area.clientHeight : focusView.clientHeight
    - parseFloat(layout.paddingTop) - parseFloat(layout.paddingBottom)
    - headerHeight
    - focusView.querySelector('.focus-tools').offsetHeight
    - parseFloat(layout.rowGap) * (sharedHeader ? 2 : 3);
  const edge = Math.max(0, Math.min(420, area.clientWidth - 2, availableHeight - 2));
  canvasFrame.style.width = `${edge}px`;
  canvasFrame.style.height = `${edge}px`;
}
new ResizeObserver(sizeFocusView).observe(focusView.querySelector('.focus-canvas'));
window.visualViewport?.addEventListener('resize', sizeFocusView);
window.visualViewport?.addEventListener('scroll', sizeFocusView);
window.addEventListener('resize', sizeFocusView);
focusButton.onclick = () => {
  if (unsupportedFocusLayout.matches) return;
  focusScroll = window.scrollY;
  for (const picker of document.querySelectorAll('.color-picker')) picker.open = false;
  focusView.prepend(sharedInfo);
  focusView.append(sharedTools);
  focusView.querySelector('.focus-canvas').append(canvasFrame);
  focusView.querySelector('.focus-history').append(historyActions);
  document.documentElement.classList.add('drawing-focused');
  document.body.style.top = `-${focusScroll}px`;
  syncFocusInfo(); focusView.showModal(); syncFocusTools(); sizeFocusView();
  focusView.querySelector('.focus-close').focus();
};
focusView.querySelector('.focus-close').onclick = () => focusView.close();
new MutationObserver(() => {
  if ($('.studio').hidden && focusView.open) focusView.close();
}).observe($('.studio'), { attributes: true, attributeFilter: ['hidden'] });
focusView.addEventListener('close', () => {
  if (active) finish({ pointerId });
  canvasHome.after(canvasFrame); historyHome.after(historyActions);
  canvasFrame.style.removeProperty('width'); canvasFrame.style.removeProperty('height');
  document.documentElement.classList.remove('drawing-focused');
  document.body.style.removeProperty('top');
  arrangeNormalStudio();
  showDraftStatus();
  window.scrollTo(0, focusScroll);
  (unsupportedFocusLayout.matches ? canvas : focusButton).focus({ preventScroll: true });
});
function syncFocusAvailability() {
  focusButton.hidden = unsupportedFocusLayout.matches;
  if (!unsupportedFocusLayout.matches) return;
  if (focusView.open) {
    if (colorMenu.open) colorMenu.close();
    focusView.close();
  } else if (document.activeElement === focusButton) {
    canvas.focus({ preventScroll: true });
  }
}
unsupportedFocusLayout.addEventListener('change', syncFocusAvailability);
syncFocusAvailability();
arrangeNormalStudio();

let fitCheckFrame = null;
function schedulePageFitCheck() {
  if (fitCheckFrame !== null) return;
  fitCheckFrame = requestAnimationFrame(() => {
    fitCheckFrame = null;
    // A fixed body inside the modal is not a measurement of the normal page.
    if (focusView.open) return;
    const root = document.documentElement;
    const scrollbarWidth = Math.max(0, window.innerWidth - root.clientWidth);
    const scrollbarSpace = `${scrollbarWidth}px`;
    if (root.style.getPropertyValue('--page-scrollbar-width') !== scrollbarSpace) {
      root.style.setProperty('--page-scrollbar-width', scrollbarSpace);
    }
    const viewport = window.visualViewport;
    const visibleWidth = Math.min(root.clientWidth, viewport?.width ?? root.clientWidth);
    const visibleHeight = Math.min(root.clientHeight, viewport?.height ?? root.clientHeight);
    const fits = window.matchMedia('(min-width:1101px)').matches
      && !stackedLayout.matches && !$('.studio').hidden
      && root.scrollWidth <= visibleWidth + 1
      && root.scrollHeight <= visibleHeight + 1;
    // Keep keyboard focus visible if a resize makes the focused button redundant.
    if (fits && document.activeElement === focusButton) canvas.focus({ preventScroll: true });
    focusButton.classList.toggle('page-fits', fits);
  });
}
new ResizeObserver(schedulePageFitCheck).observe(document.body);
window.addEventListener('resize', schedulePageFitCheck);
window.visualViewport?.addEventListener('resize', schedulePageFitCheck);
focusView.addEventListener('close', schedulePageFitCheck);
document.fonts.ready.then(schedulePageFitCheck);
schedulePageFitCheck();
