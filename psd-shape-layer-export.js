;(() => {
  // PIGER_PSD_SHAPE_LAYER_EXPORT::SOURCE_OF_TRUTH
  // Keeps Photoshop shape-layer export gating outside ui.html. The PSD writer
  // can emit vectorFill/vectorMask layers. The PSD writer converts exported SVG
  // paths into Photoshop vector masks, so affine transforms such as rotation and
  // scale are safe; only degenerate transforms should force bitmap previews.
  // PIGER_PSD_SHAPE_LAYER_EXPORT::MESSAGE_NORMALIZER
  // PIGER_PSD_SHAPE_LAYER_EXPORT::PHOTOSHOP_SHAPE_GATE
  // PIGER_PSD_SHAPE_LAYER_EXPORT::PHOTOSHOP_FIGMA_SHAPE_MAP
  const globalScope = typeof globalThis !== "undefined" ? globalThis : {};
  const PATCH_FLAG = "__PIGER_PSD_SHAPE_LAYER_EXPORT_PATCH__";
  const PHOTOSHOP_SHAPE_KIND_TO_FIGMA_TYPES = Object.freeze({
    rectangle: Object.freeze(["RECTANGLE"]),
    roundedRectangle: Object.freeze(["RECTANGLE"]),
    ellipse: Object.freeze(["ELLIPSE"]),
    polygon: Object.freeze(["POLYGON"]),
    star: Object.freeze(["STAR"]),
    customPath: Object.freeze(["VECTOR", "BOOLEAN_OPERATION", "LINE"])
  });
  const FIGMA_TO_PHOTOSHOP_SHAPE_KIND = buildFigmaToPhotoshopShapeKindMap(
    PHOTOSHOP_SHAPE_KIND_TO_FIGMA_TYPES
  );
  const VECTOR_SHAPE_TYPE_SET = new Set(Object.keys(FIGMA_TO_PHOTOSHOP_SHAPE_KIND));
  const MAX_SHAPE_SCAN_COUNT = 600;
  const TRANSFORM_DETERMINANT_EPSILON = 0.000001;

  if (globalScope[PATCH_FLAG]) {
    return;
  }
  globalScope[PATCH_FLAG] = true;

  // Figma pads the SVG viewport to whole pixels. Its paths already use the
  // original scale. Scaling that padded box down to the rounded PNG size
  // shrinks fine strokes and displaces rotated shapes when Photoshop redraws.
  globalScope.pigerVectorViewport = (svg, bounds, root) => {
    if (!bounds || !root || !(bounds.width > 0 && bounds.height > 0)) return null;
    const header = /^\s*<svg\b[^>]*>/i.exec(svg.slice(0, 2048));
    const box = header && /\bviewBox\s*=\s*["']\s*0\s+0\s+(\d+)\s+(\d+)\s*["']/.exec(header[0]);
    if (!box) return null;
    const width = Number(box[1]), height = Number(box[2]);
    const x = bounds.x - root.x, y = bounds.y - root.y;
    // Keep the old alignment for custom viewBoxes, effects and padded crops.
    if (![x, y, width, height, bounds.width, bounds.height].every(Number.isFinite) ||
        width < 1 || height < 1 || width < bounds.width - 0.001 || height < bounds.height - 0.001 ||
        width - bounds.width >= 1.001 || height - bounds.height >= 1.001) return null;
    return { x, y, width, height };
  };

  const originalOnMessage = figma.ui.onmessage;

  if (typeof originalOnMessage !== "function") {
    return;
  }

  figma.ui.onmessage = async message => {
    if (message && message.type === "request-export") {
      return originalOnMessage(normalizeShapeLayerExportMessage(message));
    }

    return originalOnMessage(message);
  };

  function normalizeShapeLayerExportMessage(message) {
    if (!message || typeof message !== "object") {
      return message;
    }

    const scan = scanCurrentSelectionForShapeCandidates();

    if (shouldForceBitmapVectorPreview(scan)) {
      return withBitmapVectorPreview(message, true);
    }

    if (!shouldAllowPhotoshopShapeLayers(message, scan)) {
      return message;
    }

    return withBitmapVectorPreview(message, false);
  }

  function shouldForceBitmapVectorPreview(scan) {
    return !!scan && (scan.foundUnsupported || scan.exhausted);
  }

  function withBitmapVectorPreview(message, forceBitmapVectorPreview) {
    return Object.assign({}, message, {
      developerExportExperiments: Object.assign({}, message.developerExportExperiments, {
        forceBitmapVectorPreview
      })
    });
  }

  function shouldAllowPhotoshopShapeLayers(message, scan = null) {
    if (!message || !message.developerExportExperiments) {
      return false;
    }

    if (message.developerExportExperiments.forceBitmapVectorPreview !== true) {
      return false;
    }

    const result = scan || scanCurrentSelectionForShapeCandidates();
    return result.foundSupported && !result.foundUnsupported && !result.exhausted;
  }

  function scanCurrentSelectionForShapeCandidates() {
    const selection = figma.currentPage && Array.isArray(figma.currentPage.selection)
      ? figma.currentPage.selection
      : [];
    const scan = createShapeCandidateScanState();

    for (const node of selection) {
      visitShapeCandidate(node, scan);
      if (scan.foundUnsupported || scan.exhausted) {
        break;
      }
    }

    return scan;
  }

  function containsPhotoshopShapeCandidate(root) {
    const state = createShapeCandidateScanState();
    visitShapeCandidate(root, state);
    return state.foundSupported && !state.foundUnsupported && !state.exhausted;
  }

  function createShapeCandidateScanState() {
    return {
      count: 0,
      exhausted: false,
      foundSupported: false,
      foundUnsupported: false
    };
  }

  function visitShapeCandidate(node, state) {
    if (!node || state.foundUnsupported || state.exhausted) {
      return;
    }

    if (state.count >= MAX_SHAPE_SCAN_COUNT) {
      state.exhausted = true;
      return;
    }

    state.count += 1;

    if (isSimplePhotoshopShapeCandidate(node)) {
      if (isPhotoshopShapeTransformSafe(node)) {
        state.foundSupported = true;
      } else {
        state.foundUnsupported = true;
      }
      return;
    }

    if (!("children" in node) || !node.children) {
      return;
    }

    for (const child of node.children) {
      visitShapeCandidate(child, state);
      if (state.foundUnsupported || state.exhausted) {
        return;
      }
    }
  }

  function isSimplePhotoshopShapeCandidate(node) {
    if (!getPhotoshopShapeKindForFigmaType(node && node.type)) {
      return false;
    }

    if (node.visible === false || node.isMask === true) {
      return false;
    }

    if (!("exportAsync" in node) || typeof node.exportAsync !== "function") {
      return false;
    }

    if (hasVisibleEffects(node.effects)) {
      return false;
    }

    return hasExactlyOneVisibleSolidFill(node.fills) || hasExactlyOneSupportedVisibleStroke(node);
  }

  function isPhotoshopShapeTransformSafe(node) {
    const transform = Array.isArray(node && node.absoluteTransform)
      ? node.absoluteTransform
      : Array.isArray(node && node.relativeTransform)
        ? node.relativeTransform
        : null;

    return isFiniteAffineTransform(transform);
  }

  function isFiniteAffineTransform(transform) {
    if (
      !Array.isArray(transform) ||
      transform.length < 2 ||
      !Array.isArray(transform[0]) ||
      !Array.isArray(transform[1])
    ) {
      return false;
    }

    const xx = Number(transform[0][0]);
    const xy = Number(transform[0][1]);
    const yx = Number(transform[1][0]);
    const yy = Number(transform[1][1]);

    if (![xx, xy, yx, yy].every(Number.isFinite)) {
      return false;
    }

    return Math.abs(xx * yy - xy * yx) > TRANSFORM_DETERMINANT_EPSILON;
  }

  function hasExactlyOneVisibleSolidFill(fills) {
    if (!Array.isArray(fills)) {
      return false;
    }

    const visibleFills = fills.filter(isVisiblePaint);
    return visibleFills.length === 1 && visibleFills[0].type === "SOLID";
  }

  function hasExactlyOneSupportedVisibleStroke(node) {
    if (!node || !Array.isArray(node.strokes)) {
      return false;
    }

    const visibleStrokes = node.strokes.filter(isVisiblePaint);
    if (visibleStrokes.length !== 1 || visibleStrokes[0].type !== "SOLID") {
      return false;
    }

    return hasUniformPositiveStrokeWeight(node) && hasSupportedStrokeCap(node);
  }

  function hasUniformPositiveStrokeWeight(node) {
    if (!node || typeof node.strokeWeight !== "number" || node.strokeWeight <= 0) {
      return false;
    }

    const sideWeights = [
      node.strokeTopWeight,
      node.strokeRightWeight,
      node.strokeBottomWeight,
      node.strokeLeftWeight
    ];

    if (sideWeights.some(value => typeof value !== "number" || !Number.isFinite(value) || value <= 0)) {
      return true;
    }

    return sideWeights.every(value => Math.abs(value - node.strokeWeight) <= 0.01);
  }

  function hasSupportedStrokeCap(node) {
    if (hasEndpointStrokeCap(node)) {
      return false;
    }

    const cap = "strokeCap" in node ? node.strokeCap : "NONE";
    return cap === "NONE" || cap === "ROUND" || cap === "SQUARE";
  }

  function hasEndpointStrokeCap(node) {
    const cap = "strokeCap" in node ? String(node.strokeCap || "NONE") : "NONE";
    return cap !== "NONE" && cap !== "ROUND" && cap !== "SQUARE";
  }

  function hasVisiblePaints(paints) {
    return Array.isArray(paints) && paints.some(isVisiblePaint);
  }

  function isVisiblePaint(paint) {
    return !!paint && paint.visible !== false;
  }

  function hasVisibleEffects(effects) {
    return Array.isArray(effects) && effects.some(effect => effect && effect.visible !== false);
  }

  function buildFigmaToPhotoshopShapeKindMap(mapping) {
    const result = {};

    for (const photoshopKind of Object.keys(mapping)) {
      const figmaTypes = mapping[photoshopKind];

      for (const figmaType of figmaTypes) {
        if (!result[figmaType]) {
          result[figmaType] = photoshopKind;
        }
      }
    }

    return Object.freeze(result);
  }

  function getPhotoshopShapeKindForFigmaType(type) {
    return type ? FIGMA_TO_PHOTOSHOP_SHAPE_KIND[String(type)] || null : null;
  }
})();
