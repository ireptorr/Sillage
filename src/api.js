// Point d'entrée unique pour l'API WebExtensions (Chrome, Edge, Firefox).
// Chrome MV3 et Firefox renvoient tous deux des promesses.
globalThis.ext = globalThis.browser ?? globalThis.chrome;
