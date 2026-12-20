// Spreadsheet UI; dispatchYears_ is defined in EditTrigger.gs.
function onOpen() {
  SpreadsheetApp.getUi().createMenu('GitHub Sync')
    .addItem('Send current tab to GitHub', 'sendCurrentTab').addToUi();
}

function sendCurrentTab() {
  var ui = SpreadsheetApp.getUi();
  var year = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet().getName();
  if (!/^\d{4}$/.test(year)) {
    ui.alert('Select a tab named with a four-digit year first.');
    return;
  }
  try {
    triggerGithub(year);
    ui.alert('GitHub accepted the sync for ' + year + '. Check the Actions run for completion.');
  } catch (error) {
    ui.alert('Sync failed for ' + year + ': ' + error.message);
  }
}

// Compatibility entry point for existing callers.
function triggerGithub(year) {
  if (typeof year !== 'string' || !/^\d{4}$/.test(year)) throw new Error('Invalid year');
  return dispatchYears_(year);
}
