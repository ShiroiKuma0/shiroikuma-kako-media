// The numbers CLAUDE.md demands after any change to the chrome or the row. Two rows are ticked
// first, because the status line carrying the bulk bar is the tallest it ever gets.
(() => {
  const picks = document.querySelectorAll(".pick:not(:disabled)");
  for (let i = 0; i < Math.min(2, picks.length); i++) {
    picks[i].checked = true;
    picks[i].dispatchEvent(new Event("change", {bubbles: true}));
  }

  const px = (n) => Math.round(n * 100) / 100;
  const list = document.getElementById("mediaItems");
  const li = list.querySelector("li");
  const listH = parseFloat(getComputedStyle(list).maxHeight) || list.getBoundingClientRect().height;
  const rowH = li ? li.getBoundingClientRect().height + parseFloat(getComputedStyle(li).marginBottom) : 0;
  const get = (id) => document.getElementById(id).getBoundingClientRect();

  const lines = [
    "chrome   = " + px(600 - listH) + "   (must be 167)",
    "list     = " + px(listH) + "   (must be 433)",
    "row      = " + px(rowH) + "   (must be 173)",
    "rows     = " + px(listH / rowH) + "   (must be 2.50)",
    "---",
    "status   = " + px(get("status").height) + "   (must be 29)",
    "listTop  = " + px(list.getBoundingClientRect().top) + "   (must be 100)",
    "getpicked bottom = " + px(get("getpicked").bottom) + " vs status bottom " + px(get("status").bottom),
    "persist  = " + px(get("persist").right) + " .. h1 left " + px(document.querySelector("h1").getBoundingClientRect().left),
  ];

  const box = document.createElement("pre");
  box.style.cssText = "position:fixed;left:0;bottom:0;right:0;z-index:99;margin:0;padding:8px;" +
    "background:#001100;color:#00FF00;font:15px monospace;white-space:pre;text-align:left;" +
    "border-top:2px solid #00FF00";
  box.textContent = lines.join("\n");
  document.body.appendChild(box);
})();
