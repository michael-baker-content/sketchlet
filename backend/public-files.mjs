import { drawingIdFromPath, trioIdFromPath } from '../src/drawing-links.js';
import { PAGE_FILES } from './page-shell.mjs';
import { informationPages } from './information-pages.mjs';
export const PUBLIC_FILES = [...PAGE_FILES, 'src/editor.html', 'src/home-page.js', 'src/gallery-page.js', 'src/page-startup.js', 'src/api-client.js', 'src/submission.js', 'src/styles/base.css', 'src/styles/playful.css', 'src/styles/retro.css', 'src/styles/flow.css', 'src/studio.js', 'src/model.js', 'src/brushes.js', 'src/fill.js', 'src/canvas-cache.js', 'src/pointer-input.js', 'src/gallery.js', 'src/rating-session.js', 'src/prompts.js', 'src/drawing-links.js', 'src/share-card.js', 'src/close-button.js', 'src/upload-limits.js'];
PUBLIC_FILES.push('src/loading.js', 'src/styles/loading.css', 'src/draft-storage.js', 'src/assets/favicon.svg', 'src/text-format.js');
PUBLIC_FILES.push('src/admin-page.js');
PUBLIC_FILES.push('src/styles/content.css');
PUBLIC_FILES.push('src/home-highlights.js');
PUBLIC_FILES.push('src/admin-announcements.js','src/announcement-format.js');
PUBLIC_FILES.push('src/page-background.js');
PUBLIC_FILES.push('src/site-header.js');
PUBLIC_FILES.push('src/profile-groups.js');
PUBLIC_FILES.push('src/profile-timed.js');
PUBLIC_FILES.push('src/free-draw-page.js', 'src/editor-loader.js');
PUBLIC_FILES.push('src/untimed-page.js','src/gallery-hub.js');
PUBLIC_FILES.push('src/timed-gallery-view.js');
PUBLIC_FILES.push('src/timed-page.js','src/timed-gallery-page.js','src/timed-game.js','src/timed-storage.js','src/timed-card.js','src/timed-view.js');
PUBLIC_FILES.push('src/assets/diamond-pattern.svg');
PUBLIC_FILES.push('src/contact.js');
PUBLIC_FILES.push('src/profile-page.js', 'src/account-client.js', 'src/profile-details.js', 'src/guest-transfer.js', 'src/merge-review.js');
PUBLIC_FILES.push('src/prompt-calendar.js');
PUBLIC_FILES.push('src/moderation-options.js', 'src/report-dialog.js', 'src/admin-moderation.js');
const files = new Set(PUBLIC_FILES);
export function publicFile(pathname) {
  if (/^\/draw\/?$/.test(pathname)) return 'draw.html';
  if (/^\/untimed\/?$/.test(pathname)) return 'untimed.html';
  if (/^\/untimed-gallery\/?$/.test(pathname)) return 'untimed-gallery.html';
  if (trioIdFromPath(pathname)) return 'timed-gallery.html';
  if (/^\/timed\/?$/.test(pathname)) return 'timed.html';
  if (/^\/timed-gallery\/?$/.test(pathname)) return 'timed-gallery.html';
  const slug = pathname.replace(/^\//, '').replace(/\/$/, '');
  if (informationPages.has(slug)) return `${slug}.html`;
  if (pathname === '/') return 'index.html';
  if (pathname === '/free-draw' || pathname === '/free-draw/') return 'free-draw.html';
  if (pathname === '/profile' || pathname === '/profile/') return 'profile.html';
  if (pathname === '/admin' || pathname === '/admin/') return 'admin.html';
  if (drawingIdFromPath(pathname)) return 'untimed-gallery.html';
  if (pathname === '/gallery' || pathname === '/gallery/') return 'gallery.html';
  const candidate = pathname.slice(1);
  return files.has(candidate) ? candidate : null;
}
export function publicPageFile(url) {
  if(/^\/gallery\/?$/.test(url.pathname) && ['date','view'].some(key=>url.searchParams.has(key)))return 'untimed-gallery.html';
  return publicFile(url.pathname);
}
