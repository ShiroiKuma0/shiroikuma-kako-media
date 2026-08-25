// Ticks two rows so a clean render shows the bulk bar, without drawing the measurement overlay.
(() => {
  const picks = document.querySelectorAll(".pick:not(:disabled)");
  for (let i = 0; i < Math.min(2, picks.length); i++) {
    picks[i].checked = true;
    picks[i].dispatchEvent(new Event("change", {bubbles: true}));
  }
})();
