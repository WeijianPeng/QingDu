async function run(command, tab) {
  if (!tab?.id) return;
  const tabId = tab.id;
  try {
    await chrome.scripting.executeScript({target:{tabId}, files:['reader.js']});
    await chrome.scripting.executeScript({target:{tabId}, args:[command],
      func: action => globalThis.qingDu(action)});
    await chrome.action.setBadgeText({tabId, text:''});
    await chrome.action.setTitle({tabId, title:'轻读 · 朗读选区或正文'});
  } catch (error) {
    console.warn(error);
    await chrome.action.setBadgeText({tabId, text:'!'});
    await chrome.action.setTitle({tabId, title:'此页无法启动轻读，请打开普通网页后重试'});
  }
}
chrome.action.onClicked.addListener(tab => run('read',tab));
chrome.commands.onCommand.addListener(run);
