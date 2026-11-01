import test from 'node:test';
import assert from 'node:assert/strict';
import { handleTimed } from '../backend/timed-game.mjs';
const id='11111111-1111-4111-8111-111111111111';
function fixture(row) {
  const writes=[],storage=[];let response;
  const deps={owner:'owner',bucket:'bucket',
    sql:async(strings,...values)=>{const text=strings.join('?');writes.push({text,values});return text.includes('SELECT e.*')?[row]:[];},
    storage:{send:async command=>storage.push(command)},
    json:(res,status,body)=>{response={status,body};},fail:(status,message)=>{throw Object.assign(new Error(message),{status});},
    body:async()=>({image:'png'}),imageBytes:async()=>Buffer.from('validated'),sendImage:async()=>{response={image:true};}};
  const request=(path,method='GET')=>handleTimed({url:path,method}, {},path,deps);
  return {deps,request,writes,storage,result:()=>response};
}
test('unpublished trios and image bytes are private, including from another identity',async()=>{
  const f=fixture({id,owner_hash:'someone-else',published_at:null});
  await assert.rejects(f.request(`/api/timed/entries/${id}`),error=>error.status===404);
  await assert.rejects(f.request(`/api/timed/entries/${id}/image/0`),error=>error.status===404);
  assert.equal(f.storage.length,0);
});
test('incomplete trios cannot publish and public trios cannot be edited',async()=>{
  const f=fixture({id,owner_hash:'owner',published_at:null,object_keys:['one',null,'three']});
  await assert.rejects(f.request(`/api/timed/entries/${id}/publish`,'POST'),error=>error.status===409);
  const published=fixture({id,owner_hash:'owner',published_at:'2026-11-01',object_keys:['one','two','three']});
  await assert.rejects(published.request(`/api/timed/entries/${id}/round/0`,'POST'),error=>error.status===409);
  assert.equal(published.storage.length,0);
});
test('old registered sessions may upload and round retries preserve the first image',async()=>{
  const f=fixture({id,day:'2026-01-01',owner_hash:'owner',published_at:null,object_keys:['one',null,null]});
  await f.request(`/api/timed/entries/${id}/round/0`,'POST');
  assert.deepEqual(f.result(),{status:200,body:{saved:true}});assert.equal(f.storage.length,0);
  await f.request(`/api/timed/entries/${id}/round/1`,'POST');
  assert.equal(f.storage.length,2); // unsuccessful conditional update cleans up its own upload
  assert.ok(f.writes.some(call=>call.text.includes('published_at IS NULL')));
});
test('published trios serve their own round images and reject writes from other owners',async()=>{
  const f=fixture({id,owner_hash:'someone-else',published_at:'2026-11-01',object_keys:['one','two','three']});
  await f.request(`/api/timed/entries/${id}/image/2`);assert.deepEqual(f.result(),{image:true});
  await assert.rejects(f.request(`/api/timed/entries/${id}/publish`,'POST'),error=>error.status===403);
});
test('starting uses the shared persisted expansions even if the code calendar changed',async()=>{
  const f=fixture(null), canonical=['a cat','a cat dancing','a cat dancing in the rain'];
  f.deps.sql=async(strings,...values)=>{
    const text=strings.join('?');
    if(text.includes('INSERT INTO sketchlet_timed_prompts'))return [{prompts:canonical}];
    assert.ok(text.includes('INSERT INTO sketchlet_timed_entries'));
    assert.deepEqual(JSON.parse(values[3]),canonical);
    return [{id:values[0],owner_hash:'owner',day:values[2],prompts:canonical,published_at:null}];
  };
  await f.request('/api/timed/start','POST');
  assert.equal(f.result().body.created,true);assert.deepEqual(f.result().body.prompts,canonical);
});
test('malformed IDs and cursor dates fail before reaching SQL',async()=>{
  const f=fixture(null);
  await assert.rejects(f.request('/api/timed/entries/------------------------------------'),error=>error.status===404);
  await assert.rejects(handleTimed({url:'/api/timed/gallery?before=2026-02-30%7C'+id,method:'GET'},{},'/api/timed/gallery',f.deps),error=>error.status===400);
  assert.equal(f.writes.length,0);
});
