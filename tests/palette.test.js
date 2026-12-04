import test from 'node:test';
import assert from 'node:assert/strict';
import { COLORS, BACKGROUND_COLORS, DEFAULT_INK_COLOR, colorEntry, validDocument } from '../src/model.js';

test('background ordering contains every selectable color exactly once', () => {
  assert.equal(COLORS.length,24);
  assert.equal(new Set(BACKGROUND_COLORS.map(entry => entry.value)).size,COLORS.length);
  assert.deepEqual(BACKGROUND_COLORS.map(entry=>entry.value).sort(),COLORS.map(entry=>entry.value).sort());
});

test('ink and background palettes share neutral, earth, then rainbow ordering', () => {
  assert.deepEqual(COLORS.map(entry=>entry.name),[
    'Paper','Cream','Light gray','Midnight','Black',
    'Peach','Brown',
    'Rose','Red','Orange','Yellow','Mint','Green','Forest',
    'Pale blue','Cyan','Sky','Blue','Teal','Navy','Lilac','Magenta','Purple','Plum',
  ]);
  assert.deepEqual(BACKGROUND_COLORS,COLORS);
  assert.equal(DEFAULT_INK_COLOR,'#343044');
  assert.equal(colorEntry(DEFAULT_INK_COLOR).name,'Midnight');
  const luminance = value => {
    const channels=value.slice(1).match(/../g).map(channel=>parseInt(channel,16)/255)
      .map(channel=>channel<=0.04045?channel/12.92:((channel+0.055)/1.055)**2.4);
    return channels[0]*0.2126+channels[1]*0.7152+channels[2]*0.0722;
  };
  for(const family of [
    ['Paper','Cream','Light gray'],['Midnight','Black'],['Peach','Brown'],
    ['Rose','Red'],['Mint','Green','Forest'],
    ['Pale blue','Cyan','Sky','Blue','Teal'],['Lilac','Magenta','Purple','Plum'],
  ]) {
    const values=family.map(name=>luminance(COLORS.find(entry=>entry.name===name).value));
    for(let index=1;index<values.length;index++)assert.ok(values[index-1]>=values[index],family.join(', '));
  }
  // Reordering must not change which colors existing drawings can restore.
  for(const {value} of COLORS)assert.equal(validDocument({background:value,strokes:[]}),true);
});
test('retired palette colors still restore in backgrounds, strokes, and fills', () => {
  for (const color of ['#F3D77F','#4B4854','#792D43','#738244','#DC853C','#B69435','#B5B0BC']) {
    assert.ok(colorEntry(color));
    assert.equal(COLORS.some(entry=>entry.value===color),false);
    assert.equal(validDocument({background:color,strokes:[
      {tool:'brush',style:'brush',shape:'circle',size:14,color,points:[[10,10]]},
      {tool:'fill',color,runs:[0,0,1]},
    ]}),true);
  }
});
