document.getElementById("scanMedia").addEventListener("click", () => {
  const scriptCode = `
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

  chrome.tabs.executeScript({ code: scriptCode }, (results) => {
    const mediaList = results[0] || [];
    const mediaItems = document.getElementById("mediaItems");
    const mediaListContainer = document.getElementById("mediaList");

    mediaItems.innerHTML = ""; // Clear previous results
    if (mediaList.length > 0) {
      mediaListContainer.style.display = "block";
      mediaList.forEach((url) => {
        const listItem = document.createElement("li");
        const link = document.createElement("a");
        link.href = url;
        link.textContent = url;
        link.target = "_blank";
        link.download = ""; // Hint to browsers that this is downloadable
        listItem.appendChild(link);
        mediaItems.appendChild(listItem);
      });
    } else {
      alert("No media found on this page.");
      mediaListContainer.style.display = "none";
    }
  });
});
