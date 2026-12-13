// Registration questions (Phase B). MIRROR of atlas-players-app
// functions/registration.js — keep in sync by hand. Here it drives the
// roster's "answers missing" flags; the server is the real check.
//
//
// event.registration (written by the Atlas Major Form step):
//   { emergencyContact: bool, teamAffiliation: bool,
//     sections: [{ id, title, questions: [{ id, type, label, help, required,
//       options?: [{id,label}], tickLabel?, guestOnly?, showIf }] }] }
// showIf: null | { kind:"answer", questionId, optionId }
//               | { kind:"role", roleKeys:[...] } | { kind:"addon", addonId }
//
// One ticket's answers: { [questionId]: value, _emergency: {name, phone,
// relationship}, _pairup: "text" }. Values by type:
//   short/long/email/phone/date: string   dropdown/single: option id
//   multi: [option ids]   agree: true

export const EMERGENCY_KEY = "_emergency";
export const PAIRUP_KEY = "_pairup";
const LIMITS = { short: 500, long: 4000, email: 254, phone: 32, date: 10, pairup: 120, name: 120, relationship: 60 };
const CHOICE = new Set(["dropdown", "single", "multi"]);

export class RegistrationError extends Error {
  constructor(message) {
    super(message);
    this.name = "RegistrationError";
  }
}

function sectionsOf(reg) {
  return Array.isArray(reg?.sections) ? reg.sections : [];
}

function allQuestions(reg) {
  const out = [];
  for (const s of sectionsOf(reg)) for (const q of (Array.isArray(s?.questions) ? s.questions : [])) if (q?.id) out.push(q);
  return out;
}

// Does this registration ask anything that must be answered?
export function registrationHasRequired(reg) {
  if (!reg || typeof reg !== "object") return false;
  if (reg.emergencyContact === true) return true;
  return allQuestions(reg).some((q) => q.required === true || q.type === "agree");
}

function answeredOption(q, value) {
  if (q.type === "multi") return Array.isArray(value) ? value : [];
  return typeof value === "string" && value ? [value] : [];
}

// Questions showing for one ticket, in order. ctx:
//   roleKeys: the ticket's picked role keys (array or Set)
//   addonIds: the ticket's picked add-on ids (array or Set)
//   answers:  the ticket's answers so far (follow-ups by answer)
//   app:      true in the app (skips guestOnly questions)
// A follow-up hanging off a question that isn't showing doesn't show.
export function visibleQuestions(reg, ctx = {}) {
  const roleKeys = new Set(ctx.roleKeys || []);
  const addonIds = new Set(ctx.addonIds || []);
  const answers = ctx.answers && typeof ctx.answers === "object" ? ctx.answers : {};
  const byId = Object.fromEntries(allQuestions(reg).map((q) => [q.id, q]));
  const memo = {};
  const shows = (q, depth = 0) => {
    if (q.id in memo) return memo[q.id];
    if (depth > 20) return false;
    let ok = true;
    if (ctx.app && q.guestOnly === true) ok = false;
    const c = q.showIf;
    if (ok && c && typeof c === "object") {
      if (c.kind === "role") ok = (c.roleKeys || []).some((k) => roleKeys.has(k));
      else if (c.kind === "addon") ok = addonIds.has(c.addonId);
      else if (c.kind === "answer") {
        const src = byId[c.questionId];
        ok = !!src && src.id !== q.id && shows(src, depth + 1) && answeredOption(src, answers[src.id]).includes(c.optionId);
      }
    }
    memo[q.id] = ok;
    return ok;
  };
  const out = [];
  for (const s of sectionsOf(reg)) {
    for (const q of (Array.isArray(s?.questions) ? s.questions : [])) {
      if (q?.id && shows(q)) out.push({ sectionId: s.id, sectionTitle: s.title || "", question: q });
    }
  }
  return out;
}

const isStr = (v) => typeof v === "string";
const trimTo = (v, n) => String(v).trim().slice(0, n);
const phoneDigits = (v) => {
  let d = String(v || "").replace(/\D/g, "");
  if (d.length === 11 && d[0] === "1") d = d.slice(1);
  return d;
};

