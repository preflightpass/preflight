// Tiny renderer for the PreflightPass landing page: fills {{holes}}, <sc-for>, <sc-if>
// and on* handlers from a Component class, and patches the DOM in place so CSS transitions keep working.
(function () {
  class DCLogic {
    constructor(props) { this.props = props || {}; this.state = {}; }
    setState(patch) { Object.assign(this.state, patch); schedule(); }
  }
  const tpl = document.getElementById('pf-template');
  const mount = document.getElementById('pf-root');
  const code = document.getElementById('pf-logic').textContent;
  const Component = new Function('DCLogic', code + '\nreturn Component;')(DCLogic);
  const comp = new Component({});
  const HOLE = /\{\{\s*([^}]+?)\s*\}\}/g;

  function lookup(path, scope) {
    if (path === 'true') return true;
    if (path === 'false') return false;
    let v = scope;
    for (const k of path.split('.')) { if (v == null) return undefined; v = v[k]; }
    return v;
  }
  function single(str) { const m = /^\{\{\s*([^}]+?)\s*\}\}$/.exec(str); return m ? m[1] : null; }
  function fill(str, scope) { return str.replace(HOLE, (_, p) => { const v = lookup(p, scope); return v == null ? '' : String(v); }); }

  function build(src, scope, out) {
    for (const node of src.childNodes) {
      if (node.nodeType === 3) { out.appendChild(document.createTextNode(fill(node.data, scope))); continue; }
      if (node.nodeType !== 1) continue;
      const tag = node.localName;
      if (tag === 'sc-for') {
        const list = lookup(single(node.getAttribute('list')), scope) || [];
        const as = node.getAttribute('as');
        list.forEach((item) => build(node, Object.assign(Object.create(scope), { [as]: item }), out));
        continue;
      }
      if (tag === 'sc-if') {
        if (lookup(single(node.getAttribute('value')), scope)) build(node, scope, out);
        continue;
      }
      const el = node.namespaceURI === 'http://www.w3.org/1999/xhtml'
        ? document.createElement(tag) : document.createElementNS(node.namespaceURI, node.tagName);
      el._h = {};
      for (const a of node.attributes) {
        if (a.name.startsWith('hint-')) continue;
        if (/^on[a-z]+$/i.test(a.name) && single(a.value)) { el._h[a.name.slice(2).toLowerCase()] = lookup(single(a.value), scope); continue; }
        el.setAttribute(a.name, fill(a.value, scope));
      }
      build(node, scope, el);
      out.appendChild(el);
    }
    return out;
  }

  function bind(el, types) {
    el._bound = el._bound || {};
    for (const t of types) {
      if (el._bound[t]) continue;
      el._bound[t] = true;
      el.addEventListener(t, (e) => { const f = el._h && el._h[t]; if (f) f(e); });
    }
  }
  function patch(cur, next) {
    const a = cur.childNodes, b = Array.from(next.childNodes);
    b.forEach((n, i) => {
      const c = a[i];
      if (!c) { adopt(n); cur.appendChild(n); return; }
      if (c.nodeType === 3 && n.nodeType === 3) { if (c.data !== n.data) c.data = n.data; return; }
      if (c.nodeType !== n.nodeType || c.nodeName !== n.nodeName) { adopt(n); cur.replaceChild(n, c); return; }
      for (const at of Array.from(c.attributes)) if (!n.hasAttribute(at.name)) c.removeAttribute(at.name);
      for (const at of n.attributes) if (c.getAttribute(at.name) !== at.value) c.setAttribute(at.name, at.value);
      c._h = n._h; bind(c, Object.keys(n._h || {}));
      patch(c, n);
    });
    while (a.length > b.length) cur.removeChild(cur.lastChild);
  }
  function adopt(n) {
    if (n.nodeType !== 1) return;
    bind(n, Object.keys(n._h || {}));
    for (const c of n.childNodes) adopt(c);
  }

  let queued = false;
  function render() { queued = false; patch(mount, build(tpl.content, comp.renderVals(), document.createDocumentFragment())); }
  function schedule() { if (!queued) { queued = true; requestAnimationFrame(render); } }
  render();
  if (comp.componentDidMount) comp.componentDidMount();
})();
