// Packing List (2026-11-28, RealSim request): pure helpers, no Firebase
// imports, so they're unit-tested with `node --test functions/packingList.test.mjs`.
// Scope: project doc claude/atlas-packing-list-scope.md.
//
// A Major event can carry
//   packingList: { version, sections: [{ id, title, items: [{ id, label, required, qty?, note? }] }] }
// Players tick items per person in events/{eventId}/packing/{uid}:
//   { uid, attendees: { self: { [itemId]: true }, [dependentId]: {...} }, listVersion, updatedAt }
// Item ids are stable, so ticks survive edits; ticks for removed items are
// simply ignored. Per person only: every attendee gets the whole list.
//
// SAME FILE lives at atlas-players-app/src/lib/packingList.js and
// atlas-major/src/lib/packingList.js — keep all three identical.

export const PACKING_LIMITS = { sections: 30, items: 200, label: 120, qty: 40, note: 300, title: 60 };

function clean(s, max) {
  return String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

export function newPackingId() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

// A tidy, bounded copy: blank items dropped, empty sections dropped, ids kept
// (or minted). Returns null when nothing is left.
export function normalizePackingList(raw) {
  const sections = [];
  let itemCount = 0;
  const seen = new Set();
  const idOf = (id) => {
    let v = typeof id === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(id) ? id : newPackingId();
    while (seen.has(v)) v = newPackingId();
    seen.add(v);
    return v;
  };
  for (const s of Array.isArray(raw?.sections) ? raw.sections : []) {
    if (sections.length >= PACKING_LIMITS.sections) break;
    const items = [];
    for (const it of Array.isArray(s?.items) ? s.items : []) {
      if (itemCount >= PACKING_LIMITS.items) break;
      const label = clean(it?.label, PACKING_LIMITS.label);
      if (!label) continue;
      const item = { id: idOf(it.id), label, required: it.required === true };
      const qty = clean(it.qty, PACKING_LIMITS.qty);
      const note = clean(it.note, PACKING_LIMITS.note);
      if (qty) item.qty = qty;
      if (note) item.note = note;
      items.push(item);
      itemCount += 1;
    }
    if (items.length === 0) continue;
    sections.push({ id: idOf(s.id), title: clean(s.title, PACKING_LIMITS.title), items });
  }
  return sections.length ? { sections } : null;
}

// Paste import: one item per line. A line ending in ":" (or starting with
// "#") starts a new section. Leading bullets/numbers are stripped. A
// trailing "*" or "(required)" marks the item required; "(optional)" is
// dropped. Quantities aren't guessed — the organizer adds them after.
export function parsePackingText(text) {
  const sections = [];
  let current = null;
  for (const rawLine of String(text || "").split(/\r?\n/)) {
    let line = rawLine.trim();
    if (!line) continue;
    if (/^#+\s*/.test(line) || (/:\s*$/.test(line) && !/\*\s*$/.test(line))) {
      const title = line.replace(/^#+\s*/, "").replace(/:\s*$/, "").trim();
      current = { id: newPackingId(), title, items: [] };
      sections.push(current);
      continue;
    }
    line = line.replace(/^(?:[-•*·▪◦]+|\d+[.)]|\[\s?[xX ]?\s?\])\s*/, "");
    let required = false;
    if (/\*\s*$/.test(line)) { required = true; line = line.replace(/\s*\*+\s*$/, ""); }
    if (/\(\s*required\s*\)\s*$/i.test(line)) { required = true; line = line.replace(/\s*\(\s*required\s*\)\s*$/i, ""); }
    line = line.replace(/\s*\(\s*optional\s*\)\s*$/i, "").trim();
    if (!line) continue;
    if (!current) { current = { id: newPackingId(), title: "", items: [] }; sections.push(current); }
    current.items.push({ id: newPackingId(), label: line, required });
  }
  return normalizePackingList({ sections });
}

export function hasPackingList(ev) {
  return Array.isArray(ev?.packingList?.sections) && ev.packingList.sections.some((s) => (s.items || []).length > 0);
}

export function packingItems(list) {
  return (list?.sections || []).flatMap((s) => s.items || []);
}

export function packingCounts(list) {
  const items = packingItems(list);
  const required = items.filter((i) => i.required).length;
  return { required, optional: items.length - required, total: items.length };
}

// One person's progress. ticks: { [itemId]: true }.
export function packingProgress(list, ticks) {
  const t = ticks || {};
  const items = packingItems(list);
  const req = items.filter((i) => i.required);
  const opt = items.filter((i) => !i.required);
  const missingRequired = req.filter((i) => t[i.id] !== true).map((i) => i.id);
  return {
    reqDone: req.length - missingRequired.length,
    reqTotal: req.length,
    optDone: opt.filter((i) => t[i.id] === true).length,
    optTotal: opt.length,
    missingRequired,
  };
}

// Staff Pack List check (2026-12-18 rework): staff tap the REQUIRED items
// they can see on the tarp (green). Missing = required minus green; a
// person passes only when nothing required is missing. Optional items
// aren't part of the check.
export function packCheckOutcome(list, verifiedIds) {
  const seen = new Set((Array.isArray(verifiedIds) ? verifiedIds : []).filter((id) => typeof id === "string"));
  const req = packingItems(list).filter((i) => i.required).map((i) => i.id);
  const verified = req.filter((id) => seen.has(id));
  const missing = req.filter((id) => !seen.has(id));
  return { verified, missing, passed: missing.length === 0 };
}

// The green items to show for a saved check record. Records from before the
// rework have no `verified`: passed = every required item, missing = the
// required items not listed as missing.
export function packCheckGreens(list, record) {
  const req = packingItems(list).filter((i) => i.required).map((i) => i.id);
  if (!record) return [];
  if (Array.isArray(record.verified)) { const v = new Set(record.verified); return req.filter((id) => v.has(id)); }
  if (record.status === "passed") return req;
  if (record.status === "missing") { const m = new Set(record.missing || []); return req.filter((id) => !m.has(id)); }
  return [];
}

// Attendee keys for a booking: "self" when the booker plays, then each child.
export function packingAttendeeKeys(booking, dependentIds = []) {
  const keys = booking?.guardianPlaying === false ? [] : ["self"];
  for (const id of dependentIds) if (typeof id === "string" && id) keys.push(id);
  return keys;
}

// Plain text, required first within each section — for emails.
export function packingListLines(list) {
  const lines = [];
  for (const s of list?.sections || []) {
    const items = [...(s.items || [])].sort((a, b) => (b.required === true) - (a.required === true));
    if (!items.length) continue;
    lines.push({ section: s.title || "", items: items.map((i) => ({ id: i.id, label: i.label, required: !!i.required, qty: i.qty || "", note: i.note || "" })) });
  }
  return lines;
}

// Content equality ignoring ids, so the editor can tell a real change from a
// re-save (and only real changes bump the version / send update emails).
export function packingSignature(list) {
  return JSON.stringify((list?.sections || []).map((s) => [s.title || "", (s.items || []).map((i) => [i.label, !!i.required, i.qty || "", i.note || ""])]));
}
