(function() {
  if (window._nbHideStickers) return;
  window._nbHideStickers = true;

  function process(root) {
    var imgs = (root.querySelectorAll || function() { return []; }).call(root, 'img');
    for (var i = 0; i < imgs.length; i++) {
      var img = imgs[i];
      // Skip avatar images and images already inside a text bubble
      if (img.closest('.nb') || img.closest('.bg-s2')) continue;
      // Find the comment row
      var row = img.closest('.m');
      if (!row || row.classList.contains('nb')) continue;
      // If the row has no text bubble, it's a sticker-only comment
      if (!row.querySelector('.bg-s2')) row.style.display = 'none';
    }
  }

  window.__nb.onScan(function() { process(document); });
  window.__nb.onAdd(function(nodes) {
    for (var i = 0; i < nodes.length; i++) {
      if (nodes[i].nodeType === 1) process(nodes[i]);
    }
  });
})();
