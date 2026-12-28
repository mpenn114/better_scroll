// Tap-a-word for Spanish articles. Evaluated by ReaderActivity; safe to evaluate repeatedly.
// The page has no way to call the app: a tap is only remembered here until the app asks for it with
// window.__bsWords.take(). The app treats everything returned as untrusted text.
(function () {
  'use strict';
  if (window.__bsWords) return;
  var LETTER = /[\p{L}\p{M}]/u;
  var JOIN = /[-‐‑'’]/;
  // Controls, menus and consent banners keep working as usual.
  var LEAVE = 'button,input,textarea,select,option,label,summary,video,audio,nav,header,footer,dialog,' +
    '[role="button"],[role="dialog"],[role="alertdialog"],[role="navigation"],[role="menu"],[aria-modal="true"],[contenteditable="true"]';
  var BANNER = /cookie|consent|gdpr|didomi|onetrust|qc-cmp|privacy|banner/i;
  var picked = null;
  var marks = [];
  var range = null;

  function inBanner(el) {
    for (; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
      if (BANNER.test((el.id || '') + ' ' + (el.getAttribute('class') || ''))) return true;
    }
    return false;
  }

  function blockOf(node) {
    var el = node.parentElement;
    while (el && el !== document.body && /^(inline|contents|ruby)/.test(getComputedStyle(el).display)) el = el.parentElement;
    return el;
  }

  function caretAt(x, y) {
    if (document.caretRangeFromPoint) {
      var r = document.caretRangeFromPoint(x, y);
      return r && { node: r.startContainer, offset: r.startOffset };
    }
    var p = document.caretPositionFromPoint && document.caretPositionFromPoint(x, y);
    return p && { node: p.offsetNode, offset: p.offset };
  }

  // The text of the block around `node`, with where each text node starts in it.
  function textOf(block) {
    var walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    var text = '';
    var parts = [];
    var n;
    while ((n = walker.nextNode())) {
      if (n.nodeType === 1) {
        if (n.tagName === 'BR') text += '\n';
        continue;
      }
      if (/^(SCRIPT|STYLE|NOSCRIPT)$/.test(n.parentElement.tagName)) continue;
      parts.push({ node: n, start: text.length });
      text += n.data;
      if (text.length > 20000) break;
    }
    return { text: text, parts: parts };
  }

  function rangeFor(parts, from, to) {
    var r = document.createRange();
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      var end = p.start + p.node.data.length;
      if (from >= p.start && from < end) r.setStart(p.node, from - p.start);
      if (to > p.start && to <= end) r.setEnd(p.node, to - p.start);
    }
    return r;
  }

  function wordBounds(text, i) {
    var inWord = function (k) {
      if (k < 0 || k >= text.length) return false;
      if (LETTER.test(text[k])) return true;
      return JOIN.test(text[k]) && LETTER.test(text[k - 1] || '') && LETTER.test(text[k + 1] || '');
    };
    if (!inWord(i)) i--;
    if (!inWord(i)) return null;
    var from = i;
    var to = i + 1;
    while (inWord(from - 1)) from--;
    while (inWord(to)) to++;
    return [from, to];
  }

  function sentenceAround(text, from) {
    var lineStart = text.lastIndexOf('\n\n', from) + 1;
    var lineEnd = text.indexOf('\n\n', from);
    var line = text.slice(lineStart, lineEnd < 0 ? text.length : lineEnd);
    var at = from - lineStart;
    // Footnote markers such as [3] are not part of the sentence, and confuse the splitting.
    var note = /\[[^\]\s]{1,12}\]/g;
    at -= (line.slice(0, at).match(note) || []).join('').length;
    line = line.replace(note, '').replace(/\n/g, ' ');
    var found = line;
    if (window.Intl && Intl.Segmenter) {
      var s = new Intl.Segmenter('es', { granularity: 'sentence' }).segment(line).containing(at);
      if (s) found = s.segment;
    } else {
      var re = /[^.!?…]+(?:[.!?…]+["»”')\]]*|$)/g;
      var m;
      while ((m = re.exec(line)) && m[0]) {
        if (at < m.index + m[0].length) { found = m[0]; break; }
      }
    }
    return found.replace(/\s+/g, ' ').trim().slice(0, 500);
  }

  function hit(x, y) {
    var c = caretAt(x, y);
    if (!c || !c.node || c.node.nodeType !== 3) return null;
    var block = blockOf(c.node);
    if (!block) return null;
    var t = textOf(block);
    var base = null;
    for (var i = 0; i < t.parts.length; i++) if (t.parts[i].node === c.node) base = t.parts[i].start;
    if (base === null) return null;
    var b = wordBounds(t.text, base + c.offset);
    if (!b) return null;
    var r = rangeFor(t.parts, b[0], b[1]);
    // The caret snaps to the nearest text: insist that the finger was on the word itself.
    var rects = r.getClientRects();
    var on = false;
    for (var k = 0; k < rects.length; k++) {
      var q = rects[k];
      if (x >= q.left - 3 && x <= q.right + 3 && y >= q.top - 3 && y <= q.bottom + 3) on = true;
    }
    if (!on) return null;
    return { word: t.text.slice(b[0], b[1]).slice(0, 60), sentence: sentenceAround(t.text, b[0]), range: r };
  }

  function clear() {
    marks.forEach(function (m) { m.remove(); });
    marks = [];
    range = null;
  }

  // Drawn as overlays, so that the page's own text is never changed.
  function mark(r) {
    clear();
    range = r;
    Array.prototype.forEach.call(r.getClientRects(), function (q) {
      var d = document.createElement('div');
      d.setAttribute('aria-hidden', 'true');
      var s = d.style;
      s.position = 'absolute';
      s.left = q.left + window.scrollX - 2 + 'px';
      s.top = q.top + window.scrollY - 1 + 'px';
      s.width = q.width + 4 + 'px';
      s.height = q.height + 2 + 'px';
      s.background = 'rgba(232,180,0,0.3)';
      s.borderBottom = '2px solid rgb(166,124,0)';
      s.pointerEvents = 'none';
      s.zIndex = '2147483647';
      s.margin = '0';
      document.documentElement.appendChild(d);
      marks.push(d);
    });
  }

  function consume(e) {
    e.preventDefault();
    e.stopImmediatePropagation();
  }

  function onClick(e) {
    if (!e.isTrusted || e.defaultPrevented) return;
    var open = marks.length > 0;
    var el = e.target && e.target.nodeType === 1 ? e.target : null;
    var found = null;
    if (el && !el.closest(LEAVE) && !inBanner(el)) found = hit(e.clientX, e.clientY);
    var link = el && el.closest('a[href]');
    if (!found) {
      // A tap elsewhere closes the panel first, without following anything.
      if (open) {
        clear();
        picked = { close: true, at: Date.now() };
        if (link) consume(e);
      }
      return;
    }
    var href = link && /^https?:$/.test(link.protocol) ? String(link.href).slice(0, 2000) : '';
    if (link && !href) return; // script and in-page links behave as before
    consume(e);
    mark(found.range);
    picked = { word: found.word, sentence: found.sentence, link: href, at: Date.now() };
  }

  window.addEventListener('click', onClick, true);
  window.__bsWords = {
    take: function () {
      var p = picked;
      picked = null;
      return p && Date.now() - p.at < 1500 ? p : null;
    },
    clear: clear,
    // Keeps the marked word above a panel covering the bottom `share` of the screen.
    reveal: function (share) {
      if (!range) return;
      var r = range.getBoundingClientRect();
      var limit = window.innerHeight * (1 - share) - 12;
      if (r.bottom > limit) window.scrollBy(0, r.bottom - limit);
    }
  };
})();
