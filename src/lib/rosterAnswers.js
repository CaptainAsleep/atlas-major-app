// Registration answers on the roster (Phase B3, 2026-12-09). Mirrors the
// player app's src/lib/ticketCheckout.js "after booking" helpers and
// functions/answers.js — keep in sync by hand.
import { checkTicketAnswers, visibleQuestions, EMERGENCY_KEY, PAIRUP_KEY } from "./registration.js";

export const SELF_KEY = "self";

// Ticket keys on a booking: per-ticket bookings list them in attendeePicks;
// older bookings are the booker (unless child-only) plus child profile ids.
export function bookingTicketKeys(booking, dependentIds = []) {
  if (Array.isArray(booking?.attendeePicks) && booking.attendeePicks.length > 0) {
    return booking.attendeePicks.map((p) => p?.key).filter((k) => typeof k === "string" && k);
  }
  const keys = booking?.guardianPlaying === false ? [] : [SELF_KEY];
  for (const id of dependentIds || []) if (typeof id === "string" && id && !keys.includes(id)) keys.push(id);
  return keys;
}

export function ticketPick(booking, key) {
  return Array.isArray(booking?.attendeePicks) ? booking.attendeePicks.find((p) => p?.key === key) || null : null;
}

// Selection snapshots ({groupId, choiceId, choiceLabel, ...}) for one ticket.
export function ticketSelections(booking, key) {
  const pick = ticketPick(booking, key);
  const sel = pick ? pick.selections : booking?.selections;
  return Array.isArray(sel) ? sel : [];
}

export function ticketAddons(booking, key) {
  const pick = ticketPick(booking, key);
  const list = pick ? pick.addons : booking?.selectedRentals;
  return Array.isArray(list) ? list : [];
}

export function ticketCtx(booking, key, groups) {
  const roleKeys = [];
  for (const s of ticketSelections(booking, key)) {
    const g = (groups || []).find((x) => x.id === s?.groupId);
    const c = g?.choices?.find((x) => x.id === s?.choiceId);
    if (g?.kind === "role" && c) roleKeys.push(c.roleKey || c.id);
  }
  return { roleKeys, addonIds: ticketAddons(booking, key).map((a) => a?.id).filter(Boolean) };
}

export function missingForTicket(reg, ctx, answers) {
  if (!reg) return [];
  try {
    return checkTicketAnswers(reg, { ...ctx, answers: answers || {}, app: true }).missing;
  } catch {
    return checkTicketAnswers(reg, { ...ctx, answers: {}, app: true }).missing;
  }
}

// Every question in the form, in order (for CSV columns).
export function allQuestions(reg) {
  const out = [];
  for (const s of Array.isArray(reg?.sections) ? reg.sections : []) for (const q of s.questions || []) if (q?.id) out.push({ ...q, sectionTitle: s.title || "" });
  return out;
}

// An answer as text: option labels, "Yes" for a tick, the text otherwise.
export function answerText(q, value) {
  if (value === undefined || value === null || value === "") return "";
  if (q.type === "agree") return value === true ? "Yes" : "";
  if (q.type === "dropdown" || q.type === "single") return (q.options || []).find((o) => o.id === value)?.label || "";
  if (q.type === "multi") return (Array.isArray(value) ? value : []).map((id) => (q.options || []).find((o) => o.id === id)?.label).filter(Boolean).join(", ");
  if (q.type === "phone") { const d = String(value); return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : d; }
  return String(value);
}

export function emergencyText(v) {
  if (!v || typeof v !== "object") return "";
  const d = String(v.phone || "");
  const phone = d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : d;
  return [v.name, v.relationship && `(${v.relationship})`, phone].filter(Boolean).join(" ");
}

// Questions showing for a saved ticket (to list its answers in order).
export function shownQuestions(reg, ctx, answers) {
  if (!reg) return [];
  return visibleQuestions(reg, { ...ctx, answers: answers || {}, app: true });
}

// Ids of questions that must be answered (required or must-tick), for
// "did the organizer add required questions?" on save.
export function requiredQuestionIds(reg) {
  const ids = allQuestions(reg).filter((q) => q.required === true || q.type === "agree").map((q) => q.id);
  if (reg?.emergencyContact === true) ids.push(EMERGENCY_KEY);
  return ids;
}

export { EMERGENCY_KEY, PAIRUP_KEY };
