(function() {
  if (window._nbHideStickers) return;
  window._nbHideStickers = true;

  function process(root) {
    var imgs = (root.querySelectorAll || function() { return []; }).call(root, 'img');
    for (var i = 0; i < imgs.length; i++) {
      var img = imgs[i];
      if (img.closest('.nb') || img.closest('.bg-s2')) continue;
      var row = img.closest('.m');
      if (!row || row.classList.contains('nb')) continue;
      if (row.querySelector('.bg-s2')) continue;
      // Only hide if the parent comment list already has text bubbles — confirms we're in a
      // real comment thread, not a search/feed row that happens to have no .bg-s2.
      if (!row.parentElement || !row.parentElement.querySelector('.bg-s2')) continue;
      row.style.display = 'none';
    }
  }

  window.__nb.onScan(function() { process(document); });
  window.__nb.onAdd(function(nodes) {
    for (var i = 0; i < nodes.length; i++) {
      if (nodes[i].nodeType === 1) process(nodes[i]);
    }
  });
})();
