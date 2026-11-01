// Home is a server-rendered timed-game introduction. Preserve old gallery links.
const params=new URLSearchParams(location.search);
if(['gallery','rate','mine'].includes(params.get('view')))location.replace('/gallery'+location.search);
else import('./gallery-hub.js').then(({mountGalleryHub})=>mountGalleryHub()).catch(()=>{
  document.querySelectorAll('.home-galleries [role="status"]').forEach(status=>{status.textContent='Previews are unavailable. You can still open this gallery.';});
});
