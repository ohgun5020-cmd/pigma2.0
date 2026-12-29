// Lives in the exporter's closure. The host posts "finished" immediately
// after the last payload. Only the serial assembly queue knows when the PSD
// bytes really exist. Keep both panels on that clock and never pass bytes
// or source objects to the progress view.
function pigerProgress(phase, message) {
  const { rootIndex, rootCount, rootName, current, total, layerName } = message;
  document.dispatchEvent(new CustomEvent("piger:export-stage", {
    detail: { phase, rootIndex, rootCount, rootName, current, total, layerName },
  }));
}

// A stop can arrive while the ZIP writer awaits its final chunk, after the
// producer has already closed. Don't attach a URL or count that as delivery.
function pigerCancelSave() {
  return KS({ type: "export-error", cancelled: true, message: L("PSD 만들기를 취소했습니다.") });
}

async function pigerDispatchExport(message) {
  switch (message.type) {
    case "export-bundle-started":
      pigerProgress("pgAnalyzing", message);
      break;
    case "export-started":
    case "export-progress":
      if (!D.busy || D.exportAssemblyFailed || D.exportCancelRequested) return;
      pigerProgress("pgAnalyzing", message);
      break;
    case "export-root-ready": {
      if (!D.busy || D.exportAssemblyFailed) {
        s1(message.payload, false);
        return;
      }
      if (D.exportCancelRequested) {
        // The producer may already have finished. Its queued finished/error
        // event owns cancellation and rollback, never a partial ZIP.
        s1(message.payload, false);
        return;
      }
      pigerProgress("pgWriting", message);
      if (message.allowNextRoot && yn && message.rootIndex === yn.builtFiles.length + 1 &&
          message.rootCount === yn.rootCount && message.rootIndex < yn.rootCount) {
        // The next request is sent only when this job reaches the front of
        // the queue. The next payload therefore cannot request a third one.
        message.pigerRequestedNext = true;
        qn({ type: "request-next-export-root" });
      }
      break;
    }
    case "export-ready":
      pigerProgress("pgWriting", message);
      break;
    case "export-finished":
      if (!D.busy && !D.exportAssemblyFailed) return;
      if (D.busy && !D.exportCancelRequested && !D.exportAssemblyFailed) {
        if (!yn || yn.builtFiles.length !== message.rootCount) {
          throw new Error(L("브라우저 UI에서 PSD 조립에 실패했습니다."));
        }
        pigerProgress("pgSaving", message);
        // Give the panel one paint opportunity before synchronous ZIP/Blob
        // work. Hidden plugin frames do not have a reliable animation clock.
        if (!document.hidden) await new Promise(resolve => {
          const limit = setTimeout(resolve, 48);
          requestAnimationFrame(() => { clearTimeout(limit); resolve(); });
        });
      }
      break;
    case "export-error":
      pigerProgress(null, message);
      break;
  }
  return KS(message);
}

// Piggyback on the writer's WeakMap of PNG decode promises. The layer
// builder still runs in the original order (text indices, masks and SVGs).
// A group boundary or a large image stops lookahead. Never warm a whole file.
function pigerWarmLayerPreviews(list, start) {
  if (D.exportCancelRequested || list.length < 4) return;
  let budget = 1572864;
  for (let i = start; i < Math.min(list.length, start + 4); i++) {
    const node = list[i];
    if (!node || !["bitmap", "text", "vector"].includes(node.kind)) break;
    const png = node.pngBytes;
    if (!png || png.byteLength < 24 || png[0] !== 137 || png[1] !== 80) break;
    const header = new DataView(png.buffer, png.byteOffset, 24);
    const area = header.getUint32(16) * header.getUint32(20);
    if (!area || area > 524288 || area > budget) break;
    budget -= area;
    // Xn deletes failed reads; the normal path will retry or report them.
    if (!ou.has(png)) Xn(png).catch(() => {});
  }
}
