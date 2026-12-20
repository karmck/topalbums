const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

function setup() {
  const values = { GITHUB_TOKEN: 'test-token', lastGitHubTriggered: '2025-01-01T00:00:00.000Z' };
  const props = { getProperty: k => values[k] || null, setProperty: (k,v) => { values[k] = v; }, getProperties: () => ({...values}) };
  const tabs = { '2024': [['A', '', ' B '], ['C', 'D', '  ']], '2025': [['X']] };
  let calls = [], alerts = [], status = 204, active = '2024', duringFetch = () => {};
  const sheet = name => ({ getName: () => name, getDataRange: () => ({getDisplayValues: () => tabs[name]}) });
  const book = {getSheetByName: name => tabs[name] ? sheet(name) : null, getSheets: () => Object.keys(tabs).map(sheet), getActiveSheet: () => sheet(active)};
  const ui = {alert: x => alerts.push(x), createMenu: () => ({ addItem() { return this; }, addToUi() {} })};
  const ctx = {Date, JSON, Object, console, SpreadsheetApp: {getActiveSpreadsheet: () => book, getUi: () => ui}, PropertiesService: {getScriptProperties: () => props}, LockService: {getScriptLock: () => ({waitLock() {}, releaseLock() {}})}, Utilities: {newBlob: s => ({getBytes: () => Buffer.from(s)})}, UrlFetchApp: {fetch: (url, options) => {calls.push({url, options}); duringFetch(); return {getResponseCode: () => status};}}};
  vm.createContext(ctx);
  for (const file of ['EditTrigger.gs', 'Code.gs']) vm.runInContext(fs.readFileSync(file, 'utf8'), ctx);
  return {ctx, values, tabs, calls, alerts, setStatus: n => status = n, setActive: n => active = n, onFetch: f => duringFetch = f};
}

test('batches row-major displayed nonblank cells and acknowledges per year', () => {
  const x = setup(); x.values['edited-2024'] = '2026-01-01T00:00:00.000Z'; x.values['edited-2025'] = '2026-01-02T00:00:00.000Z';
  x.ctx.checkAndTrigger();
  const body = JSON.parse(x.calls[0].options.payload);
  assert.equal(body.ref, 'master'); assert.deepEqual(JSON.parse(body.inputs.album_data), {'2024':['A',' B ','C','D'],'2025':['X']});
  assert.equal(x.values['ack-2024'], x.values['edited-2024']); x.ctx.checkAndTrigger(); assert.equal(x.calls.length, 1);
});

test('failure, empty sheet, oversized payload, and concurrent marker retain pending work', () => {
  const x = setup(); x.values['edited-2024'] = '2026-01-01T00:00:00.000Z';
  x.setStatus(500); assert.throws(() => x.ctx.checkAndTrigger()); assert.equal(x.values['ack-2024'], undefined);
  x.setStatus(204); x.tabs['2024'] = [['  ']]; assert.throws(() => x.ctx.checkAndTrigger(), /empty/);
  x.tabs['2024'] = [['x'.repeat(61000)]]; assert.throws(() => x.ctx.checkAndTrigger(), /size/);
  x.tabs['2024'] = [['x']]; x.onFetch(() => {x.values['edited-2024'] = '2026-02-01T00:00:00.000Z';}); x.ctx.checkAndTrigger(); assert.equal(x.values['ack-2024'], undefined);
});

test('manual sync forces only current tab, validates and reports acceptance or failure', () => {
  const x = setup(); x.values['edited-2025'] = '2026-01-01T00:00:00.000Z';
  x.ctx.sendCurrentTab(); assert.deepEqual(Object.keys(JSON.parse(JSON.parse(x.calls[0].options.payload).inputs.album_data)), ['2024']); assert.equal(x.values['ack-2025'], undefined); assert.match(x.alerts[0], /accepted/);
  x.setActive('Logs'); x.ctx.sendCurrentTab(); assert.match(x.alerts[1], /four-digit/); assert.equal(x.calls.length, 1);
  x.setActive('2024'); x.setStatus(403); x.ctx.sendCurrentTab(); assert.match(x.alerts[2], /failed/);
});

test('resync marks all year tabs beyond legacy watermark', () => {
  const x = setup(); x.values.lastGitHubTriggered = '2099-01-01T00:00:00.000Z'; x.ctx.resyncAllYears(); x.ctx.checkAndTrigger(); assert.equal(x.calls.length, 1);
});

test('edit markers advance even for repeated edits and ignore other tabs', () => {
  const x = setup(); const event = name => ({range: {getSheet: () => ({getName: () => name})}});
  x.ctx.onEdit(event('2024')); const first = x.values['edited-2024'];
  x.ctx.onEdit(event('2024')); assert.ok(x.values['edited-2024'] > first);
  x.ctx.onEdit(event('Logs')); assert.equal(x.values['edited-Logs'], undefined);
});
