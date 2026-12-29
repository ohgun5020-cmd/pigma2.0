// In the exporter scope. Only small, independent drawing commands may
// overlap. Cloning text, flattening masks or exporting a group can change
// the scene, so each one is a barrier, including between adjacent batches.
function pigerLeafPixels(node, ctx) {
  if (!node || !Re(node) || "children" in node || node.isMask || !node.visible) return 0;
  const effects = node.effects, strokes = node.strokes;
  if ((effects && effects.length) || (strokes && strokes.length) || yt(node)) return 0;
  const fills = node.fills;
  if (!Array.isArray(fills) || fills.length !== 1) return 0;
  const paint = fills[0];
  if (paint.visible === false || (paint.blendMode && paint.blendMode !== "NORMAL")) return 0;
  if (paint.type === "IMAGE") {
    if (paint.opacity != null && paint.opacity !== 1) return 0;
    // Overlap thumbnail renders only if we already have the originals.
    // Never start several unbounded source reads from a batch.
    if (ctx.settings.imageExportMode !== "bitmap-only" &&
        !(globalThis.pigerOriginalImageSource && globalThis.pigerOriginalImageSource(node.id, paint.imageHash))) return 0;
  } else if (paint.type !== "SOLID") return 0;
  const bounds = node.absoluteRenderBounds;
  if (!bounds || bounds.width > 4096 || bounds.height > 4096) return 0;
  const pixels = Math.ceil(bounds.width) * Math.ceil(bounds.height);
  return pixels > 0 && pixels <= 1048576 ? pixels : 0;
}

// After sending a root, the UI can have the host read ONE more while it
// assembles this PSD. Keep the usual handshake for memory-heavy documents.
function pigerAllowNextRoot(session, index) {
  const roots = session.roots;
  if (!roots || !roots[index] || !roots[index + 1]) return false;
  let total = 0;
  for (let i = index; i <= index + 1; i++) {
    const root = roots[i], rect = root.documentBounds;
    if (!rect || !root.analysis || root.analysis.containsHeavyEffects ||
        root.analysis.exportNodeCount > 160 || rect.width > 4096 || rect.height > 4096) return false;
    total += rect.width * rect.height;
  }
  return total > 0 && total <= 6291456;
}

async function pigerCollectLayers(entries, ctx, backdrop, grouped) {
  const session = be;
  const result = [];
  const parallel = entries.length > 1 && (ctx.totalLeaves >= 8 || ctx.rootCount > 1);
  const nodeAt = i => grouped ? (entries[i].kind === "node" ? entries[i].node : null) : entries[i];
  const check = () => {
    if (session !== be || pigerExportWasCancelled(session)) throw new Error("PSD export cancelled");
  };
  async function appendOne(item) {
    const layer = grouped ? await Mn(item, ctx, backdrop) : await ct(item, ctx);
    if (layer) result.push(layer);
  }

  for (let first = 0; first < entries.length;) {
    check();
    let last = first, pixels = 0;
    while (parallel && last < entries.length && last - first < 4) {
      const area = pigerLeafPixels(nodeAt(last), ctx);
      if (!area || pixels + area > 2097152) break;
      pixels += area;
      last++;
    }
    if (last - first < 2) {
      await appendOne(entries[first++]);
      continue;
    }

    // All jobs must settle before any fallback can run or a clone can be
    // created. Counters, warnings and PSD stacking order follow the source
    // even when the host resolves its SVG/PNG requests out of order.
    const tasks = [];
    for (let i = first; i < last; i++) {
      const node = nodeAt(i);
      const local = Object.assign({}, ctx, {
        pigerBatch: true, currentLeaf: 0, editableTextCount: 0, preservedGroupCount: 0,
        warnings: new Set(), backgroundDebug: []
      });
      tasks.push(ct(node, local, backdrop).then(
        layer => ({ layer, local }),
        () => null
      ));
    }
    const settled = await Promise.all(tasks);
    check();
    for (let i = first; i < last; i++) {
      const item = settled[i - first];
      if (!item) {
        // Some hosts throttle simultaneous exports. Retry just this entry
        // serially so its normal error handling can still run.
        await appendOne(entries[i]);
        check();
        continue;
      }
      for (const notice of item.local.warnings) ctx.warnings.add(notice);
      ctx.currentLeaf += item.local.currentLeaf;
      ctx.editableTextCount += item.local.editableTextCount;
      ctx.preservedGroupCount += item.local.preservedGroupCount;
      if (item.local.backgroundDebug.length) ctx.backgroundDebug.push(...item.local.backgroundDebug);
      if (item.layer) result.push(item.layer);
    }
    Y(ctx, f(nodeAt(last - 1)));
    first = last;
  }
  check();
  return result;
}
