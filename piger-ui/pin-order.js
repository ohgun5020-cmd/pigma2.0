// The mini view lists recent pins first. Only permute its current visible
// slots so that a partial row never drops older or administrator-only tools.
document.addEventListener("piger:reorder-pins", event => {
  if (!document.documentElement.hasAttribute("data-piger-customer")) return;
  const { ids, from, to } = event.detail || {};
  if (!Array.isArray(ids) || ids.length > pinnedIds.length ||
      !Number.isInteger(from) || !Number.isInteger(to) || from === to ||
      Math.min(from, to) < 0 || Math.max(from, to) >= ids.length) return;
  const visible = new Set(ids);
  const slots = [];
  for (let i = pinnedIds.length - 1; i >= 0; --i) {
    if (visible.has(pinnedIds[i])) slots.push(i);
  }
  if (slots.length !== ids.length || slots.some((slot, i) => pinnedIds[slot] !== ids[i])) return;
  const next = ids.slice();
  next.splice(to, 0, next.splice(from, 1)[0]);
  slots.forEach((slot, i) => { pinnedIds[slot] = next[i]; });
  applyPinnedIdsChange();
});
