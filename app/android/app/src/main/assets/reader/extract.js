// Evaluated by ReaderActivity about once a second. Returns {words, depth} or null.
// words: words in the article body; depth: 0..1, how far the viewport bottom has passed through it.
(function () {
  'use strict';
  var BLOCKS = 'p,li,pre,blockquote,h2,h3,h4';
  var SKIP_TAGS = /^(NAV|ASIDE|FOOTER|FORM|DIALOG|BUTTON)$/;
  var SKIP_ROLES = /^(navigation|complementary|contentinfo|dialog)$/;
  var SKIP_NAMES = /(^|[-_\s])(comments?|related|recirc\w*|recommend\w*|newsletter|promo|most-?(read|popular|viewed)|footer|sidebar|share|cookie|consent|advert\w*)([-_\s]|$)/i;

  function skipped(el, root) {
    for (; el && el !== root && el !== document.body; el = el.parentElement) {
      if (SKIP_TAGS.test(el.tagName) || SKIP_ROLES.test(el.getAttribute('role') || '')) return true;
      var names = (el.getAttribute('class') || '') + ' ' + (el.id || '') + ' ' + (el.getAttribute('data-component') || '');
      if (SKIP_NAMES.test(names)) return true;
    }
    return false;
  }

  function count(text) {
    var m = text.match(/\S+/g);
    return m ? m.length : 0;
  }

  // Text blocks under root, without nesting, link lists or hidden elements.
  function blocks(root) {
    var out = [];
    var all = root.querySelectorAll(BLOCKS);
    var last = null;
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (last && last.contains(el)) continue;
      if (skipped(el, root) || !el.getClientRects().length) continue;
      var text = el.textContent.trim();
      if (!text) continue;
      var linked = 0;
      var links = el.querySelectorAll('a');
      for (var j = 0; j < links.length; j++) linked += links[j].textContent.length;
      if (linked > 0.6 * text.length) continue;
      last = el;
      out.push({ el: el, words: count(text) });
    }
    return out;
  }

  function total(list) {
    return list.reduce(function (s, b) { return s + b.words; }, 0);
  }

  function best(selector, minimum) {
    var found = null;
    var most = minimum - 1;
    var nodes = document.querySelectorAll(selector);
    for (var i = 0; i < nodes.length; i++) {
      var list = blocks(nodes[i]);
      var n = total(list);
      if (n > most) { most = n; found = list; }
    }
    return found;
  }

  // The container whose own paragraphs (and, at half weight, grandchildren) hold the most words.
  function densest() {
    var scores = new Map();
    blocks(document.body).forEach(function (b) {
      if (b.words < 8) return;
      var parent = b.el.parentElement;
      if (!parent) return;
      scores.set(parent, (scores.get(parent) || 0) + b.words);
      var grand = parent.parentElement;
      if (grand) scores.set(grand, (scores.get(grand) || 0) + b.words / 2);
    });
    var top = null;
    var most = 0;
    scores.forEach(function (s, el) { if (s > most) { most = s; top = el; } });
    return top ? blocks(top) : null;
  }

  if (!document.body) return null;
  var list = best('[itemprop="articleBody"]', 50) || best('article', 100) ||
    best('main,[role="main"]', 50) || densest();
  if (!list || !list.length) return null;
  var words = total(list);
  if (words < 20) return null;

  var viewport = window.visualViewport;
  var bottom = viewport ? viewport.offsetTop + viewport.height : window.innerHeight;
  var start = Infinity;
  var end = -Infinity;
  list.forEach(function (b) {
    var r = b.el.getBoundingClientRect();
    start = Math.min(start, r.top);
    end = Math.max(end, r.bottom);
  });
  if (!(end > start) || !(bottom > 0)) return null;
  return { words: words, depth: Math.max(0, Math.min(1, (bottom - start) / (end - start))) };
})();
