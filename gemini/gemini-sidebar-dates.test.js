// Run: node gemini/gemini-sidebar-dates.test.js
const fs = require('fs');
const assert = require('assert');
const src = fs.readFileSync(__dirname + '/gemini-sidebar-dates.user.js', 'utf8');
const code = src.split('// <parser>')[1].split('// </parser>')[0];
const parseChats = new Function(`${code}; return parseChats;`)();

const sample = `)]}'

683
[["wrb.fr","MaZiqc","[null,\\"TOKEN==\\",[[\\"c_aaaaaaaa11111111\\",\\"Lorem ipsum dolor\\",true,null,null,[1700000000,123000000],null,null,null,2,null,null,null,null,null,null,null,null,null,null,null,\\"rc_dddddddd44444444\\",null,null,1],[\\"c_bbbbbbbb22222222\\",\\"Lorem \\\\\\"ipsum\\\\\\" sit amet\\",null,null,null,[1700100000,456000000],null,null,null,2,null,null,null,null,null,null,null,null,null,null,null,\\"rc_eeeeeeee55555555\\",null,null,1],[\\"c_cccccccc33333333\\",\\"Consectetur adipiscing elit\\",null,null,null,[1700200000,789000000],null,null,null,2,null,null,null,null,null,null,null,null,null,null,null,\\"rc_ffffffff66666666\\",null,null,1]]]",null,null,null,"generic"]]
57
[["di",517],["af.httprm",516,"1234567890123456789",17]]
27
[["e",4,null,null,10477]]
`;

const r = parseChats(sample);
assert.strictEqual(r.size, 3);
assert.deepStrictEqual(r.get('aaaaaaaa11111111'), { title: 'Lorem ipsum dolor', ts: 1700000000 });
assert.deepStrictEqual(r.get('bbbbbbbb22222222'), { title: 'Lorem "ipsum" sit amet', ts: 1700100000 });
assert.deepStrictEqual(r.get('cccccccc33333333'), { title: 'Consectetur adipiscing elit', ts: 1700200000 });
assert.ok(![...r.keys()].some((k) => k.startsWith('rc_')));

// Odd input must not throw
const inner = (x) => JSON.stringify([['wrb.fr', 'X', JSON.stringify(x)]]);
for (const bad of ['', null, undefined, ')]}\'\n\n5\n[["di",1]]', '[not json', '[["wrb.fr","X","{bad"]]',
  '[1,null,"x"]', inner([['c_abc', 't', null, null, null, null]]), inner([['c_abc', 't', null, null, null, ['x', 1]]])]) {
  assert.strictEqual(parseChats(bad).size, 0);
}
console.log('ok');
