// The signed-in profile owns this preference. Only the old 2.9.13 choice
// and unconfirmed writes use clientStorage. Neither can grant admin access.
function createAccountView(send) {
  const legacy = new Set(), pending = new Map();
  let current = null;
  function viewScope(user) {
    const identity = String(user?.email || user?.id || "").trim().toLowerCase();
    if (!identity) return "";
    const value = identity + "|" + (user.createdAt || user.id || "");
    let hash = 2166136261;
    for (let i = 0; i < value.length; i++) hash = Math.imul(hash ^ value.charCodeAt(i), 16777619);
    return (hash >>> 0).toString(16).padStart(8, "0");
  }
  function init({ customerViews, pendingViews }) {
    if (Array.isArray(customerViews)) for (const key of customerViews) legacy.add(key);
    if (Array.isArray(pendingViews)) for (const entry of pendingViews) pending.set(entry.scope, entry);
  }
  function valid(view) {
    return view && Number.isSafeInteger(view.revision) && (view.revision === 0
      ? view.mode === null : view.revision > 0 && ["admin", "customer"].includes(view.mode));
  }
  function local(scope, customer) {
    if (customer) legacy.add(scope);
    else legacy.delete(scope);
    send({ type: "piger-admin-view", scope, customer, locale: pbLocales[localeIndex] });
  }
  function retry({ scope, customer }, revision) {
    if (revision === null) pending.delete(scope);
    else pending.set(scope, { scope, customer, revision });
    send({ type: "piger-view-pending", scope, customer, revision, locale: pbLocales[localeIndex] });
  }
  function save(view, customer, ifRevision) {
    view.customer = customer;
    view.synced = false;
    const choice = ++view.sequence;
    retry(view, view.revision);
    // Serialize quick toggles. Only the last selection can clear the retry or
    // change the visible layout. An old login never updates the new account.
    const run = async () => {
      if (choice !== view.sequence || current !== view) return;
      try {
        const result = await view.write(customer ? "customer" : "admin", ifRevision);
        if (!result?.ok || typeof result.saved !== "boolean" || !valid(result.view) || !result.view.revision)
          throw new Error("Invalid view response");
        view.revision = result.view.revision;
        if (current !== view) return;
        if (choice !== view.sequence) {
          retry(view, view.revision);
          return;
        }
        // An import or offline retry can lose a race with a newer device.
        view.customer = result.view.mode === "customer";
        view.synced = true;
        retry(view, null);
        if (legacy.has(view.scope)) local(view.scope, false);
        schedule();
      } catch (_) {
        if (current === view && choice === view.sequence)
          send({ type: "piger-view-deferred", locale: pbLocales[localeIndex] });
      }
    };
    view.tail = view.tail ? view.tail.then(run) : run();
  }
  function resolve(user, allowed) {
    const scope = allowed && viewScope(user);
    if (!scope) {
      current = null;
      return false;
    }
    const remote = user.pluginView;
    const write = valid(remote) && window.__PIGER_SAVE_PLUGIN_VIEW__;
    // Plan refreshes must not interrupt editing or switch an active export.
    if (current?.scope === scope && (!write || current.write)) {
      if (write) current.write = write;
      return current.customer;
    }
    const view = current = { scope, write, sequence: 0, revision: write ? remote.revision : 0,
      customer: write ? remote.mode === "customer" : legacy.has(scope), synced: !!(write && remote.revision) };
    if (write) {
      const last = pending.get(scope);
      if (last && last.revision === view.revision && (!view.revision || last.customer !== view.customer)) {
        save(view, last.customer, view.revision);
      } else {
        if (last) retry(view, null);
        if (legacy.has(scope)) {
          if (view.revision) local(scope, false);
          else save(view, true, 0);
        }
      }
    }
    return view.customer;
  }
  function choose(user, customer) {
    if (!current || current.scope !== viewScope(user)) return false;
    if (current.write) save(current, customer);
    else {
      current.customer = customer;
      local(current.scope, customer);
    }
    return true;
  }
  return { init, resolve, choose, synced: () => !!current?.synced };
}
