const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawnSync} = require('node:child_process');

test('generator validates input and preserves output on empty results; accepts local and dispatch lists', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'topalbums-test-'));
  try {
    fs.copyFileSync('fetch-covers.js', path.join(dir, 'fetch-covers.js'));
    fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
    for (const [name, source] of Object.entries({
      dotenv: 'export default {config(){}};',
      'node-fetch': `export default async function(url) { if (url.includes('accounts.spotify')) return {ok:true,json:async()=>({access_token:'mock'})}; return {ok:true,json:async()=>({albums:{items:process.env.NO_RESULTS ? [] : [{name:'Mock',artists:[{name:'Artist'}],images:[],external_urls:{spotify:'https://example.test'},album_type:'album'}]}})}; }`
    })) {
      const folder = path.join(dir, 'node_modules', name); fs.mkdirSync(folder, {recursive:true});
      fs.writeFileSync(path.join(folder, 'package.json'), '{"type":"module","main":"index.js"}'); fs.writeFileSync(path.join(folder, 'index.js'), source);
    }
    fs.mkdirSync(path.join(dir, 'docs', 'json'), {recursive:true});
    const output = path.join(dir, 'docs', 'json', '2024.json'); fs.writeFileSync(output, 'old');
    const run = (data, args = [], extra = {}) => spawnSync(process.execPath, ['fetch-covers.js', ...args], {cwd:dir, encoding:'utf8', env:{...process.env, SPOTIFY_CLIENT_ID:'mock', SPOTIFY_CLIENT_SECRET:'mock', ALBUM_DATA:data, ...extra}});
    for (const bad of ['{}', '{"../x":["test"]}', '{"2024":[]}', '{"2024":[" "]}', '{"2024":[1]}', 'bad']) {
      assert.notEqual(run(bad).status, 0); assert.equal(fs.readFileSync(output, 'utf8'), 'old');
    }
    assert.notEqual(run('{"2024":["x"]}', [], {NO_RESULTS:'1'}).status, 0); assert.equal(fs.readFileSync(output, 'utf8'), 'old');
    assert.equal(run('{"2024":["x"]}').status, 0); assert.equal(JSON.parse(fs.readFileSync(output)).length, 1);
    fs.mkdirSync(path.join(dir, 'albums')); fs.writeFileSync(path.join(dir, 'albums', '2025.txt'), 'Artist - Album\n');
    assert.equal(run('', ['2025']).status, 0); assert.equal(JSON.parse(fs.readFileSync(path.join(dir,'docs/json/2025.json'))).length, 1);
    assert.notEqual(run('', ['../../bad']).status, 0);
  } finally { fs.rmSync(dir, {recursive:true, force:true}); }
});
