// Artwork rules: a game's cover.svg may hold shapes, text, gradients and clip paths, and nothing that runs, loads or
// links. The checker (check.ts) refuses a cover that breaks a rule; the card and the website then show it only as an
// image (an <img> with a data: address), where a browser runs nothing anyway. No imports: Node and the website use it.

const ELEMENTS = new Set([
  "svg", "g", "defs", "title", "desc", "rect", "circle", "ellipse", "line", "polyline", "polygon", "path", "text", "tspan",
  "lineargradient", "radialgradient", "stop", "clippath", "mask", "pattern", "filter", "fegaussianblur", "feoffset",
  "feblend", "fecolormatrix", "femerge", "femergenode", "feflood", "fecomposite", "symbol", "use",
]);
const ATTRIBUTES = new Set([
  "xmlns", "viewbox", "width", "height", "x", "y", "x1", "y1", "x2", "y2", "cx", "cy", "r", "rx", "ry", "d", "points",
  "fill", "fill-opacity", "fill-rule", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "stroke-opacity",
  "stroke-dasharray", "stroke-dashoffset", "stroke-miterlimit", "opacity", "transform", "id", "class", "offset",
  "stop-color", "stop-opacity", "gradientunits", "gradienttransform", "spreadmethod", "fx", "fy", "fr", "clip-path",
  "clippathunits", "clip-rule", "mask", "maskunits", "patternunits", "patterntransform", "font-family", "font-size",
  "font-weight", "font-style", "letter-spacing", "text-anchor", "dominant-baseline", "filter", "stddeviation", "in",
  "in2", "result", "dx", "dy", "mode", "values", "type", "operator", "flood-color", "flood-opacity", "preserveaspectratio",
  "role", "aria-label", "aria-hidden", "href", "xlink:href", "xmlns:xlink", "version", "style", "paint-order",
  "vector-effect", "shape-rendering", "mix-blend-mode", "filterunits", "primitiveunits", "k1", "k2", "k3", "k4",
]);
export const MAX_COVER_BYTES = 120_000;

/** What is wrong with a cover, in plain words; an empty list when it may be shown. */
export function svgProblems(svg) {
  const out = [];
  const text = String(svg || "");
  if (!text.trim()) return ["cover.svg is empty."];
  if (Buffer.byteLength(text, "utf8") > MAX_COVER_BYTES) out.push(`cover.svg is ${Buffer.byteLength(text, "utf8")} bytes; at most ${MAX_COVER_BYTES}.`);
  if (!/^\s*(<\?xml[^>]*\?>\s*)?(<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(text)) out.push("cover.svg must start with <svg>.");
  if (/<!DOCTYPE|<!ENTITY/i.test(text)) out.push("cover.svg may not have a DOCTYPE or entities.");
  if (/<!\[CDATA\[/i.test(text)) out.push("cover.svg may not have CDATA sections.");
  const body = text.replace(/<!--[\s\S]*?-->/g, "").replace(/<\?xml[^>]*\?>/, "");
  const tag = /<\s*(\/)?\s*([a-zA-Z][\w:.-]*)([^>]*)>/g;
  let m;
  const seen = new Set();
  while ((m = tag.exec(body))) {
    const name = m[2].toLowerCase();
    if (!ELEMENTS.has(name)) {
      if (!seen.has(name)) out.push(`cover.svg uses <${m[2]}>, which artwork may not.`);
      seen.add(name);
      continue;
    }
    if (m[1]) continue;
    const attrs = /([^\s=/]+)\s*(?:=\s*("[^"]*"|'[^']*'|[^\s>]+))?/g;
    let a;
    while ((a = attrs.exec(m[3]))) {
      const key = a[1].toLowerCase();
      const value = (a[2] || "").replace(/^["']|["']$/g, "");
      if (key === "/") continue;
      if (key.startsWith("on")) out.push(`cover.svg has an event handler (${a[1]}).`);
      else if (!ATTRIBUTES.has(key)) out.push(`cover.svg uses the attribute ${a[1]} on <${m[2]}>, which artwork may not.`);
      else if ((key === "href" || key === "xlink:href") && !/^#[\w-]+$/.test(value)) out.push("cover.svg may link only to its own shapes (href=\"#id\").");
      else if (/url\(\s*['"]?(?!#)/i.test(value)) out.push(`cover.svg loads something from outside (${a[1]}).`);
      else if (/javascript:|data:|expression\(|@import/i.test(value)) out.push(`cover.svg has code or an address in ${a[1]}.`);
    }
  }
  if (/<style/i.test(body)) out.push("cover.svg may not have a <style> element; use attributes.");
  return [...new Set(out)];
}

/** The cover as a data: address for an <img>. */
export function svgDataUri(svg) {
  return "data:image/svg+xml;base64," + Buffer.from(String(svg), "utf8").toString("base64");
}
