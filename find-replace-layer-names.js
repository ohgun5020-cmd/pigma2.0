;(() => {
  const globalScope = typeof globalThis !== "undefined" ? globalThis : {};
  if (globalScope.__PIGER_FIND_REPLACE_LAYER_NAMES_PATCH__) {
    return;
  }

  const originalOnMessage = figma.ui.onmessage;
  const RESULT_PREVIEW_LIMIT = 200;
  const SCAN_YIELD_INTERVAL = 500;
  const RUNTIME_COPY = {
    ko: {
      alreadyRunning: "\uB808\uC774\uC5B4 \uC774\uB984 \uBCC0\uACBD\uC774 \uC774\uBBF8 \uC9C4\uD589 \uC911\uC785\uB2C8\uB2E4.",
      finding: "\uB808\uC774\uC5B4 \uC774\uB984\uC744 \uCC3E\uB294 \uC911\uC785\uB2C8\uB2E4.",
      replacing: "\uB808\uC774\uC5B4 \uC774\uB984\uC744 \uBC14\uAFB8\uB294 \uC911\uC785\uB2C8\uB2E4.",
      previewingAffix: "\uB808\uC774\uC5B4 \uC774\uB984\uC744 \uD655\uC778\uD558\uB294 \uC911\uC785\uB2C8\uB2E4.",
      applyingAffix: "\uB808\uC774\uC5B4 \uC774\uB984\uC5D0 \uBB38\uAD6C\uB97C \uCD94\uAC00\uD558\uB294 \uC911\uC785\uB2C8\uB2E4.",
      previewError: "\uB808\uC774\uC5B4 \uC774\uB984\uC744 \uD655\uC778\uD558\uC9C0 \uBABB\uD588\uC2B5\uB2C8\uB2E4.",
      replaceError: "\uB808\uC774\uC5B4 \uC774\uB984 \uBCC0\uACBD\uC5D0 \uC2E4\uD328\uD588\uC2B5\uB2C8\uB2E4.",
      enterFind: "\uCC3E\uC744 \uB808\uC774\uC5B4 \uC774\uB984\uC744 \uC785\uB825\uD558\uC138\uC694.",
      enterAffix: "\uC55E\uC774\uB098 \uB4A4\uC5D0 \uCD94\uAC00\uD560 \uBB38\uAD6C\uB97C \uC785\uB825\uD558\uC138\uC694.",
      nothingToChange: "\uBCC0\uACBD\uB420 \uB0B4\uC6A9\uC774 \uC5C6\uC2B5\uB2C8\uB2E4.",
      renameBlocked: "\uC774 \uB808\uC774\uC5B4\uB294 \uC774\uB984\uC744 \uBC14\uAFC0 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4.",
      selectFirst: "\uD504\uB808\uC784, \uADF8\uB8F9, \uB808\uC774\uC5B4\uB97C \uBA3C\uC800 \uC120\uD0DD\uD558\uC138\uC694.",
      noLayerNamesToChange: "\uBCC0\uACBD\uD560 \uB808\uC774\uC5B4 \uC774\uB984\uC774 \uC5C6\uC2B5\uB2C8\uB2E4.",
      changed: function (changedCount, skippedCount) {
        let message = "\uB808\uC774\uC5B4 \uC774\uB984 " + changedCount + "\uAC1C \uBCC0\uACBD \uC644\uB8CC";
        if (skippedCount > 0) {
          message += ", " + skippedCount + "\uAC1C \uAC74\uB108\uB700";
        }
        return message;
      },
    },
    en: {
      alreadyRunning: "Layer name replacement is already running.",
      finding: "Finding layer names...",
      replacing: "Replacing layer names...",
      previewingAffix: "Checking layer names...",
      applyingAffix: "Adding text to layer names...",
      previewError: "Could not check layer names.",
      replaceError: "Could not replace layer names.",
      enterFind: "Enter a layer name to find.",
      enterAffix: "Enter prefix or suffix text to add.",
      nothingToChange: "Nothing to change.",
      renameBlocked: "This layer cannot be renamed.",
      selectFirst: "Select a frame, group, or layer first.",
      noLayerNamesToChange: "No layer names to change.",
      changed: function (changedCount, skippedCount) {
        return "Changed " + changedCount + (skippedCount > 0 ? ", skipped " + skippedCount : "");
      },
    },
    es: {
      alreadyRunning: "El reemplazo de nombres de capa ya está en curso.",
      finding: "Buscando nombres de capa...",
      replacing: "Reemplazando nombres de capa...",
      previewingAffix: "Comprobando nombres de capa...",
      applyingAffix: "Agregando texto a los nombres de capa...",
      previewError: "No se pudieron comprobar los nombres de capa.",
      replaceError: "No se pudieron reemplazar los nombres de capa.",
      enterFind: "Introduce un nombre de capa para buscar.",
      enterAffix: "Introduce texto de prefijo o sufijo para agregar.",
      nothingToChange: "No hay nada que cambiar.",
      renameBlocked: "No se puede cambiar el nombre de esta capa.",
      selectFirst: "Selecciona primero un marco, grupo o capa.",
      noLayerNamesToChange: "No hay nombres de capa para cambiar.",
      changed: function (changedCount, skippedCount) {
        return "Se cambiaron " + changedCount + (skippedCount > 0 ? ", se omitieron " + skippedCount : "");
      },
    },
    ja: {
      alreadyRunning: "\u30EC\u30A4\u30E4\u30FC\u540D\u306E\u7F6E\u63DB\u306F\u3059\u3067\u306B\u5B9F\u884C\u4E2D\u3067\u3059\u3002",
      finding: "\u30EC\u30A4\u30E4\u30FC\u540D\u3092\u691C\u7D22\u4E2D...",
      replacing: "\u30EC\u30A4\u30E4\u30FC\u540D\u3092\u7F6E\u63DB\u4E2D...",
      previewingAffix: "\u30EC\u30A4\u30E4\u30FC\u540D\u3092\u78BA\u8A8D\u4E2D...",
      applyingAffix: "\u30EC\u30A4\u30E4\u30FC\u540D\u306B\u30C6\u30AD\u30B9\u30C8\u3092\u8FFD\u52A0\u4E2D...",
      previewError: "\u30EC\u30A4\u30E4\u30FC\u540D\u3092\u78BA\u8A8D\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F\u3002",
      replaceError: "\u30EC\u30A4\u30E4\u30FC\u540D\u3092\u7F6E\u63DB\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F\u3002",
      enterFind: "\u691C\u7D22\u3059\u308B\u30EC\u30A4\u30E4\u30FC\u540D\u3092\u5165\u529B\u3057\u3066\u304F\u3060\u3055\u3044\u3002",
      enterAffix: "\u524D\u307E\u305F\u306F\u5F8C\u308D\u306B\u8FFD\u52A0\u3059\u308B\u30C6\u30AD\u30B9\u30C8\u3092\u5165\u529B\u3057\u3066\u304F\u3060\u3055\u3044\u3002",
      nothingToChange: "\u5909\u66F4\u3059\u308B\u5185\u5BB9\u304C\u3042\u308A\u307E\u305B\u3093\u3002",
      renameBlocked: "\u3053\u306E\u30EC\u30A4\u30E4\u30FC\u306E\u540D\u524D\u306F\u5909\u66F4\u3067\u304D\u307E\u305B\u3093\u3002",
      selectFirst:
        "\u5148\u306B\u30D5\u30EC\u30FC\u30E0\u3001\u30B0\u30EB\u30FC\u30D7\u3001\u307E\u305F\u306F\u30EC\u30A4\u30E4\u30FC\u3092\u9078\u629E\u3057\u3066\u304F\u3060\u3055\u3044\u3002",
      noLayerNamesToChange: "\u5909\u66F4\u3059\u308B\u30EC\u30A4\u30E4\u30FC\u540D\u304C\u3042\u308A\u307E\u305B\u3093\u3002",
      changed: function (changedCount, skippedCount) {
        return changedCount + "\u4EF6\u5909\u66F4\u3057\u307E\u3057\u305F" + (skippedCount > 0 ? "\u3001" + skippedCount + "\u4EF6\u30B9\u30AD\u30C3\u30D7" : "");
      },
    },
    "pt-BR": {
      alreadyRunning: "Já há uma alteração de nomes em andamento.",
      finding: "Buscando camadas…",
      replacing: "Renomeando camadas…",
      previewingAffix: "Conferindo nomes…",
      applyingAffix: "Adicionando texto aos nomes…",
      previewError: "Não foi possível conferir os nomes.",
      replaceError: "Não foi possível renomear as camadas.",
      enterFind: "Digite o nome que deseja buscar.",
      enterAffix: "Digite um prefixo ou sufixo.",
      nothingToChange: "Nenhuma alteração.",
      renameBlocked: "Não é possível renomear esta camada.",
      selectFirst: "Selecione um quadro, grupo ou camada.",
      noLayerNamesToChange: "Não há nomes para alterar.",
      changed: function (changedCount, skippedCount) {
        return "Camadas renomeadas: " + changedCount + (skippedCount > 0 ? " · Ignoradas: " + skippedCount : "");
      },
    },
    "zh-CN": {
      alreadyRunning: "\u56FE\u5C42\u540D\u79F0\u66FF\u6362\u5DF2\u5728\u8FDB\u884C\u4E2D\u3002",
      finding: "\u6B63\u5728\u67E5\u627E\u56FE\u5C42\u540D\u79F0...",
      replacing: "\u6B63\u5728\u66FF\u6362\u56FE\u5C42\u540D\u79F0...",
      previewingAffix: "\u6B63\u5728\u68C0\u67E5\u56FE\u5C42\u540D\u79F0...",
      applyingAffix: "\u6B63\u5728\u5411\u56FE\u5C42\u540D\u79F0\u6DFB\u52A0\u6587\u672C...",
      previewError: "\u65E0\u6CD5\u68C0\u67E5\u56FE\u5C42\u540D\u79F0\u3002",
      replaceError: "\u65E0\u6CD5\u66FF\u6362\u56FE\u5C42\u540D\u79F0\u3002",
      enterFind: "\u8BF7\u8F93\u5165\u8981\u67E5\u627E\u7684\u56FE\u5C42\u540D\u79F0\u3002",
      enterAffix: "\u8BF7\u8F93\u5165\u8981\u6DFB\u52A0\u7684\u524D\u7F00\u6216\u540E\u7F00\u6587\u672C\u3002",
      nothingToChange: "\u6CA1\u6709\u53EF\u66F4\u6539\u7684\u5185\u5BB9\u3002",
      renameBlocked: "\u65E0\u6CD5\u91CD\u547D\u540D\u6B64\u56FE\u5C42\u3002",
      selectFirst: "\u8BF7\u5148\u9009\u62E9\u6846\u67B6\u3001\u7EC4\u6216\u56FE\u5C42\u3002",
      noLayerNamesToChange: "\u6CA1\u6709\u53EF\u66F4\u6539\u7684\u56FE\u5C42\u540D\u79F0\u3002",
      changed: function (changedCount, skippedCount) {
        return "\u5DF2\u66F4\u6539 " + changedCount + " \u4E2A" + (skippedCount > 0 ? "\uFF0C\u5DF2\u8DF3\u8FC7 " + skippedCount + " \u4E2A" : "");
      },
    },
  };
  let isRunning = false;

  if (typeof originalOnMessage !== "function") {
    return;
  }

  figma.ui.onmessage = async (message) => {
    if (isResizePluginUiMessage(message)) {
      resizePluginUi(message);
      return;
    }

    if (isLayerNameReplaceMessage(message)) {
      if (isRunning) {
        postStatus("running", runtimeText(message, "alreadyRunning"));
        return;
      }

      if (message.type === "request-layer-name-replace-preview") {
        await runLayerNameReplacePreview(message);
      } else {
        await runLayerNameReplace(message);
      }
      return;
    }

    return originalOnMessage(message);
  };

  globalScope.__PIGER_FIND_REPLACE_LAYER_NAMES_PATCH__ = true;

  function isResizePluginUiMessage(message) {
    return !!message && message.type === "resize-plugin-ui";
  }

  function resizePluginUi(message) {
    const width = clampPluginUiSize(message && message.width, 270, 640);
    const height = clampPluginUiSize(message && message.height, 560, 760);
    figma.ui.resize(width, height);
  }

  function clampPluginUiSize(value, min, max) {
    const number = Math.round(Number(value));
    if (!Number.isFinite(number)) {
      return min;
    }
    return Math.max(min, Math.min(max, number));
  }

  function isLayerNameReplaceMessage(message) {
    return (
      !!message &&
      (message.type === "request-layer-name-replace-preview" || message.type === "run-layer-name-replace")
    );
  }

  function normalizeRuntimeLocale(locale) {
    const value = normalizeString(locale).toLowerCase();
    if (!value) {
      return "ko";
    }
    if (/^pt(?:$|[-_])/.test(value)) return "pt-BR";
    if (value === "zh-cn" || value === "zh-hans" || value.indexOf("zh") === 0) {
      return "zh-CN";
    }
    if (value.indexOf("ja") === 0) {
      return "ja";
    }
    if (value.indexOf("es") === 0) {
      return "es";
    }
    if (value.indexOf("en") === 0) {
      return "en";
    }
    return "ko";
  }

  function getRuntimeLocale(source) {
    return normalizeRuntimeLocale(source && source.locale);
  }

  function getRuntimeCopy(source) {
    return RUNTIME_COPY[getRuntimeLocale(source)] || RUNTIME_COPY.ko;
  }

  function runtimeText(source, key) {
    const copy = getRuntimeCopy(source);
    return copy[key] || RUNTIME_COPY.ko[key] || "";
  }

  async function runLayerNameReplacePreview(message) {
    isRunning = true;
    postStatus("running", runtimeText(message, getRuntimeProgressKey(message, "preview")));

    try {
      const options = normalizeSearchOptions(message);
      const collected = await collectMatchingLayerNames(options);
      const result = buildPreviewResult(options, collected);
      figma.ui.postMessage({
        type: "layer-name-replace-preview",
        result,
      });
    } catch (error) {
      const errorMessage = normalizeErrorMessage(
        error,
        runtimeText(message, "previewError")
      );
      figma.ui.postMessage({
        type: "layer-name-replace-preview-error",
        message: errorMessage,
      });
      figma.notify(errorMessage, { error: true, timeout: 2200 });
    } finally {
      isRunning = false;
    }
  }

  async function runLayerNameReplace(message) {
    isRunning = true;
    postStatus("running", runtimeText(message, getRuntimeProgressKey(message, "apply")));

    try {
      const options = normalizeSearchOptions(message);
      const collected = await collectMatchingLayerNames(options);
      const selectedIds = buildSelectedIdLookup(message);
      const result = applyLayerNameReplacement(options, collected.entries, selectedIds);

      if (typeof figma.commitUndo === "function" && result.summary.changedCount > 0) {
        figma.commitUndo();
      }

      figma.ui.postMessage({
        type: "layer-name-replace-result",
        result,
      });
      notifyResult(result);
    } catch (error) {
      const errorMessage = normalizeErrorMessage(
        error,
        runtimeText(message, "replaceError")
      );
      figma.ui.postMessage({
        type: "layer-name-replace-error",
        message: errorMessage,
      });
      figma.notify(errorMessage, { error: true, timeout: 2400 });
    } finally {
      isRunning = false;
    }
  }

  function normalizeSearchOptions(message) {
    const operation = normalizeLayerNameOperation(message && message.operation);
    const query = normalizeString(message && message.query).trim();
    const prefix = normalizeString(message && message.prefix);
    const suffix = normalizeString(message && message.suffix);
    const locale = getRuntimeLocale(message);
    if (operation === "replace" && !query) {
      throw new Error(runtimeText({ locale }, "enterFind"));
    }
    if (operation === "affix" && !prefix && !suffix) {
      throw new Error(runtimeText({ locale }, "enterAffix"));
    }

    return {
      operation,
      query,
      replacement: normalizeString(message && message.replacement),
      prefix,
      suffix,
      scope: message && message.scope === "page" ? "page" : "selection",
      matchCase: !!(message && message.matchCase === true),
      locale,
    };
  }

  function normalizeLayerNameOperation(operation) {
    return operation === "affix" ? "affix" : "replace";
  }

  function getRuntimeProgressKey(message, phase) {
    const operation = normalizeLayerNameOperation(message && message.operation);
    if (operation === "affix") {
      return phase === "preview" ? "previewingAffix" : "applyingAffix";
    }
    return phase === "preview" ? "finding" : "replacing";
  }

  async function collectMatchingLayerNames(options) {
    if (options && options.operation === "affix") {
      return collectOuterLayerNames(options);
    }
    return collectRecursiveLayerNames(options);
  }

  async function collectOuterLayerNames(options) {
    const roots = getTraversalRoots(options);
    const visited = {};
    const entries = [];
    let scannedCount = 0;

    for (let rootIndex = 0; rootIndex < roots.length; rootIndex += 1) {
      const node = roots[rootIndex];
      if (!node || node.removed) {
        continue;
      }

      if (node.id && visited[node.id]) {
        continue;
      }
      if (node.id) {
        visited[node.id] = true;
      }

      scannedCount += 1;
      if (shouldTransformLayerName(node, options)) {
        entries.push(buildLayerNameEntry(node, safeName(node), options));
      }

      if (scannedCount % SCAN_YIELD_INTERVAL === 0) {
        await yieldLayerNameTurn();
      }
    }

    return {
      entries,
      scannedCount,
      rootCount: roots.length,
    };
  }

  async function collectRecursiveLayerNames(options) {
    const roots = getTraversalRoots(options);
    const stack = [];
    const visited = {};
    const entries = [];
    let scannedCount = 0;

    for (let index = roots.length - 1; index >= 0; index -= 1) {
      const root = roots[index];
      stack.push({
        node: root,
        path: safeName(root),
      });
    }

    while (stack.length > 0) {
      const current = stack.pop();
      const node = current && current.node;
      if (!node || node.removed) {
        continue;
      }

      if (node.id && visited[node.id]) {
        continue;
      }
      if (node.id) {
        visited[node.id] = true;
      }

      scannedCount += 1;
      if (shouldTransformLayerName(node, options)) {
        entries.push(buildLayerNameEntry(node, current.path, options));
      }

      if (hasChildren(node)) {
        for (let childIndex = node.children.length - 1; childIndex >= 0; childIndex -= 1) {
          const child = node.children[childIndex];
          stack.push({
            node: child,
            path: current.path + " / " + safeName(child),
          });
        }
      }

      if (scannedCount % SCAN_YIELD_INTERVAL === 0) {
        await yieldLayerNameTurn();
      }
    }

    return {
      entries,
      scannedCount,
      rootCount: roots.length,
    };
  }

  function buildLayerNameEntry(node, path, options) {
    const layerName = readLayerName(node);
    return {
      node,
      nodeId: node.id || "",
      nodeName: layerName,
      nodeType: String(node.type || "UNKNOWN"),
      path,
      previewName: transformLayerName(layerName, options),
    };
  }

  function applyLayerNameReplacement(options, entries, selectedIds) {
    const changed = [];
    const skipped = [];
    const useSelectedIds = selectedIds && selectedIds.count > 0;

    for (let index = 0; index < entries.length; index += 1) {
      const entry = entries[index];
      const node = entry && entry.node;
      if (!node || node.removed) {
        continue;
      }
      if (useSelectedIds && !selectedIds.lookup[node.id]) {
        continue;
      }

      const previousName = readLayerName(node);
      const nextName = transformLayerName(previousName, options);
      if (previousName === nextName) {
        skipped.push(buildSkippedEntry(entry, runtimeText(options, "nothingToChange")));
        continue;
      }

      try {
        node.name = nextName;
        changed.push({
          nodeId: entry.nodeId,
          nodeName: previousName,
          nodeType: entry.nodeType,
          path: entry.path,
          newName: nextName,
        });
      } catch (error) {
        skipped.push(buildSkippedEntry(entry, normalizeErrorMessage(error, runtimeText(options, "renameBlocked"))));
      }
    }

    return {
      processedAt: new Date().toISOString(),
      summary: {
        scope: options.scope,
        operation: options.operation,
        query: options.query,
        replacement: options.replacement,
        prefix: options.prefix,
        suffix: options.suffix,
        locale: options.locale,
        matchCount: entries.length,
        changedCount: changed.length,
        skippedCount: skipped.length,
      },
      changed: changed.slice(0, RESULT_PREVIEW_LIMIT),
      skipped: skipped.slice(0, RESULT_PREVIEW_LIMIT),
      truncated: changed.length > RESULT_PREVIEW_LIMIT || skipped.length > RESULT_PREVIEW_LIMIT,
    };
  }

  function buildPreviewResult(options, collected) {
    const entries = Array.isArray(collected.entries) ? collected.entries : [];
    const matches = [];
    const limit = Math.min(entries.length, RESULT_PREVIEW_LIMIT);

    for (let index = 0; index < limit; index += 1) {
      const entry = entries[index];
      matches.push({
        nodeId: entry.nodeId,
        nodeName: entry.nodeName,
        nodeType: entry.nodeType,
        path: entry.path,
        previewName: entry.previewName,
      });
    }

    return {
      processedAt: new Date().toISOString(),
      summary: {
        scope: options.scope,
        operation: options.operation,
        query: options.query,
        replacement: options.replacement,
        prefix: options.prefix,
        suffix: options.suffix,
        locale: options.locale,
        rootCount: collected.rootCount || 0,
        scannedCount: collected.scannedCount || 0,
        matchCount: entries.length,
        visibleCount: matches.length,
      },
      matches,
      truncated: entries.length > RESULT_PREVIEW_LIMIT,
    };
  }

  function getTraversalRoots(options) {
    const scope = options && options.scope;
    if (scope === "page") {
      return Array.from(figma.currentPage.children || []);
    }

    const selection = Array.from(figma.currentPage.selection || []);
    if (!selection.length) {
      throw new Error(runtimeText(options, "selectFirst"));
    }

    return selection;
  }

  function buildSelectedIdLookup(message) {
    const nodeIds = message && Array.isArray(message.nodeIds) ? message.nodeIds : [];
    const lookup = {};
    let count = 0;

    for (let index = 0; index < nodeIds.length; index += 1) {
      const id = normalizeString(nodeIds[index]).trim();
      if (!id || lookup[id]) {
        continue;
      }
      lookup[id] = true;
      count += 1;
    }

    return {
      lookup,
      count,
    };
  }

  function isNameMatch(name, query, matchCase) {
    const source = normalizeString(name);
    const search = normalizeString(query);
    if (!source || !search) {
      return false;
    }

    if (matchCase) {
      return source.indexOf(search) >= 0;
    }

    return source.toLowerCase().indexOf(search.toLowerCase()) >= 0;
  }

  function shouldTransformLayerName(node, options) {
    const source = readLayerName(node);
    if (options && options.operation === "affix") {
      return true;
    }
    return isNameMatch(source, options && options.query, options && options.matchCase);
  }

  function transformLayerName(name, options) {
    const source = normalizeString(name);
    if (options && options.operation === "affix") {
      return normalizeString(options.prefix) + source + normalizeString(options.suffix);
    }
    return replaceLayerName(source, options && options.query, options && options.replacement, options && options.matchCase);
  }

  function replaceLayerName(name, query, replacement, matchCase) {
    const source = normalizeString(name);
    const replacementText = normalizeString(replacement);
    if (!query) {
      return source;
    }

    if (matchCase) {
      return source.split(query).join(replacementText);
    }

    const lowerSource = source.toLowerCase();
    const lowerQuery = query.toLowerCase();
    let result = "";
    let cursor = 0;
    let foundIndex = lowerSource.indexOf(lowerQuery, cursor);

    while (foundIndex >= 0) {
      result += source.slice(cursor, foundIndex) + replacementText;
      cursor = foundIndex + query.length;
      foundIndex = lowerSource.indexOf(lowerQuery, cursor);
    }

    return result + source.slice(cursor);
  }

  function buildSkippedEntry(entry, reason) {
    return {
      nodeId: entry.nodeId,
      nodeName: entry.nodeName,
      nodeType: entry.nodeType,
      path: entry.path,
      reason,
    };
  }

  function notifyResult(result) {
    const summary = result && result.summary ? result.summary : {};
    const changedCount = summary.changedCount || 0;
    const skippedCount = summary.skippedCount || 0;
    const localeSource = { locale: summary.locale };

    if (changedCount === 0) {
      figma.notify(runtimeText(localeSource, "noLayerNamesToChange"), { timeout: 1800 });
      return;
    }

    const copy = getRuntimeCopy(localeSource);
    const message =
      copy && typeof copy.changed === "function" ? copy.changed(changedCount, skippedCount) : RUNTIME_COPY.ko.changed(changedCount, skippedCount);
    figma.notify(message, { timeout: 2200 });
  }

  function postStatus(status, message) {
    figma.ui.postMessage({
      type: "layer-name-replace-status",
      status,
      message,
    });
  }

  function yieldLayerNameTurn() {
    return new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
  }

  function hasChildren(node) {
    return !!node && "children" in node && Array.isArray(node.children) && node.children.length > 0;
  }

  function safeName(node) {
    if (node && typeof node.name === "string" && node.name.trim()) {
      return node.name.trim();
    }

    if (node && typeof node.type === "string" && node.type.trim()) {
      return node.type.trim();
    }

    return "Unnamed";
  }

  function readLayerName(node) {
    if (node && typeof node.name === "string") {
      return node.name;
    }

    return safeName(node);
  }

  function normalizeString(value) {
    if (value === undefined || value === null) {
      return "";
    }
    return String(value);
  }

  function normalizeErrorMessage(error, fallback) {
    if (error && typeof error === "object" && typeof error.message === "string" && error.message.trim()) {
      return error.message.trim();
    }

    if (typeof error === "string" && error.trim()) {
      return error.trim();
    }

    return fallback;
  }
})();
