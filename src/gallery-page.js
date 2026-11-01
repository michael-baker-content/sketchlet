import { startupError, revealPage } from './page-startup.js';
const params=new URLSearchParams(location.search);
const hub=/^\/gallery\/?$/.test(location.pathname) && !['date','view'].some(key=>params.has(key));
if(hub) {
  import('./gallery-hub.js').then(({mountGalleryHub})=>mountGalleryHub()).catch(startupError);
} else {
  import('./gallery.js').then(({startPage})=>startPage({page:'gallery'})).then(revealPage).catch(startupError);
}
