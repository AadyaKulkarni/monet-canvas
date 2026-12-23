// Clicking the icon turns the Monet cursor on or off in that tab. The extension can only
// touch a page after this click (activeTab); it cannot see any other page.
chrome.action.onClicked.addListener(async (tab) => {
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] });
    await chrome.action.setTitle({ tabId: tab.id, title: 'Turn the Monet cursor on or off' });
  } catch {
    // Chrome blocks extensions on its own pages and in the Web Store.
    await chrome.action.setTitle({ tabId: tab.id, title: 'Chrome does not allow painting on this page' });
  }
});
