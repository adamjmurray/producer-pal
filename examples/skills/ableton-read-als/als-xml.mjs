// Minimal XML → tree, shared by the scripts here. Every .als element is either
// <Tag Value="…"/> or a container; text content (a few binary blobs) is ignored.

export function parseXml(xml) {
  const root = { tag: "", attrs: {}, children: [] };
  const stack = [root];
  const tagRe = /<(\/?)([\w.:-]+)((?:\s+[\w.:-]+="[^"]*")*)\s*(\/?)>/g;
  const attrRe = /([\w.:-]+)="([^"]*)"/g;
  let m;
  while ((m = tagRe.exec(xml)) != null) {
    const [, closing, tag, attrText, selfClosing] = m;
    if (closing) {
      stack.pop();
      continue;
    }
    const attrs = {};
    let a;
    while ((a = attrRe.exec(attrText)) != null) {
      attrs[a[1]] = unescape(a[2]);
    }
    const node = { tag, attrs, children: [] };
    stack.at(-1).children.push(node);
    if (!selfClosing) {
      stack.push(node);
    }
  }
  return root.children[0];
}

function unescape(s) {
  return s.includes("&")
    ? s
        .replaceAll("&lt;", "<")
        .replaceAll("&gt;", ">")
        .replaceAll("&quot;", '"')
        .replaceAll("&apos;", "'")
        .replaceAll(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
        .replaceAll("&amp;", "&")
    : s;
}

export function child(node, ...path) {
  let cur = node;
  for (const tag of path) {
    cur = cur?.children.find((c) => c.tag === tag);
  }
  return cur;
}

export function children(node, ...path) {
  return child(node, ...path)?.children ?? [];
}

// A name, path or display string, kept as written ("808" stays a string).
export function text(node, ...path) {
  return child(node, ...path)?.attrs.Value;
}

// A numeric or boolean field. Never use it for names: it converts anything
// number-like.
export function value(node, ...path) {
  const v = text(node, ...path);
  if (v == null) {
    return undefined;
  }
  if (v === "true") {
    return true;
  }
  if (v === "false") {
    return false;
  }
  if (v !== "" && !Number.isNaN(Number(v))) {
    return Number(v);
  }
  return v;
}

// Names can repeat (two macros both called "Filter"), so a repeat gets a
// numbered key instead of overwriting the first: "Filter (2)".
export function setUnique(obj, name, val) {
  let key = name;
  for (let n = 2; Object.hasOwn(obj, key); n++) {
    key = `${name} (${n})`;
  }
  obj[key] = val;
  return key;
}

// The node and everything under it.
export function* iterate(node) {
  yield node;
  for (const c of node.children) {
    yield* iterate(c);
  }
}
