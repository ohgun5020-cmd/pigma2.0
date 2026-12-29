// The packaged runtime is a set of separate tool closures. The settings
// dispatcher records the effective language whenever it sends preferences.
// Keep the original host method, message options and return value intact.
var pigerUiLocale;
var pigerPtNotifications;
function pigerNotify(message, options) {
  if (pigerUiLocale === "pt-BR" && typeof message === "string") {
    if (!pigerPtNotifications) {
      pigerPtNotifications = createPigerPortuguese(pigerPortugueseNotifications());
    }
    message = pigerPtNotifications.lookup(message) || message;
  }
  return figma.notify(message, options);
}
