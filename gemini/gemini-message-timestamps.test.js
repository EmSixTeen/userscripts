// Run: node gemini/gemini-message-timestamps.test.js
const fs = require('fs');
const assert = require('assert');
const src = fs.readFileSync(__dirname + '/gemini-message-timestamps.user.js', 'utf8');
const code = src.split('// <parser>')[1].split('// </parser>')[0];
const parseTurns = new Function(`${code}; return parseTurns;`)();

const wrap = (data) => ')]}\'\n\n9\n' + JSON.stringify([['wrb.fr', 'hNvQHb', JSON.stringify(data)]]) + '\n';
const turn = (c, r, ts) => [[c, r], null, [['Lorem ipsum', null, null]], [[['rc_ffffffff66666666', ['Dolor']]]], [ts, 123000000], null];

const r = parseTurns(wrap([[turn('c_aaaaaaaa11111111', 'r_bbbbbbbb22222222', 1700000000),
                            turn('c_aaaaaaaa11111111', 'r_cccccccc33333333', 1700000500)]]));
assert.strictEqual(r.size, 2);
assert.strictEqual(r.get('bbbbbbbb22222222'), 1700000000);
assert.strictEqual(r.get('cccccccc33333333'), 1700000500);

// Odd input must not throw and must find nothing
for (const bad of ['', null, undefined, '[not json', '[["wrb.fr","X","{bad"]]', '[1,null]',
  wrap([[[['c_a', 'r_b'], null, null, null, null]]]),                 // no timestamp
  wrap([[[['c_a', 'x_b'], null, null, null, [1700000000, 1]]]]),      // not an r_ id
  wrap([[[['c_a'], null, null, null, [1700000000, 1]]]])]) {          // too few ids
  assert.strictEqual(parseTurns(bad).size, 0);
}
console.log('ok');