// Cleans one value for a question. Returns { value } (undefined = empty) or
// throws RegistrationError for a value that's present but invalid.
function cleanValue(q, raw) {
  if (raw === undefined || raw === null || raw === "" || (Array.isArray(raw) && raw.length === 0)) return { value: undefined };
  const label = q.label || "A question";
  switch (q.type) {
    case "short": case "long": {
      if (!isStr(raw)) throw new RegistrationError(`"${label}" needs a text answer.`);
      const v = trimTo(raw, LIMITS[q.type]);
      return { value: v || undefined };
    }
    case "email": {
      const v = isStr(raw) ? raw.trim().toLowerCase().slice(0, LIMITS.email) : "";
      if (!v) return { value: undefined };
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) throw new RegistrationError(`"${label}" needs a valid email address.`);
      return { value: v };
    }
    case "phone": {
      if (!isStr(raw) || !raw.trim()) return { value: undefined };
      const d = phoneDigits(raw);
      if (d.length !== 10) throw new RegistrationError(`"${label}" needs a 10-digit phone number.`);
      return { value: d };
    }
    case "date": {
      const v = isStr(raw) ? raw.trim() : "";
      if (!v) return { value: undefined };
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new RegistrationError(`"${label}" needs a date.`);
      return { value: v };
    }
    case "dropdown": case "single": {
      if (!isStr(raw) || !(q.options || []).some((o) => o.id === raw)) throw new RegistrationError(`"${label}": pick one of the options.`);
      return { value: raw };
    }
    case "multi": {
      if (!Array.isArray(raw)) throw new RegistrationError(`"${label}": pick from the options.`);
      const ids = new Set((q.options || []).map((o) => o.id));
      const picked = [...new Set(raw.filter((x) => isStr(x)))];
      if (picked.some((x) => !ids.has(x))) throw new RegistrationError(`"${label}": pick from the options.`);
      return { value: picked.length ? picked : undefined };
    }
    case "agree":
      if (raw !== true) return { value: undefined };
      return { value: true };
    default:
      return { value: undefined };
  }
}

function cleanEmergency(raw) {
  const r = raw && typeof raw === "object" ? raw : {};
  const name = isStr(r.name) ? trimTo(r.name, LIMITS.name) : "";
  const relationship = isStr(r.relationship) ? trimTo(r.relationship, LIMITS.relationship) : "";
  const phoneRaw = isStr(r.phone) ? r.phone.trim() : "";
  if (!name && !relationship && !phoneRaw) return undefined;
  const phone = phoneDigits(phoneRaw);
  if (phoneRaw && phone.length !== 10) throw new RegistrationError("Emergency contact needs a 10-digit phone number.");
  return { name, phone, relationship };
}

// Validates one ticket's answers against what's showing for it.
// Returns { answers (cleaned, only showing questions + built-ins),
//           missing: [{ id, label, sectionTitle }] } — missing = required
// questions showing with no answer. Throws RegistrationError on a
// present-but-invalid value. ctx as visibleQuestions (answers = raw).
export function checkTicketAnswers(reg, ctx = {}) {
  const raw = ctx.answers && typeof ctx.answers === "object" && !Array.isArray(ctx.answers) ? ctx.answers : {};
  const out = {};
  const missing = [];
  if (!reg || typeof reg !== "object") return { answers: out, missing };
  // Clean choice answers first so follow-ups are decided on clean values.
  for (const q of allQuestions(reg)) {
    if (CHOICE.has(q.type) && raw[q.id] !== undefined) {
      try { const c = cleanValue(q, raw[q.id]); if (c.value !== undefined) out[q.id] = c.value; } catch { /* re-checked below if visible */ }
    }
  }
  const showing = visibleQuestions(reg, { ...ctx, answers: out });
  const visibleIds = new Set(showing.map((s) => s.question.id));
  for (const id of Object.keys(out)) if (!visibleIds.has(id)) delete out[id];
  for (const { question: q, sectionTitle } of showing) {
    const c = cleanValue(q, raw[q.id]);
    if (c.value === undefined) {
      delete out[q.id];
      if (q.required === true || q.type === "agree") missing.push({ id: q.id, label: q.label || "", sectionTitle });
    } else {
      out[q.id] = c.value;
    }
  }
  if (reg.emergencyContact === true) {
    const e = cleanEmergency(raw[EMERGENCY_KEY]);
    if (e) out[EMERGENCY_KEY] = e;
    if (!e || !e.name || !e.phone || !e.relationship) missing.push({ id: EMERGENCY_KEY, label: "Emergency contact", sectionTitle: "" });
  }
  if (reg.teamAffiliation === true && isStr(raw[PAIRUP_KEY])) {
    const v = trimTo(raw[PAIRUP_KEY], LIMITS.pairup);
    if (v) out[PAIRUP_KEY] = v;
  }
  return { answers: out, missing };
}

// Edits after booking (B3): must-ticks that were ticked stay ticked.
export function keepAgreements(reg, previous, next) {
  const out = { ...(next || {}) };
  for (const q of allQuestions(reg)) {
    if (q.type === "agree" && previous?.[q.id] === true) out[q.id] = true;
  }
  return out;
}
