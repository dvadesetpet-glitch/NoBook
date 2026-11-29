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
        // bg-s2 is the gray bubble body. overflow:hidden clips children to the rounded corners.
        // border-radius is applied via inline !important in JS below — FB's own stylesheet has a
        // later ".bg-s2{border-radius:0px!important}" that defeats any stylesheet !important here.
        '.bg-s2{overflow:hidden!important}' +
        // Inner mcomponent elements inside comment bubbles that also get clip-path applied.
        '.bg-s2 [data-mcomponent]:not(.nb){clip-path:none!important}';
    (document.head || document.documentElement).appendChild(style);

    // Block every JS path that can set clip-path on a comment bubble container.
    // ownerElement links CSSStyleDeclaration back to its element (Chromium implementation detail).
    function _nbIsBubble(el) {
        return el && el.dataset && el.dataset.mcomponent && !el.classList.contains('nb');
    }
    var _origCPDesc = Object.getOwnPropertyDescriptor(CSSStyleDeclaration.prototype, 'clipPath');
    if (_origCPDesc && _origCPDesc.set) {
        Object.defineProperty(CSSStyleDeclaration.prototype, 'clipPath', {
            get: _origCPDesc.get,
            set: function(val) { if (!_nbIsBubble(this.ownerElement)) _origCPDesc.set.call(this, val); },
            configurable: true
        });
    }
    var _origSP = CSSStyleDeclaration.prototype.setProperty;
    CSSStyleDeclaration.prototype.setProperty = function(prop, val, prio) {
        if (prop === 'clip-path' && _nbIsBubble(this.ownerElement)) return;
        _origSP.call(this, prop, val, prio);
    };
    var _origSA = Element.prototype.setAttribute;
    Element.prototype.setAttribute = function(name, val) {
        if (name === 'style' && val && val.indexOf('clip-path') > -1 && _nbIsBubble(this))
            val = val.replace(/clip-path\s*:[^;]+;?\s*/g, '');
        _origSA.call(this, name, val);
    };

    // Also clear clip-path that arrived in server-rendered HTML (before shim ran, so no setter
    // intercept caught it). childList NativeMO fires before paint when elements are inserted.
    // Also applies border-radius inline !important — FB's stylesheet resets to 0px !important
    // after our style tag, so only an inline !important wins the cascade.
    function _nbClearCp(root) {
        if (root.nodeType !== 1) return;
        if (root.dataset && root.dataset.mcomponent && !root.classList.contains('nb') && root.style.clipPath)
            root.style.clipPath = '';
        var subs = root.querySelectorAll ? root.querySelectorAll('[data-mcomponent]:not(.nb)') : [];
        for (var k = 0; k < subs.length; k++)
            if (subs[k].style.clipPath) subs[k].style.clipPath = '';
        if (root.classList && root.classList.contains('bg-s2') && !root.classList.contains('nb'))
            root.style.setProperty('border-radius', '18px', 'important');
        var bubs = root.querySelectorAll ? root.querySelectorAll('.bg-s2:not(.nb)') : [];
        for (var m = 0; m < bubs.length; m++)
            bubs[m].style.setProperty('border-radius', '18px', 'important');
    }
    // Initial scan for elements already in DOM when shim runs.
    _nbClearCp(document.body);
    // Watch for elements added later (FB renders comments lazily via JSON hydration).
    new NativeMO(function(muts) {
        for (var i = 0; i < muts.length; i++) {
            var added = muts[i].addedNodes;
            for (var j = 0; j < added.length; j++) _nbClearCp(added[j]);
        }
    }).observe(document.body, { childList: true, subtree: true });
    // Also watch style attribute mutations as a fallback for any device where FB sets
    // clip-path dynamically via JS (IO callback) rather than in server HTML.
    new NativeMO(function(muts) {
        for (var i = 0; i < muts.length; i++) {
            var el = muts[i].target;
            if (el.nodeType !== 1 || el.classList.contains('nb')) continue;
            if (!el.style.clipPath) continue;
            if (el.dataset && el.dataset.mcomponent) el.style.clipPath = '';
        }
    }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['style'] });
})();
