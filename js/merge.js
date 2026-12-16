/*
 * Three-way merge of map documents, so two people saving the same cloud map
 * don't overwrite each other.
 *
 *   base   - the cloud version this browser last loaded or saved
 *   local  - what this browser has now
 *   remote - what is in the cloud now (someone else saved since base)
 *
 * Items are matched by id. Whoever changed an item since base wins; if both
 * changed the same item differently, the local version is kept and the item
 * is reported as a clash. Meta fields and layer visibility merge the same way,
 * one key at a time.
 */
(function () {
  'use strict';
  var SMC = window.SMC = window.SMC || {};

  // JSON with sorted keys: the cloud database reorders object keys, so plain
  // JSON.stringify would see differences that aren't there.
  function stable(v) {
    if (v === undefined) return 'undefined';
    if (v === null || typeof v !== 'object') return JSON.stringify(v);
    if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
    return '{' + Object.keys(v).sort().filter(function (k) { return v[k] !== undefined; })
      .map(function (k) { return JSON.stringify(k) + ':' + stable(v[k]); }).join(',') + '}';
  }

  function same(a, b) { return stable(a) === stable(b); }

  function byId(items) {
    var m = {};
    (items || []).forEach(function (i) { if (i && i.id) m[i.id] = i; });
    return m;
  }

  // Merges one value: the side that changed it since base wins.
  function pick(b, l, r) {
    var lChanged = !same(l, b), rChanged = !same(r, b);
    if (!lChanged) return { value: r, clash: false };
    if (!rChanged || same(l, r)) return { value: l, clash: false };
    return { value: l, clash: true };
  }

  function mergeObject(b, l, r) {
    b = b || {}; l = l || {}; r = r || {};
    var out = {}, clashes = [];
    var keys = {};
    [b, l, r].forEach(function (o) { Object.keys(o).forEach(function (k) { keys[k] = true; }); });
    Object.keys(keys).forEach(function (k) {
      var p = pick(b[k], l[k], r[k]);
      if (p.value !== undefined) out[k] = p.value;
      if (p.clash) clashes.push(k);
    });
    return { value: out, clashes: clashes };
  }

  function threeWay(base, local, remote) {
    var B = byId(base.items), L = byId(local.items), R = byId(remote.items);
    var items = [], clashes = [], theirs = 0, seen = {};

    function take(id) {
      if (seen[id]) return;
      seen[id] = true;
      var b = B[id], l = L[id], r = R[id];
      var p = pick(b, l, r);
      if (p.clash) clashes.push((l && (l.label || l.type)) || id);
      if (!same(r, b) && same(p.value, r) && !same(r, l)) theirs++;
      if (p.value) items.push(p.value);
    }
    // Keep the cloud order, then add anything new from this browser in its order.
    (remote.items || []).forEach(function (i) { take(i.id); });
    (local.items || []).forEach(function (i) { take(i.id); });
    // Items deleted in the cloud that this browser still has unchanged are
    // dropped by pick(); base-only ids need no visit.

    var meta = mergeObject(base.meta, local.meta, remote.meta);
    var hidden = mergeObject(base.hidden, local.hidden, remote.hidden);
    Object.keys(meta.value).forEach(function (k) {
      if (!same(remote.meta && remote.meta[k], base.meta && base.meta[k]) && same(meta.value[k], remote.meta[k]) &&
        !same(remote.meta[k], local.meta && local.meta[k])) theirs++;
    });
    return {
      doc: { meta: meta.value, items: items, hidden: hidden.value },
      clashes: clashes.concat(meta.clashes.map(function (k) { return 'map details (' + k + ')'; })),
      theirs: theirs
    };
  }

  SMC.merge = { threeWay: threeWay, same: same, stable: stable };
})();
