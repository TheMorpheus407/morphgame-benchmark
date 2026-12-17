// NAHT — small DOM helpers and German formatting.
export function h(tag, attrs, children) {
  const el = document.createElement(tag);
  if (attrs) {
    for (const k of Object.keys(attrs)) {
      const v = attrs[k];
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  if (children !== undefined && children !== null) {
    for (const c of Array.isArray(children) ? children : [children]) {
      if (c === null || c === undefined || c === false) continue;
      el.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
    }
  }
  return el;
}

export function setText(el, text) {
  if (el.__t !== text) { el.__t = text; el.textContent = text; }
}

export function setClass(el, name, on) {
  if (!!el.__c?.[name] !== !!on) {
    (el.__c || (el.__c = {}))[name] = !!on;
    el.classList.toggle(name, !!on);
  }
}

export function setStyle(el, prop, value) {
  const k = '__s_' + prop;
  if (el[k] !== value) { el[k] = value; el.style.setProperty(prop, value); }
}

export function fmtTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return (m < 10 ? '0' : '') + m + ':' + (r < 10 ? '0' : '') + r;
}

export const num = (v) => String(Math.round(v));
export const ROMAN = ['', 'I', 'II', 'III'];
