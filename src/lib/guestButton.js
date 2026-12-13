// "Get tickets" button for an organizer's own website (Phase C, 2026-12-10).
// One inline-styled <a> and no script or external CSS, so it pastes into
// Squarespace code blocks, WordPress, Wix or plain HTML. MIRROR of
// atlas-players-app/functions/guestButton.js (the snippet email) — keep in sync.

export const GUEST_BUTTON_STYLES = {
  blue: { label: "Blue", background: "#1A73E8", color: "#FFFFFF", border: "2px solid #1A73E8" },
  white: { label: "White", background: "#FFFFFF", color: "#002C48", border: "2px solid #002C48" },
  black: { label: "Black", background: "#111111", color: "#FFFFFF", border: "2px solid #111111" },
  navy: { label: "Atlas navy", background: "#002C48", color: "#FFFFFF", border: "2px solid #002C48" },
};
export const GUEST_BUTTON_DEFAULT_TEXT = "Get tickets";
export const GUEST_BUTTON_MAX = 30;

export const guestPageUrl = (eventId) => `https://playerapp.airsoftatlas.app/book/?e=${encodeURIComponent(eventId)}`;

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));

export function cleanButtonText(text) {
  const t = String(text || "").replace(/\s+/g, " ").trim().slice(0, GUEST_BUTTON_MAX);
  return t || GUEST_BUTTON_DEFAULT_TEXT;
}

export function guestButtonHtml({ eventId, style, text }) {
  const s = GUEST_BUTTON_STYLES[style] || GUEST_BUTTON_STYLES.navy;
  const css = `display:inline-block;padding:14px 28px;border-radius:10px;border:${s.border};background:${s.background};color:${s.color};font-family:Helvetica,Arial,sans-serif;font-size:16px;font-weight:700;line-height:1.2;text-decoration:none;`;
  return `<a href="${esc(guestPageUrl(eventId))}" target="_blank" rel="noopener" style="${css}">${esc(cleanButtonText(text))}</a>`;
}
