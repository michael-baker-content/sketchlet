import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { readFile } from 'node:fs/promises';
import { readJson, allowedOrigins } from '../backend/http.mjs';
import { PUBLIC_FILES, publicFile, publicPageFile } from '../backend/public-files.mjs';
import { PAGE_FILES, renderPageShell } from '../backend/page-shell.mjs';
import { MAX_REQUEST_BYTES, submissionFits } from '../src/upload-limits.js';

test('mode chooser and untimed routes resolve to independent public shells',()=>{
  assert.equal(publicFile('/draw'),'draw.html');
  assert.equal(publicFile('/untimed'),'untimed.html');
  assert.equal(publicFile('/untimed-gallery'),'untimed-gallery.html');
  assert.equal(publicPageFile(new URL('https://sketchlet.test/gallery?date=2026-11-01')),'untimed-gallery.html');
  assert.equal(publicPageFile(new URL('https://sketchlet.test/gallery?view=mine')),'untimed-gallery.html');
  assert.equal(publicPageFile(new URL('https://sketchlet.test/gallery')),'gallery.html');
  const home=renderPageShell('index.html'),draw=renderPageShell('draw.html');
  assert.match(home,/today’s featured game · timed/);assert.match(home,/href="\/timed">play today/);
  assert.match(home,/id="open-draw" href="\/draw"/);
  for(const route of ['timed','untimed','free-draw'])assert.ok(draw.includes(`href="/${route}"`));
  assert.doesNotMatch(draw,/src\/studio.js|src\/untimed-page.js|src\/timed-page.js/);
});

test('local streams and Vercel parsed bodies accept the same JSON', async () => {
  const payload={date:'2026-10-03',image:'data:image/png;base64,test'};
  const req=Readable.from([JSON.stringify(payload)]);req.headers={'content-type':'application/json'};
  assert.deepEqual(await readJson(req),payload);
  for(const body of [payload,JSON.stringify(payload),Buffer.from(JSON.stringify(payload))]){
    assert.deepEqual(await readJson({headers:{'content-type':'application/json'},body}),payload);
  }
});
test('request validation rejects oversized, malformed, or non-object bodies',async()=>{
  const request=body=>({headers:{'content-type':'application/json'},body});
  await assert.rejects(readJson(request({image:'x'.repeat(MAX_REQUEST_BYTES)})),error=>error.status===413);
  const stream=Readable.from(['x'.repeat(MAX_REQUEST_BYTES+1)]);stream.headers={'content-type':'application/json'};
  await assert.rejects(readJson(stream),error=>error.status===413);
  for(const body of ['{','null','[]','true'])await assert.rejects(readJson(request(body)),error=>error.status===400);
  await assert.rejects(readJson({headers:{'content-type':'text/plain'},body:'{}'}),error=>error.status===415);
  assert.equal(submissionFits({image:'x'.repeat(MAX_REQUEST_BYTES)}),false);
  assert.equal(submissionFits({date:'2026-10-03',image:'small'}),true);
});
test('origins permit exact deployment URLs without allowing arbitrary Vercel sites',()=>{
  assert.deepEqual([...allowedOrigins({})],['http://localhost:5173']);
  const origins=allowedOrigins({VERCEL:'1',VERCEL_ENV:'preview',VERCEL_URL:'sketchlet-123.vercel.app',VERCEL_BRANCH_URL:'sketchlet-git-test.vercel.app',VERCEL_PROJECT_PRODUCTION_URL:'sketchlet.vercel.app'});
  assert.equal(origins.has('https://sketchlet-123.vercel.app'),true);
  assert.equal(origins.has('https://attacker.vercel.app'),false);
  assert.equal(origins.has('https://sketchlet.vercel.app'),false);
  assert.equal(origins.has('http://localhost:5173'),false);
  assert.equal(allowedOrigins({VERCEL:'1',APP_ORIGIN:'https://draw.example.com/'}).has('https://draw.example.com'),true);
});
test('published assets exist and their relative imports remain public',async()=>{
  for(const file of PUBLIC_FILES){
    const source=renderPageShell(file) ?? await readFile(new URL(`../${file}`,import.meta.url),'utf8');
    assert.equal(publicFile('/'+file),file);
    if(file.endsWith('.js'))for(const match of source.matchAll(/from\s+['"](\.[^'"]+)['"]/g)){
      const path=new URL(match[1],`https://sketchlet.test/${file}`).pathname;
      assert.ok(publicFile(path),`${file} imports unpublished ${path}`);
    }
  }
  for(const file of PAGE_FILES) {
    const html=renderPageShell(file);
    for(const match of html.matchAll(/<(?:link|script)\b[^>]*\b(?:href|src)=["'](\/[^"']+)["']/g)) {
      assert.ok(publicFile(match[1]),`${file} references unpublished ${match[1]}`);
    }
  }
  for(const file of ['.env.local','.neon','backend/server.mjs','backend/api.mjs','docs/DESIGN.md','docs/DEPLOYMENT.md','scripts/correct-singing-kite.mjs','package-lock.json'])assert.equal(PUBLIC_FILES.includes(file),false);
  assert.equal(PUBLIC_FILES.includes('backend/social.mjs'),false);
  assert.equal(publicFile('/backend/page-shell.mjs'),null);
  for (const file of ['admin.mjs','admin-auth.mjs','admin-store.mjs','gallery-handler.mjs','moderation.mjs','storage.mjs']) assert.equal(publicFile('/backend/' + file),null);
});
test('deployment publishes only dist and routes drawing URLs to the app',async()=>{
  const config=JSON.parse(await readFile(new URL('../vercel.json',import.meta.url),'utf8'));
  assert.equal(config.outputDirectory,'dist');
  assert.ok(config.rewrites.some(rule=>rule.source==='/d/:id' && rule.destination==='/api/pages?__page=/d/:id'));
  assert.ok(config.rewrites.some(rule=>rule.source==='/gallery' && rule.destination==='/api/pages?__page=/gallery'));
  for(const route of ['draw','untimed','untimed-gallery'])assert.ok(config.rewrites.some(rule=>rule.source===`/${route}` && rule.destination===`/api/pages?__page=/${route}`));
  assert.ok(config.rewrites.some(rule=>rule.source==='/' && rule.destination==='/api/pages?__page=/'));
  assert.equal(config.functions['api/pages.js'].includeFiles,'src/assets/**');
  assert.equal(publicFile('/gallery'),'gallery.html');
  assert.equal(publicFile('/gallery/'),'gallery.html');
  assert.equal(publicFile('/admin'),'admin.html');
  assert.equal(publicFile('/profile'),'profile.html');
  assert.ok(config.rewrites.some(rule=>rule.source==='/profile' && rule.destination==='/api/pages?__page=/profile'));
  assert.equal(publicFile('/backend/account.mjs'),null);
  assert.equal(publicFile('/backend/account-auth.mjs'),null);
  assert.ok(config.rewrites.some(rule=>rule.source==='/admin' && rule.destination==='/api/pages?__page=/admin'));
  assert.ok(config.redirects.some(rule=>rule.source==='/admin.html' && rule.destination==='/admin'));
  assert.equal(publicFile('/gallery/private'),null);
  assert.ok(config.rewrites.some(rule=>rule.source==='/api/:path*' && rule.destination.startsWith('/api/index?')));
});
