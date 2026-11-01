import { openDraftDatabase } from './draft-storage.js';
import { validDocument } from './model.js';
import { ROUND_MS } from './timed-game.js';
let queue = Promise.resolve();
const key = id => `timed-session-v1:${id}`;
const savedImages = new Map();
export async function checkTimedStorage() {
  const db=await openDraftDatabase(),probe=`timed-storage-probe:${crypto.randomUUID()}`;
  await new Promise((resolve,reject)=>{
    const tx=db.transaction('drafts','readwrite'),store=tx.objectStore('drafts');
    store.put(true,probe);store.delete(probe);
    tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error || new Error('draft storage is unavailable'));
  });
}
export async function loadTimedSession(id) {
  const db = await openDraftDatabase();
  const record = await new Promise((resolve,reject) => {
    const tx = db.transaction('drafts'), store=tx.objectStore('drafts');
    const request = store.get(key(id));let record;
    request.onsuccess = () => {
      record=request.result;
      if(!record?.imageKeys)return;
      if(!Array.isArray(record.imageKeys) || record.imageKeys.length>3) { tx.abort();return; }
      record.images=[];
      for(const [index,imageKey] of record.imageKeys.entries()) {
        const image=store.get(imageKey);image.onsuccess=()=>{record.images[index]=image.result;};
      }
    };
    tx.oncomplete=()=>resolve(record);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error || new Error('could not read this saved timed game'));
  });
  if (!record) return null;
  if (record.id !== id || !['between','paused','running','complete'].includes(record.phase) ||
      !Number.isInteger(record.round) || record.round < 0 || record.round > 2 ||
      !Number.isFinite(record.remaining) || record.remaining < 0 || record.remaining > ROUND_MS ||
      !validDocument(record.document) || !Array.isArray(record.images) || record.images.length > 3 ||
      record.images.length !== (record.phase==='complete' ? 3 : record.round) ||
      record.images.some(image => typeof image !== 'string' || !image.startsWith('data:image/png;base64,'))) {
    throw new Error('this saved timed game could not be restored. Your other drawings are unchanged.');
  }
  // Older two-minute drafts keep their elapsed time when the round limit grows.
  const previousRoundMs=record.roundMs ?? 120000;
  if(record.phase!=='complete')record.remaining=Math.min(ROUND_MS,record.remaining+Math.max(0,ROUND_MS-previousRoundMs));
  record.roundMs=ROUND_MS;
  savedImages.set(id,[...record.images]);
  return record;
}
export function saveTimedSession(record) {
  const snapshot = structuredClone(record);
  queue = queue.catch(() => {}).then(async () => {
    const db = await openDraftDatabase();
    await new Promise((resolve,reject) => {
      const tx = db.transaction('drafts','readwrite');
      const store=tx.objectStore('drafts'), previous=savedImages.get(snapshot.id) || [];
      const imageKeys=snapshot.images.map((image,index)=>{
        const imageKey=`${key(snapshot.id)}:round:${index}`;
        if(previous[index]!==image)store.put(image,imageKey);
        return imageKey;
      });
      const {images,...state}=snapshot;
      store.put({...state,imageKeys},key(snapshot.id));
      tx.oncomplete = () => {savedImages.set(snapshot.id,images);resolve();};
      tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error || new Error('could not save this timed game'));
    });
  });
  return queue;
}
