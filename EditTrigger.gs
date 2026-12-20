// Bound to the album spreadsheet. Install onEdit as an edit trigger and
// checkAndTrigger as a time-driven trigger. Set GITHUB_TOKEN in Script Properties.
var MAX_DISPATCH_BYTES = 60000; // Conservative limit for the entire GitHub request body.

function logMessage(message) {
  try {
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Logs');
    if (sheet) sheet.appendRow([new Date(), message]);
  } catch (error) { console.log(message); }
}

// A strictly increasing ISO timestamp also distinguishes edits in the same millisecond.
function markYearEdited_(properties, year) {
  var key = 'edited-' + year;
  var previous = Math.max(Date.parse(properties.getProperty(key) || '') || 0,
    Date.parse(properties.getProperty('lastGitHubTriggered') || '') || 0);
  properties.setProperty(key, new Date(Math.max(Date.now(), previous + 1)).toISOString());
}

function onEdit(e) {
  if (!e || !e.range) return;
  var year = e.range.getSheet().getName();
  if (!/^\d{4}$/.test(year)) return;
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try { markYearEdited_(PropertiesService.getScriptProperties(), year); }
  finally { lock.releaseLock(); }
}

// Mark all year tabs for a fresh dispatch, including ones predating this script.
function resyncAllYears() {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var properties = PropertiesService.getScriptProperties();
    SpreadsheetApp.getActiveSpreadsheet().getSheets().forEach(function (sheet) {
      var year = sheet.getName();
      if (/^\d{4}$/.test(year)) markYearEdited_(properties, year);
    });
  } finally { lock.releaseLock(); }
}

function checkAndTrigger() {
  return dispatchYears_();
}

// With a year, dispatch exactly that tab even if it is not pending.
function dispatchYears_(forcedYear) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var properties = PropertiesService.getScriptProperties();
    var all = properties.getProperties();
    var legacy = all.lastGitHubTriggered || '';
    var pending = {};
    Object.keys(all).sort().forEach(function (key) {
      var match = /^edited-(\d{4})$/.exec(key);
      if (!match) return;
      var edited = all[key];
      var ack = all['ack-' + match[1]];
      if (edited && (ack ? edited !== ack : edited > legacy)) pending[match[1]] = edited;
    });
    var years = forcedYear ? [forcedYear] : Object.keys(pending);
    if (!years.length) return false;
    var spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    var data = {};
    years.forEach(function (year) {
      var sheet = spreadsheet.getSheetByName(year);
      if (!sheet) throw new Error('Pending year tab is missing: ' + year);
      var entries = [];
      sheet.getDataRange().getDisplayValues().forEach(function (row) {
        row.forEach(function (cell) { if (cell.trim()) entries.push(cell); });
      });
      if (!entries.length) throw new Error('Pending year tab is empty: ' + year + '; refusing blank overwrite');
      data[year] = entries;
    });
    var token = properties.getProperty('GITHUB_TOKEN');
    if (!token) throw new Error('Missing GITHUB_TOKEN script property');
    var body = JSON.stringify({ref: 'master', inputs: {album_data: JSON.stringify(data)}});
    if (Utilities.newBlob(body).getBytes().length > MAX_DISPATCH_BYTES) {
      throw new Error('Dispatch exceeds safe size limit; pending edits retained. Reduce the batch and retry.');
    }
    var response = UrlFetchApp.fetch('https://api.github.com/repos/karmck/topalbums/actions/workflows/generate.yml/dispatches', {
      method: 'post', contentType: 'application/json', payload: body, muteHttpExceptions: true,
      headers: {Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28'}
    });
    var status = response.getResponseCode();
    if (status < 200 || status >= 300) throw new Error('GitHub dispatch failed (HTTP ' + status + ')');
    // The lock spans snapshot, request and acknowledgement; edits wait and then mark a new timestamp.
    years.forEach(function (year) {
      if (pending[year] && properties.getProperty('edited-' + year) === pending[year]) properties.setProperty('ack-' + year, pending[year]);
    });
    logMessage('Dispatched years: ' + years.join(', '));
    return true;
  } catch (error) {
    logMessage('Dispatch failed: ' + error.message);
    throw error;
  } finally { lock.releaseLock(); }
}
