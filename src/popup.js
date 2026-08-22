// The popup has no controls: it scans the moment it opens and shows what it found. Everything
// below therefore runs on load rather than behind a button.

const SCAN = `
  (() => {
    const media = [];
    document.querySelectorAll("img, video").forEach((el) => {
      const src = el.src || el.currentSrc;
      if (src) {
        media.push(src);
      }
    });
    return media;
  })();
`;

const status = document.getElementById("status");
const mediaListContainer = document.getElementById("mediaList");
const mediaItems = document.getElementById("mediaItems");

chrome.tabs.executeScript({ code: SCAN }, (results) => {
  // A privileged page — about:*, addons.mozilla.org, view-source: — refuses injection. The popup
  // now opens on those too, so say so rather than throwing on an undefined result.
  if (chrome.runtime.lastError || !results) {
    status.textContent = "This page cannot be scanned.";
    return;
  }

  // Newest first. querySelectorAll walks the document in order, so whatever was added last — the
  // newest row of a feed, the clip that just loaded — comes back last. Reversing puts it at the
  // top, where it does not have to be scrolled to.
  const mediaList = (results[0] || []).reverse();

  if (mediaList.length === 0) {
    status.textContent = "No images or videos on this page.";
    return;
  }

  status.textContent = `${mediaList.length} ${mediaList.length === 1 ? "item" : "items"}, newest first`;
  mediaListContainer.style.display = "block";
  mediaList.forEach((url) => {
    const listItem = document.createElement("li");
    const link = document.createElement("a");
    link.href = url;
    link.textContent = url;
    // Open it, never save it: the point is to see the thing full size and decide there.
    link.target = "_blank";
    listItem.appendChild(link);
    mediaItems.appendChild(listItem);
  });
});
