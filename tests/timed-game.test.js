import test from 'node:test';
import assert from 'node:assert/strict';
import { timedPrompts, TIMED_PROMPTS, remainingTime, clockLabel, ROUND_MS } from '../src/timed-game.js';
import { draftKey } from '../src/model.js';

test('daily prompt expansions are deterministic, cumulative and independently returned',()=>{
  for(const stages of TIMED_PROMPTS) {
    assert.equal(stages.length,3);
    assert.ok(stages[1].length>stages[0].length);
    assert.ok(stages[2].length>stages[1].length);
  }
  const prompts=timedPrompts('2026-11-01');
  assert.deepEqual(prompts,timedPrompts('2026-11-01'));
  prompts[0]='changed';assert.notEqual(timedPrompts('2026-11-01')[0],'changed');
  for(const day of ['2026-02-30','2026-13-01','yesterday','2026-1-1'])assert.throws(()=>timedPrompts(day));
});
test('countdown derives elapsed time rather than counting callbacks and clamps at zero',()=>{
  assert.equal(ROUND_MS,300000);
  assert.equal(remainingTime(ROUND_MS,1000,31000),270000);
  assert.equal(remainingTime(500,1000,100000),0);
  assert.equal(remainingTime(500,1000,900),500);
  assert.equal(clockLabel(ROUND_MS),'5:00');assert.equal(clockLabel(1),'0:01');assert.equal(clockLabel(0),'0:00');
  // Pausing records the remaining time; a new monotonic start excludes the break.
  const paused=remainingTime(ROUND_MS,1000,31000);
  assert.equal(remainingTime(paused,900000,910000),260000);
});
test('timed drafts cannot collide with daily or practice drafts',()=>{
  assert.equal(new Set([draftKey('2026-11-01'),draftKey('free-draw'),draftKey('timed:2026-11-01')]).size,3);
  assert.throws(()=>draftKey('timed:other'));
});
