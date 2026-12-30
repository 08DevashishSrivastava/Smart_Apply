/**
 * SmartApply AI — Background Service Worker (Manifest V3)
 * Coordinates message passing between popup and content scripts.
 */

chrome.runtime.onInstalled.addListener(() => {
  console.log("SmartApply AI extension service worker initialized.");
});

// Relay messages between popup and active tab content script when needed
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.target === "background") {
    // Handle any background-specific tasks here
    sendResponse({ status: "ok" });
    return true;
  }
});
