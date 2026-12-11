/**
 * Palette des graphiques, validée (scripts dataviz : clarté, saturation,
 * daltonisme, contraste sur fond blanc). Le sauge de la marque (#87B5A2) est
 * trop peu saturé pour une marque de données : il reste réservé à l'interface.
 * Module partagé (pas « use client ») : la page serveur doit lire les valeurs.
 */
export const CHART_COLORS = {
  feeds: "#4f86c0",
  sleep: "#8a6bc9",
  wet: "#4f86c0",
  dirty: "#b07d2b",
  mixed: "#8a6bc9",
  growth: "#2a8f68",
} as const;
