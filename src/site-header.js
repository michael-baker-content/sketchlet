// Shared by every page, including server-rendered information pages.
import { mountProfilePhoto } from './profile-details.js';
mountProfilePhoto();

// All pages account for a conventional scrollbar at the 320px minimum width,
// including pages that never load the editor's fit observer.
function syncScrollbarSpace() {
  const root=document.documentElement;
  const value=`${Math.max(0,window.innerWidth-root.clientWidth)}px`;
  if(root.style.getPropertyValue('--page-scrollbar-width')!==value)root.style.setProperty('--page-scrollbar-width',value);
}
syncScrollbarSpace();
new ResizeObserver(syncScrollbarSpace).observe(document.documentElement);
window.addEventListener('resize',syncScrollbarSpace);
