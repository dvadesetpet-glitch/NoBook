(function() {
    if (window.__nbPerfShim) return;
    window.__nbPerfShim = true;

    // Fix 1.3: batch every MutationObserver callback to one run per animation frame.
    // All feature scripts get debouncing without per-script edits.
    const NativeMO = window.MutationObserver;
    class DebouncedMO extends NativeMO {
        constructor(callback) {
            let pending = [];
            let scheduled = false;
            let self = null;
            super((records, observer) => {
                // Loop instead of push(...records): a huge batch would overflow the argument limit.
                for (let i = 0; i < records.length; i++) pending.push(records[i]);
                if (scheduled) return;
                scheduled = true;
                requestAnimationFrame(() => {
                    scheduled = false;
                    const batch = pending;
                    pending = [];
                    if (batch.length) callback.call(self, batch, observer);
                });
            });
            self = this;
        }
    }
    window.MutationObserver = DebouncedMO;

    // Central hub: one NativeMO shared by all feature scripts that only need childList+subtree.
    // onScan(fn) — calls fn() once now then after each batch; for "re-scan everything" scripts.
    // onAdd(fn)  — calls fn(addedNodes[]) after each batch that added nodes.
    const _nbScan = [], _nbAdd = [];
    let _nbRaf = false, _nbNodes = [];
    new NativeMO((records) => {
        for (let i = 0; i < records.length; i++) {
            const added = records[i].addedNodes;
            for (let j = 0; j < added.length; j++) _nbNodes.push(added[j]);
        }
        if (_nbRaf) return;
        _nbRaf = true;
        requestAnimationFrame(() => {
            _nbRaf = false;
            const nodes = _nbNodes;
            _nbNodes = [];
            for (let i = 0; i < _nbScan.length; i++) _nbScan[i]();
            if (nodes.length) for (let i = 0; i < _nbAdd.length; i++) _nbAdd[i](nodes);
        });
    }).observe(document.body, { childList: true, subtree: true });
    window.__nb = {
        onScan: fn => { _nbScan.push(fn); fn(); },
        onAdd: fn => _nbAdd.push(fn)
    };

    const style = document.createElement('style');
    style.textContent =
        '[role="menuitem"]{height:auto!important;min-height:48px}' +
        // content-visibility:auto on MContainer causes "activation" render flashes when elements
        // enter the viewport for the first time. Force visible so no lazy-render boundary exists.
        '[data-mcomponent="MContainer"]{content-visibility:visible!important;contain:none!important}' +
        // clip-path promotes elements to GPU compositing layers whose boundary is visible at the
        // viewport edge during scroll. Comment bubble containers have class "m" (no "nb");
        // avatar circles have class "m nb" and are excluded so their circular clip stays.
        '[data-mcomponent="MContainer"]:not(.nb){clip-path:none!important}' +
        // bg-s2 is the gray bubble body. The clip-path on the outer container gave it rounded
        // corners; now that clip-path is gone we restore rounding directly — CSS wins over any
        // inline style reset Facebook does on this element.
        '.bg-s2{border-radius:18px!important}' +
        // Inner mcomponent elements inside comment bubbles that also get clip-path applied.
        '.bg-s2 [data-mcomponent]:not(.nb){clip-path:none!important}';
    (document.head || document.documentElement).appendChild(style);

    // Block Facebook's JS from setting clip-path on comment bubble containers.
    // CSS clip-path:none!important overrides computed style but the browser still creates
    // a GPU compositing layer when the inline style attribute has clip-path. Intercepting
    // at the setter level prevents the layer from ever being promoted.
    // CSSStyleDeclaration.ownerElement is a Chromium implementation detail (not W3C standard)
    // that links the inline style object back to its element — works in Android WebView.
    var _origCPDesc = Object.getOwnPropertyDescriptor(CSSStyleDeclaration.prototype, 'clipPath');
    if (_origCPDesc && _origCPDesc.set) {
        Object.defineProperty(CSSStyleDeclaration.prototype, 'clipPath', {
            get: _origCPDesc.get,
            set: function(val) {
                var el = this.ownerElement;
                // Allow clip-path on avatar circles (.nb) and anything outside comment bubbles.
                if (!el || el.classList.contains('nb') || (!el.querySelector('.bg-s2') && !el.closest('.bg-s2'))) {
                    _origCPDesc.set.call(this, val);
                }
                // Bubble containers: block clip-path entirely — no inline style, no GPU layer.
            },
            configurable: true
        });
    }

    // setAttribute fallback: covers the rare case where FB sets the whole style string.
    var _origSA = Element.prototype.setAttribute;
    Element.prototype.setAttribute = function(name, value) {
        if (name === 'style' && value && value.includes('clip-path') &&
            !this.classList.contains('nb') &&
            (this.querySelector && this.querySelector('.bg-s2') || this.closest && this.closest('.bg-s2'))) {
            value = value.replace(/\bclip-path\s*:[^;]+;?\s*/gi, '');
        }
        _origSA.call(this, name, value);
    };
})();
