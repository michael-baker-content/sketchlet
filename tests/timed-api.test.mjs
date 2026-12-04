import test from 'node:test';
import assert from 'node:assert/strict';
import { handleTimed } from '../backend/timed-game.mjs';
import { createGalleryHandler } from '../backend/gallery-handler.mjs';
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

test('timed owner history scopes published entries to the resolved identity and paginates without exposing storage',async()=>{
  const f=fixture(null),rows=Array.from({length:6},(_,index)=>({
    id:`11111111-1111-4111-8111-${String(index+1).padStart(12,'0')}`,
    day:'2026-11-01',owner_hash:'verified-owner',published_at:'2026-11-01',
    prompts:['a cat','a cat dancing','a cat dancing in the rain'],object_keys:['private-one','two','three'],
    ...(index===0?{hidden_reason:'removed as spam.'}:{})
  }));
  f.deps.owner='verified-owner';
  f.deps.sql=async(strings,...values)=>{
    const text=strings.join('?');
    assert.match(text,/WHERE e.owner_hash=\? AND e.published_at IS NOT NULL/);
    assert.match(text,/LEFT JOIN sketchlet_timed_moderation/);
    assert.match(text,/ORDER BY e.prompt_day DESC,e.id DESC/);
    assert.deepEqual(values,['verified-owner',null,null,null,6]);
    return rows;
  };
  await handleTimed({url:'/api/timed/mine?owner=someone-else',method:'GET'},{},'/api/timed/mine',f.deps);
  const {body}=f.result();
  assert.equal(body.entries.length,5);
  assert.equal(body.next,`${rows[4].day}|${rows[4].id}`);
  assert.equal(body.entries[0].removed,true);
  assert.deepEqual(body.entries[0].images,[]);
  assert.equal(body.entries[1].images.length,3);
  assert.ok(body.entries.every(entry=>entry.mine && !('object_keys' in entry) && !('owner_hash' in entry)));
  assert.equal(f.storage.length,0);
});

test('timed owner cursor retains date and UUID, and invalid cursors never query SQL',async()=>{
  const f=fixture(null);
  for(const cursor of ['bad',`2026-02-30|${id}`,`2026-11-01|${'-'.repeat(36)}`]) {
    await assert.rejects(handleTimed({url:'/api/timed/mine?before='+encodeURIComponent(cursor),method:'GET'},{},'/api/timed/mine',f.deps),error=>error.status===400);
  }
  assert.equal(f.writes.length,0);
  f.deps.sql=async(strings,...values)=>{
    assert.deepEqual(values,['owner','2026-11-01','2026-11-01',id,6]);
    return [];
  };
  await handleTimed({url:'/api/timed/mine?before='+encodeURIComponent(`2026-11-01|${id}`),method:'GET'},{},'/api/timed/mine',f.deps);
  assert.deepEqual(f.result().body,{entries:[],next:null});
});

test('timed history passes the shared resolved identity and remains private and uncached',async()=>{
  for(const owner of ['verified-account','active-guest']) {
    const result={headers:{}};
    const handler=createGalleryHandler({origins:new Set(['http://sketchlet.test']),
      resolveOwner:async()=>owner,
      sql:async(strings,...values)=>{assert.equal(values[0],owner);return [];},
      storage:{send:async()=>assert.fail('history must not read storage')}
    });
    await handler({method:'GET',url:'/api/timed/mine?owner=forged',headers:{}},{
      setHeader:(key,value)=>{result.headers[key]=value;},
      writeHead:(status,headers)=>{result.status=status;Object.assign(result.headers,headers);},
      end:body=>{result.body=JSON.parse(body);}
    },'/api/timed/mine');
    assert.equal(result.status,200);
    assert.equal(result.headers['Cache-Control'],'private, no-store');
    assert.deepEqual(result.body,{entries:[],next:null});
  }
});
