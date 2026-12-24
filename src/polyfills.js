/* Small fixes so TAMTAM also runs on older phones' browsers (plain ES5, no libraries). */
(function () {
  var AP = Array.prototype, SP = String.prototype, OP = Object;
  function def(o, k, v) { if (!o[k]) { try { OP.defineProperty(o, k, { value: v, writable: true, configurable: true }); } catch (e) { o[k] = v; } } }
  def(AP, 'find', function (f, t) { for (var i = 0; i < this.length; i++) if (f.call(t, this[i], i, this)) return this[i]; });
  def(AP, 'findIndex', function (f, t) { for (var i = 0; i < this.length; i++) if (f.call(t, this[i], i, this)) return i; return -1; });
  def(AP, 'includes', function (x) { for (var i = 0; i < this.length; i++) if (this[i] === x || (x !== x && this[i] !== this[i])) return true; return false; });
  def(AP, 'fill', function (v) { for (var i = 0; i < this.length; i++) this[i] = v; return this; });
  def(Array, 'from', function (a, f, t) {
    var r = [], n;
    if (a == null) return r;
    if (typeof a.length === 'number') { for (n = 0; n < a.length; n++) r.push(f ? f.call(t, a[n], n) : a[n]); }
    else if (typeof a.forEach === 'function') { a.forEach(function (v) { r.push(f ? f.call(t, v, r.length) : v); }); }
    return r;
  });
  def(OP, 'assign', function (t) { for (var i = 1; i < arguments.length; i++) { var s = arguments[i]; if (s != null) for (var k in s) if (OP.prototype.hasOwnProperty.call(s, k)) t[k] = s[k]; } return t; });
  def(OP, 'values', function (o) { return OP.keys(o).map(function (k) { return o[k]; }); });
  def(OP, 'entries', function (o) { return OP.keys(o).map(function (k) { return [k, o[k]]; }); });
  def(SP, 'startsWith', function (s, p) { p = p || 0; return this.substr(p, s.length) === s; });
  def(SP, 'endsWith', function (s) { return this.slice(-s.length) === s; });
  def(SP, 'padStart', function (n, c) { var s = String(this); c = c == null ? ' ' : String(c); while (s.length < n) s = c + s; return s.slice(-n); });
  def(SP, 'trim', function () { return this.replace(/^\s+|\s+$/g, ''); });
  if (typeof Element !== 'undefined') {
    var EP = Element.prototype;
    def(EP, 'matches', EP.msMatchesSelector || EP.webkitMatchesSelector || EP.mozMatchesSelector);
    def(EP, 'closest', function (s) { var el = this; while (el && el.nodeType === 1) { if (el.matches(s)) return el; el = el.parentNode; } return null; });
  }
  if (typeof NodeList !== 'undefined') def(NodeList.prototype, 'forEach', AP.forEach);
  if (typeof window !== 'undefined' && !window.matchMedia) window.matchMedia = function () { return { matches: false }; };
})();
