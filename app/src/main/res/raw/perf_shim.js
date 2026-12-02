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

    // Fix: FB sets inline height on .bg-s3 (search history pill label containers) which clips
    // multi-line content (name + badge). Inline style beats any CSS !important, so we override via JS.
    function _nbFixSearchPills(root) {
        var pills = (root.querySelectorAll || function() { return []; }).call(root, '.bg-s3');
        for (var i = 0; i < pills.length; i++)
            pills[i].style.setProperty('height', 'auto', 'important');
    }
    _nbScan.push(function() { _nbFixSearchPills(document); });
    _nbAdd.push(function(nodes) {
        for (var i = 0; i < nodes.length; i++)
            if (nodes[i].nodeType === 1) _nbFixSearchPills(nodes[i]);
    });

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
    // FB applies clip-path to comment bubble containers but NOT to search/feed containers.
    // Intercepting that clip-path is the reliable discriminator: mark the container, then apply
    // border-radius to its .bg-s2 children (FB's own stylesheet resets border-radius to 0px
    // !important, so only inline !important wins).
    function _nbMarkCommentContainer(el) {
        if (el._nbCC) return;
        el._nbCC = true;
        var bubs = el.querySelectorAll ? el.querySelectorAll('.bg-s2:not(.nb)') : [];
        for (var i = 0; i < bubs.length; i++)
            bubs[i].style.setProperty('border-radius', '18px', 'important');
    }
    var _origCPDesc = Object.getOwnPropertyDescriptor(CSSStyleDeclaration.prototype, 'clipPath');
    if (_origCPDesc && _origCPDesc.set) {
        Object.defineProperty(CSSStyleDeclaration.prototype, 'clipPath', {
            get: _origCPDesc.get,
            set: function(val) {
                if (!_nbIsBubble(this.ownerElement)) { _origCPDesc.set.call(this, val); return; }
                _nbMarkCommentContainer(this.ownerElement);
            },
            configurable: true
        });
    }
    var _origSP = CSSStyleDeclaration.prototype.setProperty;
    CSSStyleDeclaration.prototype.setProperty = function(prop, val, prio) {
        if (prop === 'clip-path' && _nbIsBubble(this.ownerElement)) {
            _nbMarkCommentContainer(this.ownerElement);
            return;
        }
        _origSP.call(this, prop, val, prio);
    };
    var _origSA = Element.prototype.setAttribute;
    Element.prototype.setAttribute = function(name, val) {
        if (name === 'style' && val && val.indexOf('clip-path') > -1 && _nbIsBubble(this)) {
            _nbMarkCommentContainer(this);
            val = val.replace(/clip-path\s*:[^;]+;?\s*/g, '');
        }
        _origSA.call(this, name, val);
    };

    // Clear clip-path from server-rendered HTML; mark those containers as comment containers
    // and apply border-radius to their .bg-s2 children. For later-added nodes, the interceptors
    // above handle marking when FB sets clip-path via JS.
    function _nbClearCp(root) {
        if (root.nodeType !== 1) return;
        if (root.dataset && root.dataset.mcomponent && !root.classList.contains('nb') && root.style.clipPath) {
            root.style.clipPath = '';
            _nbMarkCommentContainer(root);
        }
        var subs = root.querySelectorAll ? root.querySelectorAll('[data-mcomponent]:not(.nb)') : [];
        for (var k = 0; k < subs.length; k++) {
            if (subs[k].style.clipPath) {
                subs[k].style.clipPath = '';
                _nbMarkCommentContainer(subs[k]);
            }
        }
        if (root.classList && root.classList.contains('bg-s2') && !root.classList.contains('nb')) {
            var mc = root.closest('[data-mcomponent]');
            if (mc && mc._nbCC) root.style.setProperty('border-radius', '18px', 'important');
        }
        var bubs = root.querySelectorAll ? root.querySelectorAll('.bg-s2:not(.nb)') : [];
        for (var m = 0; m < bubs.length; m++) {
            var mc2 = bubs[m].closest('[data-mcomponent]');
            if (mc2 && mc2._nbCC) bubs[m].style.setProperty('border-radius', '18px', 'important');
        }
    }
    _nbClearCp(document.body);
    new NativeMO(function(muts) {
        for (var i = 0; i < muts.length; i++) {
            var added = muts[i].addedNodes;
            for (var j = 0; j < added.length; j++) _nbClearCp(added[j]);
        }
    }).observe(document.body, { childList: true, subtree: true });
    new NativeMO(function(muts) {
        for (var i = 0; i < muts.length; i++) {
            var el = muts[i].target;
            if (el.nodeType !== 1 || el.classList.contains('nb')) continue;
            if (!el.style.clipPath) continue;
            if (el.dataset && el.dataset.mcomponent) {
                el.style.clipPath = '';
                _nbMarkCommentContainer(el);
            }
        }
    }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['style'] });
})();
