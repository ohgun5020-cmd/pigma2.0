// TySh stores a PostScript name but not the design coordinates of a variable
// font. Photoshop can silently reset a named instance to its default on edit.
// Add document-level Txt2 only for layouts we can describe in full. Never
// write it into individual layers or make it a prerequisite for PSD export.
function pigerAttachVariableType(doc) {
  if (!doc || doc.engineData || !doc.children || typeof btoa !== "function") return false;
  const entries = [], faces = new Map();
  const weights = { Thin: 100, ExtraLight: 200, Light: 300, Regular: 400, Medium: 500,
    SemiBold: 600, Bold: 700, ExtraBold: 800, Black: 900 };
  const alignment = { left: 0, right: 1, center: 2 };
  // Engine strings are UTF-16BE, including the BOM. Escape *bytes* (even in
  // the high half of a code unit). Story lengths count code units plus CR.
  function string(s) {
    let bytes = "(\xfe\xff";
    for (let i = 0; i < s.length; i++) {
      const u = s.charCodeAt(i);
      for (const b of [u >> 8, u & 255]) {
        if (b === 40 || b === 41 || b === 92) bytes += "\\";
        bytes += String.fromCharCode(b);
      }
    }
    return bytes + ")";
  }
  function number(n) {
    if (!Number.isFinite(n) || Math.abs(n) > 1000000) throw Error("Invalid type coordinate");
    const v = Number(n.toFixed(5));
    return Number.isInteger(v) ? v + ".0" : String(v);
  }
  function collect(layers) {
    for (const layer of layers) {
      if (layer.children && !collect(layer.children)) return false;
      if (!layer.text) continue;
      const t = layer.text, value = t.text;
      if (entries.length >= 256 || !Number.isInteger(t.index) || t.index < 0 || t.index >= 256 ||
          typeof value !== "string" || !value.trim() || value.length > 1024 ||
          /[\u0000-\u001f\u2028\u2029]/.test(value) ||
          !/^[^\ud800-\udfff]*(?:[\ud800-\udbff][\udc00-\udfff][^\ud800-\udfff]*)*$/.test(value) ||
          t.orientation !== "horizontal" || t.shapeType !== "box" || t.warp || t.textPath ||
          t.styleRuns?.length !== 1 || t.styleRuns[0].length !== value.length ||
          t.paragraphStyleRuns?.length !== 1 || t.paragraphStyleRuns[0].length !== value.length ||
          t.boxBounds?.length !== 4 || t.boxBounds[0] !== 0 || t.boxBounds[1] !== 0 ||
          !t.boxBounds.every(Number.isFinite) || t.boxBounds[2] < 1 || t.boxBounds[3] < 1) return false;
      const s = t.styleRuns[0].style, f = s.font, color = s.fillColor;
      const justify = alignment[t.paragraphStyle?.justification];
      const named = /^(Inter|NotoSansKR)-([A-Za-z]+)$/.exec(f?.name);
      if (!named || !Number.isInteger(weights[named[2]]) || f.synthetic || f.name !== t.style?.font?.name ||
          !Number.isInteger(justify) || !Number.isFinite(s.fontSize) || s.fontSize <= 0 || s.fontSize > 1296 ||
          (!s.autoLeading && (!Number.isFinite(s.leading) || s.leading <= 0)) ||
          s.fontCaps || s.underline || s.strikethrough || s.fauxBold || s.fauxItalic ||
          !Number.isInteger(s.tracking ?? 0) || Math.abs(s.tracking || 0) > 10000 ||
          !color || ![color.r, color.g, color.b, color.a].every(v => Number.isFinite(v) && v >= 0 && v <= 255))
        return false;
      const inter = named[1] === "Inter";
      if (!faces.has(f.name)) {
        // Inter 4: optical size, weight. Noto Sans KR: weight. Signed 16.16.
        const axes = (inter ? [14, weights[named[2]]] : [weights[named[2]]]).map(v => v * 65536);
        const font = "/0 " + string(f.name) + (inter ? "" : " /1 4") + " /2 1 /4 [ " + axes.join(" ") + " ]";
        faces.set(f.name, { id: faces.size, data: "<< /0 << /99 /CoolTypeFont /0 << " + font + " >> >> >>" });
      }
      let shift = s.baselineShift ?? 0;
      // The first baseline in a horizontal box follows the face's cap height.
      // Only use measured Figma ink for display caps and auto-leading Korean
      // labels. Mixed styles, rotated text, and effects have no such probe.
      const m = t.transform, ink = t.pigerInkCenter;
      const labels = !inter && s.autoLeading && s.fontSize >= 9 && s.fontSize <= 24 &&
        /[\uac00-\ud7a3]/.test(value);
      const caps = inter && s.fontSize >= 24 && /^[A-PR-Z0-9 ]+$/.test(value);
      if ((caps || labels) && Number.isFinite(ink) &&
          m[0] === 1 && m[1] === 0 && m[2] === 0 && m[3] === 1) {
        const capHeight = s.fontSize * (inter ? 1490 / 2048 : .733);
        const delta = m[5] + capHeight / 2 - ink;
        if (Math.abs(delta) < s.fontSize * (caps ? .5 : .25)) shift = Number(delta.toFixed(2));
      }
      entries.push({ t, s, shift, justify, font: faces.get(f.name).id });
    }
    return true;
  }
  const empty = string(""), app = "<< /0 8 /1 1 /2 0 /3 " + string("Photoshop") + " >>";
  function box({ t }) {
    const w = number(t.boxBounds[2]), h = number(t.boxBounds[3]);
    // Four straight Bezier edges, with coincident endpoint handles.
    const path = ["0.0 0.0", w + " 0.0", w + " " + h, "0.0 " + h, "0.0 0.0"]
      .map((p, i) => Array(i === 0 || i === 4 ? 2 : 4).fill(p).join(" ")).join(" ");
    return "<< /0 << /1 << /0 [ " + path + " ] >> /2 << /0 1 /6 [ -2.0 -2.0 ] " +
      "/10 << /0 2 /1 0.0 >> /11 << /4 -2 /18 -2.0 /22 .025 >> >> >> >>";
  }
  function paint({ r, g, b, a }) {
    return "<< /99 /SimplePaint /0 << /0 1 /1 [ " +
      [a, r, g, b].map(v => number(v / 255)).join(" ") + " ] >> >>";
  }
  function story({ t, s, justify, font, shift }) {
    const value = t.text + "\r", end = " >> >> /1 " + value.length + " >> ] >>";
    const run = "<< /0 [ << /0 << /0 << /0 " + empty;
    const para = run + " /5 << /0 " + justify + " /1 0.0 /2 0.0 /3 0.0 /4 0.0 /5 0.0 /7 1.2 /8 0 /9 false " +
      "/10 6 /11 2 /12 2 /13 8 /14 36.0 /17 [ .8 1.0 1.33 ] /18 [ 0.0 0.0 0.0 ] " +
      "/19 [ 1.0 1.0 1.0 ] /21 false /23 true /24 0 /25 0 /29 false >> /6 0" + end;
    const style = run + " /5 0 /6 << /0 " + font + " /1 " + number(s.fontSize) +
      " /2 false /3 false /4 " + !!s.autoLeading + " /5 " + number(s.leading ?? 0) +
      " /6 1.0 /7 1.0 /8 " + (s.tracking ?? 0) + " /9 " + number(shift) +
      " /11 " + (s.autoKerning === false ? 0 : 1) + " /12 0 /13 0 /14 0 /15 0 /16 0 /18 true /19 false " +
      "/35 2 /36 0.0 /37 2 /38 0 /52 false /53 " + paint(s.fillColor) +
      " /54 << /99 /SimplePaint /0 << /0 1 /1 [ 1.0 0.0 0.0 0.0 ] >> >> /56 true /57 false /58 true " +
      "/63 1.0 /68 0 /69 0 /70 1 /71 2 /92 0.0 >>" + end;
    return "<< /0 << /0 " + string(value) + " /5 " + para + " /6 " + style + " >> " +
      "/1 << /4 " + app + " /5 0 /0 [ << /0 " + t.index + " >> ] >> >>";
  }
  function resource(name, props) {
    return "<< /0 [ << /0 << /0 " + string(name) + props + " >> >> ] /1 [ << /0 0 >> ] >>";
  }
  function documentData() {
    const spaceTypes = [" ", "\r", "\t", "\u2029", "\u0003", "\u3000", "\u00ad"]
      .map((v, i) => "<< /0 " + string(v) + " /1 " + string("1605513"[i]) + " >>").join(" ");
    const quotes = ["“", "”", "‘", "’"].map((q, i) => "/" + (i + 1) + " " + string(q)).join(" ");
    const prefs = "<< /0 << /0 2 /1 [ " + spaceTypes + " ] >> /1 0 /2 0 /3 .583 /4 .333 /5 .583 /6 .333 " +
      "/7 .7 /8 true /9 [ << /0 0 " + quotes + " >> ] /15 << /0 " + empty + " >> /16 true /17 0 /19 true >>";
    return " /98 << /0 16 >> /0 << /1 << /0 [ " + Array.from(faces.values(), x => x.data).join(" ") + " ] >> " +
      "/2 " + resource("", "") + " /3 " + resource("Photoshop6MojiKumiSet4", " /5 << /0 0 /3 2 >>") +
      " /4 " + resource("None", " /5 << /0 " + empty + " /1 " + empty + " /2 " + empty + " /3 " + empty + " /4 0 >>") +
      " /5 " + resource("Normal RGB", " /6 << /0 0 >>") +
      " /9 " + resource("kPredefinedNumericListStyleTag", " /6 1 /9 " + empty) +
      " /6 " + resource("Normal RGB", " /5 << /0 0 >>") +
      " /8 << /0 [ " + entries.map(box).join(" ") + " ] >> >> /1 << /4 " + app + " /0 " + prefs +
      " /1 [ " + entries.map(story).join(" ") + " ] /2 << /0 0 >> /3 << /0 0 >> >>";
  }
  try {
    if (!collect(doc.children) || !entries.length) return false;
    entries.sort((a, b) => a.t.index - b.t.index);
    if (!entries.every(({ t }, i) => t.index === i)) return false;
    const data = btoa(documentData());
    // Commit only after every story and resource has been validated and encoded.
    for (const { t, s, shift } of entries) {
      for (const style of [s, t.style]) {
        style.font.type = 1;
        if (shift || style.baselineShift != null) style.baselineShift = shift;
      }
    }
    doc.engineData = data;
    return true;
  } catch (_) {
    return false;
  }
}
