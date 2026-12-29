import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  Shield, LogOut, ChevronLeft, ChevronRight, Search, Plus, Trash2, Check, Ban,
  ArrowRight, Calendar, MapPin, Copy, FileSignature, Image as ImageIcon, TrendingUp,
  Settings, Users, LayoutDashboard, Pencil, QrCode, X, RotateCcw, ExternalLink, PartyPopper, Ticket, Share2,
  Home, Menu, ScanLine, Sun, Moon, MoreHorizontal, BarChart3, ChevronUp, ChevronDown, Mail, Upload,} from "lucide-react";
import QRCode from "qrcode";
import { useOwnerAuth } from "./hooks/useOwnerAuth";
import { CURRENT_TERMS_VERSION, TERMS_OF_USE, PRIVACY_POLICY, EULA, ORGANIZER_TERMS_VERSION, ORGANIZER_TERMS_OF_USE, ORGANIZER_PRIVACY_POLICY, ORGANIZER_EULA, STAFF_AGREEMENT_VERSION, staffAgreementText, TERMS_CHANGES_2027, ORGANIZER_TERMS_CHANGES_2027 } from "./legalText";
import { useMyStaffGrants, useFieldStaff, acceptStaffAgreement, runAcceptStaffInvites, staffErrorMessage, STAFF_CAP, VISIBLE_STAFF_JOBS, STAFF_JOB_LABELS, DECLINE_NOTE_MAX, cleanPerms, useCrew, inviteCrew, resendCrewInvite, removeCrewMember, cancelCrewInvite, setCrewSettings, useEventAssignments, useAssignmentsForEvents, assignmentOn, saveAssignment, setStaffNotNeeded, useMyAssignments, useEventsByIds, declineAssignment, undoDecline, staffDayOpenClient, staffDayStartedClient, loadPackCheck, savePackCheck, staffAttentionItems } from "./hooks/useStaff";
import { useAllFields, useMyFields, useMyPendingClaims, useFieldActions, useBannedPlayers, useBanActions, useFieldShippingAddress, useShippingAddressActions } from "./hooks/useOwnerFields";
import { useOwnerEvents, useOwnerEventActions, useAfterActionCandidate } from "./hooks/useOwnerEvents";
import { useEventWaivers, useRecentActivity, usePublicCallsigns } from "./hooks/useEventWaivers";
import { useEventBookings, useAttendeeDetails, useEventInterestedCount, useOwnerFinancials, useOwnerReservationStats, checkInFromScan, checkInPlayer, setPaperWaiver } from "./hooks/useEventBookings";
import { useSWUpdate } from "./hooks/useSWUpdate";
import { useVoucherGifts, searchPlayersForGift, giftFreeEntry, dateInputFromToday, endOfLocalDayMs, formatShortDate, giftErrorMessage, GIFT_MONTHLY_CAP } from "./hooks/useVoucherGifts";
import { db, storage, functions, auth } from "./lib/firebase";
import { FIELD_RULE_TYPES, MAX_ACTIVE_FIELD_PATCHES, describeRules, loadFieldCheckins, loadHolders, patchProgressRows, patchDocRef } from "./patchProgress";
import { httpsCallable } from "firebase/functions";
import AnalyticsSuite from "./AnalyticsSuite";
import DeskSections from "./DeskSections";
import { MAJOR_APP } from "./appMode";
import { GUEST_BUTTON_STYLES, GUEST_BUTTON_DEFAULT_TEXT, GUEST_BUTTON_MAX, guestPageUrl, guestButtonHtml, cleanButtonText } from "./lib/guestButton";
import { SELF_KEY, bookingTicketKeys, ticketPick, ticketSelections, ticketAddons, ticketCtx, missingForTicket, allQuestions, answerText, emergencyText, shownQuestions, requiredQuestionIds, EMERGENCY_KEY, PAIRUP_KEY } from "./lib/rosterAnswers";
import { normalizePackingList, parsePackingText, packingCounts, packingSignature, newPackingId, PACKING_LIMITS, hasPackingList, packingProgress, packingAttendeeKeys, packingItems } from "./lib/packingList";
import { collection, deleteDoc, doc, getDocs, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where } from "firebase/firestore";
import { ref, uploadBytes, getDownloadURL, deleteObject } from "firebase/storage";

/* ---------- design tokens — same palette as the player app for immediate
   visual/brand consistency across both, even though this is a separate
   codebase and deployment ---------- */
const PALETTES = {
  // Night: the default Atlas Major look — deep olive-black with brass.
  night: {
    void: "#12110D", panel: "#1C1A14", panelAlt: "#26231A", line: "#353025",
    ash: "#F1EBDD", ashDim: "#B3AB95", ashFaint: "#938B76",
    accent: "#D4AF5A", good: "#5FCF95", alert: "#FF6B5E",
    onAsh: "#12110D", onAccent: "#12110D", onGood: "#12110D", onAlert: "#12110D",
    tint: "rgba(212,175,90,0.18)", tintGood: "rgba(95,207,149,0.16)", tintAlert: "rgba(255,107,94,0.16)",
    scheme: "dark",
  },
  // Daylight: light, high-contrast version for check-in in direct sun.
  day: {
    void: "#F5F1E6", panel: "#FFFFFF", panelAlt: "#EDE7D6", line: "#D0C6AC",
    ash: "#17150F", ashDim: "#45412F", ashFaint: "#5C5644",
    accent: "#7F5F14", good: "#12784A", alert: "#B42318",
    onAsh: "#F5F1E6", onAccent: "#FFFFFF", onGood: "#FFFFFF", onAlert: "#FFFFFF",
    tint: "rgba(127,95,20,0.12)", tintGood: "rgba(18,120,74,0.10)", tintAlert: "rgba(180,35,24,0.10)",
    scheme: "light",
  },
};
// Shared by both palettes.
const PALETTE_COMMON = {
  night: {
    shadowSm: "0 1px 2px rgba(0,0,0,0.35)",
    shadowMd: "0 1px 2px rgba(0,0,0,0.35), 0 10px 24px -14px rgba(0,0,0,0.7)",
    shadowLg: "0 1px 2px rgba(0,0,0,0.4), 0 14px 32px -12px rgba(0,0,0,0.75)",
    shadowNav: "0 -8px 24px -8px rgba(0,0,0,0.6)",
    shadowFloat: "0 18px 40px -12px rgba(0,0,0,0.75)",
  },
  day: {
    shadowSm: "0 1px 2px rgba(17,19,21,0.06)",
    shadowMd: "0 1px 2px rgba(17,19,21,0.06), 0 8px 20px -10px rgba(17,19,21,0.18)",
    shadowLg: "0 1px 2px rgba(17,19,21,0.08), 0 12px 28px -10px rgba(17,19,21,0.22)",
    shadowNav: "0 -8px 24px -8px rgba(17,19,21,0.14)",
    shadowFloat: "0 12px 32px -12px rgba(17,19,21,0.35)",
  },
};
// T is mutated in place by applyPalette() (top of App's render), so every
// screen that reads T.* during render picks up the current mode. Never copy
// T's colors into a module-level constant — it would freeze them.
const T = {
  // One deliberate radius scale.
  rTight: 10, // inputs, small chips
  rCard: 16, // standard cards
  rHero: 20, // feature/hero cards
  rFloat: 24, // floating detached bars (nav / sticky footer)
  rMedia: 14, // images inside cards
  rPill: 999, // pills, segmented controls, toggle chips
  glassBlur: "blur(20px)",
};
function applyPalette(mode) {
  const m = mode === "day" ? "day" : "night";
  Object.assign(T, PALETTES[m], PALETTE_COMMON[m], {
    glassFill: m === "day" ? "rgba(255,255,255,0.94)" : (PALETTES.night.panel === "#1A1D21" ? "rgba(26,29,33,0.94)" : "rgba(28,26,20,0.95)"),
    glassBorder: `1px solid ${PALETTES[m].line}`,
  });
}
applyPalette("night");
// Text color for a filled button/pill in a given tone ("ash" | "accent" | "good" | "alert").
const onTone = (tone) => T["on" + tone.charAt(0).toUpperCase() + tone.slice(1)] || T.onAsh;
const FONTS = `
@import url('https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@500;600&display=swap');
.app-shell-height {
  /* Confirmed real cause: a known WebKit bug (documented on Apple's own
     developer forums) where visiting an external site with its own
     "smart app banner" corrupts window.innerHeight/visualViewport.height
     for the site you return to — even with no banner ever visible there.
     Every previous attempt correctly trusted those values as ground
     truth; the browser itself was the one lying. --real-screen-height
     (set above) is the largest height genuinely observed this session,
     from before the bug had a chance to corrupt anything.
  */
  height: var(--real-screen-height, 100vh);
}
`;
const display = { fontFamily: "'Inter', sans-serif" };
// Condensed display face for page titles, section heads and big numbers.
const cond = { fontFamily: "'Barlow Condensed', sans-serif", letterSpacing: "0.01em" };
const body = { fontFamily: "'Inter', sans-serif" };
const mono = { fontFamily: "'JetBrains Mono', monospace", fontVariantNumeric: "tabular-nums" };
// A getter, so it follows the current palette (see applyPalette).
const flatBg = { get background() { return T.void; } };
// Design tokens handed to the shared AnalyticsSuite.jsx (T is mutated in
// place by applyPalette, so this stays current in daylight mode too).
const ANALYTICS_UI = { T, body, mono, display, cond };

function localDateStr(d = new Date()) {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// Which calendar year "Year in Review" covers right now. During January,
// that's last year — just finished, still fresh. The rest of the year
// it's this year so far, which is what most of the year actually looks
// like and simply becomes the complete year by December — no special
// first-year case needed, and no year picker either. Identical to the
// player app's own version (no shared code between the two apps).
function reviewYear() {
  const now = new Date();
  return now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
}

// The unprompted dashboard banner only shows itself Dec 26 - Jan 31 —
// newsworthy right after the holidays, through most of January. The
// recap itself stays reachable year-round from Settings; this only gates
// the nudge, never access to the screen.
// Year in Review is only offered when the account has at least one live
// (published, not deleted or canceled) event dated in the review year
// (Michael, 2026-12-16). No events, no recap, no banner, no Settings row.
function ownerHasYearInReview(events, year = reviewYear()) {
  const y = String(year);
  return (events || []).some((e) => !e.draft && !e.deleted && !e.canceled && (e.endDate || e.date || "").slice(0, 4) === y);
}

function isReviewWindow() {
  const now = new Date();
  const m = now.getMonth(); // 0-11
  const d = now.getDate();
  return (m === 11 && d >= 26) || (m === 0 && d <= 31);
}

// Classifies every booking as this player's "new" (their earliest-ever
// booking with this owner, across every field they run) or "returning"
// (any booking after that), using the owner's FULL booking history —
// never just the target year — since whether someone's a repeat player
// depends on their whole history with this owner, not just what happened
// this year. A standalone function rather than reusing the Analytics screen's
// inline returningStats logic: that logic already shipped and is
// verified, and duplicating this one small piece of it here avoids any
// risk of touching it. Returns a new array (original order) with each
// booking's isReturning flag attached; the caller filters by year after.
function classifyReturning(allBookings) {
  const byUid = {};
  allBookings.forEach((b) => {
    if (!b.bookedAt?.toDate) return;
    (byUid[b.uid] || (byUid[b.uid] = [])).push(b);
  });
  const returningIds = new Set();
  Object.values(byUid).forEach((list) => {
    const sorted = [...list].sort((a, b) => a.bookedAt.toDate() - b.bookedAt.toDate());
    sorted.forEach((b, i) => { if (i > 0) returningIds.add(b); });
  });
  return allBookings.map((b) => ({ ...b, isReturning: b.bookedAt?.toDate ? returningIds.has(b) : false }));
}

// Haversine formula — straight-line distance in miles between two points.
function distanceMiles(lat1, lng1, lat2, lng2) {
  const R = 3958.8;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// "0", "$0", "0.00" or "free": an add-on that's deliberately free.
function isFreeAddonPrice(str) {
  return /^\s*(\$?\s*0+(\.0+)?|free)\s*$/i.test(str || "");
}
function parsePrice(str) {
  const m = (str || "").match(/[\d.]+/);
  return m ? parseFloat(m[0]) : null;
}
// True when a price string carries no real information — unset,
// whitespace, or just a leftover currency symbol with nothing after it.
// Used to default the "Free event" checkbox for an existing event (one
// saved before that checkbox existed, or from before this field's default
// was fixed, can still have a literal "$" sitting in price) and, on the
// player side (same helper, ported to atlas-players-app/src/App.jsx), to
// show "Free" instead of a bare "$".
function isBlankPriceText(price) {
  return !price || !/[^\s$]/.test(price);
}

// Defensive display formatting — if a price was ever stored as a bare
// number (no $ prefix), show it with one rather than a confusing bare
// digit. Doesn't touch the stored value, just how it renders.
// Purely client-side — no backend needed for something this simple. Builds
// a real CSV string from data already loaded on screen (no extra Firestore
// reads) and triggers a normal browser download via a temporary link.
// Quotes any field containing a comma, quote, or newline, doubling internal
// quotes — the one real escaping rule CSV actually needs to stay valid.
function downloadCsv(filename, headers, rows) {
  const escape = (val) => {
    const s = val == null ? "" : String(val);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [headers.map(escape).join(","), ...rows.map((row) => row.map(escape).join(","))];
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// Builds a player-app deep link to this field's public page and either
// hands it to the native share sheet (mobile) or copies it to the
// clipboard (desktop / no Web Share API) — same pattern the player app's
// own field-detail Share button uses, so behavior is consistent across
// both apps.
async function shareFieldLink(field) {
  if (!field?.id) return "unsupported";
  const url = `https://playerapp.airsoftatlas.app/?field=${field.id}`;
  const title = field.name || "Atlas field";
  const text = field.name ? `${field.name} on Atlas` : "This field on Atlas";
  if (navigator.share) {
    try {
      await navigator.share({ title, text, url });
      return "shared";
    } catch (err) {
      return "cancelled"; // owner backed out of the share sheet — not an error
    }
  }
  if (navigator.clipboard) {
    await navigator.clipboard.writeText(url);
    return "copied";
  }
  return "unsupported";
}

function displayPrice(price) {
  if (isBlankPriceText(price)) return "Free";
  const trimmed = String(price).trim();
  return /^\d/.test(trimmed) ? `$${trimmed}` : trimmed;
}

// Plain relative-time formatting for a Firestore Timestamp (or a real
// Date) — no date library in this project, and this is the only spot
// that's ever needed one. Falls back to a plain date once something is
// more than a week old, where "12d ago" stops being more useful than
// just the date.
function timeAgo(ts) {
  const date = ts?.toDate ? ts.toDate() : ts instanceof Date ? ts : null;
  if (!date) return "";
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: date.getFullYear() === new Date().getFullYear() ? undefined : "numeric" });
}

// Mirrors the exact same real-vs-demo checks FieldFacts uses on the player
// app: amenities, rules, and chrono each independently fall back to
// placeholder content (visibly tagged "DEMO DATA" there) whenever a field
// hasn't provided its own. Used to nudge an owner that players are seeing
// that tag on their profile, not to gate or validate anything.
function fieldHasRealChrono(field) {
  const ch = field?.chrono;
  if (Array.isArray(ch)) return ch.some((item) => item?.value);
  return !!(ch?.aeg || ch?.sniper || ch?.dmr);
}
function fieldCompletenessGaps(field) {
  if (!field) return [];
  return [
    !field.imageUrl && "a banner photo",
    !field.about?.trim() && "a description",
    !(field.amenities?.length > 0) && "amenities",
    !(field.rules?.length > 0) && "field rules",
    !fieldHasRealChrono(field) && "chrono limits",
  ].filter(Boolean);
}

// Same client-side resize used throughout the player app — shrink before
// upload so nobody's waiting on a 12MB phone photo.
// mimeType param added 2026-10-27 (field patch art is PNG, for transparency).
function resizeImageFile(file, maxSize = 800, quality = 0.85, mimeType = "image/jpeg") {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Couldn't read that file."));
    reader.onload = (e) => {
      const img = new Image();
      img.onerror = () => reject(new Error("That doesn't look like a valid image."));
      img.onload = () => {
        let { width, height } = img;
        if (width > height && width > maxSize) {
          height = Math.round((height * maxSize) / width);
          width = maxSize;
        } else if (height >= width && height > maxSize) {
          width = Math.round((width * maxSize) / height);
          height = maxSize;
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        canvas.getContext("2d").drawImage(img, 0, 0, width, height);
        canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Couldn't process that image."))), mimeType, quality);
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

// AO / field maps (2026-12-08, scope: project doc claude/atlas-ao-maps-scope.md).
// Up to MAX_MAPS images, stored as `maps: [{ id, title, path, url }]` on the
// field or event doc. Resized to 3,000px on the long edge: banner size
// (1,200px) makes map labels unreadable once a player zooms in.
// deleteFiles is false for event maps: a duplicated event points at the same
// Storage files, so removing a map from one event must never delete the file
// another event still shows.
const MAX_MAPS = 5;
function MapTitleInput({ value, onCommit, disabled }) {
  const [v, setV] = useState(value);
  useEffect(() => { setV(value); }, [value]);
  return (
    <input
      value={v}
      disabled={disabled}
      maxLength={40}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => { if (v.trim() !== value) onCommit(v.trim()); }}
      placeholder="Title (optional), e.g. Full AO"
      className="flex-1 min-w-0 px-2 py-2 text-[12px] bg-transparent outline-none"
      style={{ ...body, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash }}
    />
  );
}
function MapsEditor({ maps, onChange, folder, label, hint, deleteFiles = false, disabled = false }) {
  const inputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState("");
  const list = Array.isArray(maps) ? maps : [];
  const commit = async (next) => {
    setErr("");
    try {
      await onChange(next);
    } catch {
      setErr("Couldn't save that change — try again.");
    }
  };
  const onPick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !folder) return;
    if (list.length >= MAX_MAPS) { setErr(`Up to ${MAX_MAPS} maps.`); return; }
    setUploading(true);
    setErr("");
    try {
      // Storage rules cap images at 5 MB; step quality/size down if a busy
      // map still comes out too big at full size.
      const LIMIT = 4.8 * 1024 * 1024;
      let blob = await resizeImageFile(file, 3000, 0.85);
      if (blob.size >= LIMIT) blob = await resizeImageFile(file, 3000, 0.65);
      if (blob.size >= LIMIT) blob = await resizeImageFile(file, 2200, 0.7);
      const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      const path = `${folder}/${id}.jpg`;
      const sRef = ref(storage, path);
      await uploadBytes(sRef, blob, { contentType: "image/jpeg" });
      const url = await getDownloadURL(sRef);
      await onChange([...list, { id, title: "", path, url }]);
    } catch {
      setErr("Couldn't upload that map — try again.");
    } finally {
      setUploading(false);
    }
  };
  const move = (i, dir) => {
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    const next = [...list];
    [next[i], next[j]] = [next[j], next[i]];
    commit(next);
  };
  const remove = async (m) => {
    await commit(list.filter((x) => x !== m));
    if (deleteFiles && m.path) {
      try {
        await deleteObject(ref(storage, m.path));
      } catch {
        // file may already be gone — not worth failing the UI over
      }
    }
  };
  const smallBtn = { ...body, border: `1px solid ${T.line}`, color: T.ashDim, borderRadius: 4, minWidth: 32, minHeight: 32 };
  return (
    <div className="mb-4">
      <Eyebrow>{label}</Eyebrow>
      {hint && (
        <p className="text-[11px] mb-2 -mt-1" style={{ ...body, color: T.ashFaint }}>{hint}</p>
      )}
      {list.map((m, i) => (
        <div key={m.id || m.path} className="flex items-center gap-2 mb-2 p-2" style={{ background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4 }}>
          <a href={m.url} target="_blank" rel="noopener noreferrer" className="shrink-0">
            <img src={m.url} alt={m.title || "Map"} className="w-14 h-14" style={{ objectFit: "cover", borderRadius: 4 }} />
          </a>
          <MapTitleInput value={m.title || ""} disabled={disabled} onCommit={(t) => commit(list.map((x, j) => (j === i ? { ...x, title: t } : x)))} />
          <button onClick={() => move(i, -1)} disabled={disabled || i === 0} aria-label="Move up" className="text-[13px] transition-transform duration-100 active:scale-95" style={{ ...smallBtn, opacity: disabled || i === 0 ? 0.35 : 1 }}>↑</button>
          <button onClick={() => move(i, 1)} disabled={disabled || i === list.length - 1} aria-label="Move down" className="text-[13px] transition-transform duration-100 active:scale-95" style={{ ...smallBtn, opacity: disabled || i === list.length - 1 ? 0.35 : 1 }}>↓</button>
          {!disabled && (
            <button onClick={() => remove(m)} aria-label="Remove map" className="flex items-center justify-center transition-transform duration-100 active:scale-95" style={smallBtn}>
              <Trash2 size={14} color={T.alert} />
            </button>
          )}
        </div>
      ))}
      {!disabled && list.length < MAX_MAPS && (
        <>
          <input ref={inputRef} type="file" accept="image/*" onChange={onPick} className="hidden" />
          <button
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
            className="w-full flex items-center justify-center gap-2 py-3 transition-transform duration-100 active:scale-95"
            style={{ background: T.panelAlt, border: `1px dashed ${T.line}`, borderRadius: 4, opacity: uploading ? 0.6 : 1 }}
          >
            <ImageIcon size={16} color={T.ashDim} />
            <span className="text-[12px]" style={{ ...body, color: T.ashDim }}>
              {uploading ? "Uploading…" : list.length ? "Add another map" : "Add map image"}
            </span>
          </button>
        </>
      )}
      {err && <p className="text-[11px] mt-1" style={{ ...body, color: T.alert }}>{err}</p>}
    </div>
  );
}

function Eyebrow({ children }) {
  return (
    <div className="text-[10px] font-semibold uppercase mb-2" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.1em" }}>
      {children}
    </div>
  );
}

// Native <input type="time"> stores/emits 24-hour "HH:MM". Older events
// (and anything hand-edited) may still carry a free-text value like
// "9:00 AM (gates)" from before the field was a time picker — that won't
// match the pattern below, so it's returned as-is rather than mangled.
function formatTimeStr(t) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t || "");
  if (!m) return t || "";
  let h = parseInt(m[1], 10);
  const suffix = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${h}:${m[2]} ${suffix}`;
}

// Same rules as the player app's normalizeWebUrl: adds https:// when no
// scheme is typed; "" for blank; null for anything that isn't an http(s) URL.
function normalizeWebUrl(raw) {
  const v = (raw || "").trim();
  if (!v) return "";
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(v) ? v : `https://${v}`;
  try {
    const u = new URL(withScheme);
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

// Organizer / event links (2026-12-07, scope: claude/atlas-major-event-rules-links-scope.md).
// Fixed set + any number of labelled custom links, stored as
// a `links` map. Organizer links live on owners/{uid}.organizerLinks and are
// copied onto each event as hostLinks (players can't read owners docs);
// links for one event only are event.links.
const LINK_FIELDS = [
  { key: "discord", label: "Discord", placeholder: "Discord invite (set it to never expire)" },
  { key: "website", label: "Website", placeholder: "https://yourcompany.com" },
  { key: "facebook", label: "Facebook", placeholder: "Facebook page or group" },
  { key: "instagram", label: "Instagram", placeholder: "Instagram profile" },
  { key: "youtube", label: "YouTube", placeholder: "YouTube channel" },
];
// Custom links (2026-12-08, Luke): any number of labelled links, e.g.
// "Night Vision Rentals" or "Shop Apparel", saved as links.custom
// [{ label, url }]. Events saved before then have a single links.other
// { label, url }; it's read in as the first custom row and saved back as
// custom, so `other` disappears on the next save.
// Link order (2026-12-18, Michael): every link, fixed or custom, is one list
// the organizer can reorder; saved as links.order, e.g.
// ["website", "custom:0", "discord"] ("custom:N" = links.custom[N]). Players
// see links in that order. Links saved before this have no order and show
// in the old fixed order. MIRROR: atlas-players-app/src/lib/eventLinks.js.
const MAX_CUSTOM_LINKS = 10;
// Form value: { rows: [{ kind, label, url }] }, kind = a LINK_FIELDS key or
// "custom". Filled links first (saved order), empty fixed slots last.
function linksToForm(links) {
  const fixedUrl = (k) => links?.[k] || "";
  const custom = [...(links?.other?.url ? [links.other] : []), ...(Array.isArray(links?.custom) ? links.custom : [])]
    .map((l) => ({ kind: "custom", label: l?.label || "", url: l?.url || "" }));
  const legacyOffset = links?.other?.url ? 1 : 0;
  const rows = [];
  const usedFixed = new Set();
  const usedCustom = new Set();
  if (Array.isArray(links?.order)) {
    for (const tok of links.order) {
      if (typeof tok !== "string") continue;
      const m = /^custom:(\d+)$/.exec(tok);
      if (m) {
        const i = Number(m[1]) + legacyOffset;
        if (custom[i] && !usedCustom.has(i)) { usedCustom.add(i); rows.push(custom[i]); }
      } else if (LINK_FIELDS.some((f) => f.key === tok) && fixedUrl(tok) && !usedFixed.has(tok)) {
        usedFixed.add(tok);
        rows.push({ kind: tok, label: "", url: fixedUrl(tok) });
      }
    }
  }
  LINK_FIELDS.forEach((f) => { if (fixedUrl(f.key) && !usedFixed.has(f.key)) { usedFixed.add(f.key); rows.push({ kind: f.key, label: "", url: fixedUrl(f.key) }); } });
  custom.forEach((r, i) => { if (!usedCustom.has(i)) rows.push(r); });
  LINK_FIELDS.forEach((f) => { if (!usedFixed.has(f.key)) rows.push({ kind: f.key, label: "", url: "" }); });
  return { rows };
}
// -> { links } (null when empty) or { error }
function linksFromForm(v) {
  const out = {};
  const custom = [];
  const order = [];
  for (const row of (v?.rows || [])) {
    const f = LINK_FIELDS.find((x) => x.key === row?.kind);
    if (f) {
      const url = normalizeWebUrl(row.url);
      if (url === null) return { error: `${f.label} link doesn't look like a valid web address.` };
      if (url && !out[f.key]) { out[f.key] = url; order.push(f.key); }
      continue;
    }
    const label = String(row?.label || "").trim().slice(0, 30);
    const url = normalizeWebUrl(row?.url);
    if (url === null) return { error: `${label || "A custom"} link doesn't look like a valid web address.` };
    if (!url) {
      if (label) return { error: `Add a web address for "${label}", or remove that row.` };
      continue;
    }
    if (!label) return { error: "Each custom link needs a label, like “Night Vision Rentals”." };
    if (custom.length < MAX_CUSTOM_LINKS) { order.push(`custom:${custom.length}`); custom.push({ label, url }); }
  }
  if (custom.length) out.custom = custom;
  if (order.length) out.order = order;
  return { links: Object.keys(out).length ? out : null };
}
function LinksForm({ value, onChange }) {
  const rows = value.rows || [];
  const setRows = (next) => onChange({ ...value, rows: next });
  const setRow = (i, patch) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const move = (i, d) => {
    const j = i + d;
    if (j < 0 || j >= rows.length) return;
    const next = rows.slice();
    [next[i], next[j]] = [next[j], next[i]];
    setRows(next);
  };
  const customCount = rows.filter((r) => r.kind === "custom").length;
  const inputStyle = { ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash };
  const iconBtn = (disabled) => ({ background: T.panelAlt, borderRadius: T.rPill, opacity: disabled ? 0.35 : 1 });
  return (
    <div className="mb-2">
      <p className="text-[11px] mb-2" style={{ ...body, color: T.ashFaint }}>Players see your links in this order. Use the arrows to move one. Add rentals, apparel or a gear guide with + Add link; each shows as its own button.</p>
      {rows.map((r, i) => {
        const f = LINK_FIELDS.find((x) => x.key === r.kind);
        return (
          <div key={i} className="mb-3 p-2.5" style={{ background: T.panel, borderRadius: T.rCard, border: `1px solid ${T.line}` }}>
            <div className="flex items-center gap-2 mb-2">
              {f ? (
                <div className="flex-1 min-w-0 text-[10px] font-semibold uppercase" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.04em" }}>{f.label}</div>
              ) : (
                <input value={r.label} onChange={(e) => setRow(i, { label: e.target.value.slice(0, 30) })} placeholder="Label, e.g. Night Vision Rentals"
                  className="flex-1 min-w-0 px-2.5 py-2 text-[13px] bg-transparent outline-none" style={inputStyle} />
              )}
              <button onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move link up" className="w-9 h-9 flex-shrink-0 flex items-center justify-center transition-transform duration-100 active:scale-90" style={iconBtn(i === 0)}>
                <ChevronUp size={15} color={T.ash} />
              </button>
              <button onClick={() => move(i, 1)} disabled={i === rows.length - 1} aria-label="Move link down" className="w-9 h-9 flex-shrink-0 flex items-center justify-center transition-transform duration-100 active:scale-90" style={iconBtn(i === rows.length - 1)}>
                <ChevronDown size={15} color={T.ash} />
              </button>
              {!f && (
                <button onClick={() => setRows(rows.filter((_, j) => j !== i))} aria-label="Remove link" className="w-9 h-9 flex-shrink-0 flex items-center justify-center transition-transform duration-100 active:scale-90" style={{ background: T.panelAlt, borderRadius: T.rPill }}>
                  <Trash2 size={14} color={T.alert} />
                </button>
              )}
            </div>
            <input value={r.url} onChange={(e) => setRow(i, { url: e.target.value })} placeholder={f ? f.placeholder : "https://…"} inputMode="url" autoCapitalize="none"
              className="w-full px-2.5 py-2 text-[13px] bg-transparent outline-none" style={inputStyle} />
          </div>
        );
      })}
      {customCount < MAX_CUSTOM_LINKS && (
        <button onClick={() => setRows([...rows, { kind: "custom", label: "", url: "" }])} className="text-[12px] font-semibold transition-transform duration-100 active:scale-95" style={{ ...body, color: T.accent, minHeight: 36 }}>+ Add link</button>
      )}
    </div>
  );
}

// Schedule of events (2026-12-18, Michael; Event Briefing scope part 2).
// ev.schedule = [{ id, day: "YYYY-MM-DD", time: "HH:MM", endTime?, title, note? }],
// sorted by day then time, plus ev.scheduleUpdatedAt when it changes after
// the first save. Players see it on the event page and from the Home event
// card (with Now / Next on event day). Times are the venue's local time.
// MIRROR: atlas-players-app/src/lib/schedule.js reads this shape.
const SCHEDULE_MAX = 60;
const SCHED_TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
// The event's days, first to last (at most 14).
function eventDays(date, endDate) {
  const re = /^(\d{4})-(\d{2})-(\d{2})$/;
  const a = re.exec(date || "");
  if (!a) return [];
  const start = new Date(Date.UTC(+a[1], +a[2] - 1, +a[3]));
  const b = re.exec(endDate || "");
  const end = b ? new Date(Date.UTC(+b[1], +b[2] - 1, +b[3])) : start;
  const out = [];
  for (let d = start; d <= end && out.length < 14; d = new Date(d.getTime() + 86400000)) out.push(d.toISOString().slice(0, 10));
  return out;
}
const scheduleDayLabel = (ymd) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
};
const newScheduleId = () => `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
function scheduleToForm(schedule) {
  return (Array.isArray(schedule) ? schedule : []).map((it) => ({
    id: it?.id || newScheduleId(), day: it?.day || "", time: it?.time || "", endTime: it?.endTime || "", title: it?.title || "", note: it?.note || "",
  }));
}
// -> { schedule } (sorted, [] when empty) or { error }. Empty rows are dropped.
function scheduleFromForm(rows, { date, endDate }) {
  const days = eventDays(date, endDate);
  const out = [];
  for (const r of rows || []) {
    const title = String(r.title || "").trim().slice(0, 80);
    const note = String(r.note || "").trim().slice(0, 400);
    if (!title && !r.time && !note) continue;
    if (!title) return { error: "Each schedule item needs a title, like \"Safety brief\"." };
    if (!SCHED_TIME_RE.test(r.time || "")) return { error: `Add a start time for "${title}".` };
    if (r.endTime && !SCHED_TIME_RE.test(r.endTime)) return { error: `"${title}" has an end time that isn't valid.` };
    const day = days.length === 1 ? days[0] : r.day;
    if (!days.includes(day)) return { error: days.length ? `Pick a day for "${title}" within the event's dates.` : "Set the event's date before adding a schedule." };
    out.push({ id: r.id || newScheduleId(), day, time: r.time, ...(r.endTime ? { endTime: r.endTime } : {}), title, ...(note ? { note } : {}) });
  }
  if (out.length > SCHEDULE_MAX) return { error: `A schedule can have up to ${SCHEDULE_MAX} items.` };
  out.sort((a, b) => (a.day + a.time).localeCompare(b.day + b.time));
  return { schedule: out };
}
function ScheduleEditor({ value, onChange, date, endDate }) {
  const rows = value || [];
  const days = eventDays(date, endDate);
  const setRow = (i, patch) => onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const inputStyle = { ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash, colorScheme: T.scheme, boxSizing: "border-box", minWidth: 0, maxWidth: "100%" };
  const small = { ...mono, color: T.ashFaint, letterSpacing: "0.04em" };
  const add = () => {
    const last = rows[rows.length - 1];
    onChange([...rows, { id: newScheduleId(), day: last?.day || days[0] || "", time: "", endTime: "", title: "", note: "" }]);
  };
  return (
    <div className="mb-2">
      <p className="text-[11px] mb-2" style={{ ...body, color: T.ashFaint }}>What happens when, so players know where to be. Times are the venue's local time. Items are sorted by {days.length > 1 ? "day and " : ""}time when you save.</p>
      {!days.length && <p className="text-[12px] mb-2" style={{ ...body, color: T.accent }}>Set the event's date first.</p>}
      <div className="desk-tiles">
      {rows.map((r, i) => (
        <div key={r.id} className="mb-3 p-2.5" style={{ background: T.panel, borderRadius: T.rCard, border: `1px solid ${T.line}` }}>
          <div className="flex gap-2 mb-2">
            <input value={r.title} onChange={(e) => setRow(i, { title: e.target.value.slice(0, 80) })} placeholder="Title, e.g. Safety brief"
              className="flex-1 min-w-0 px-2.5 py-2 text-[13px] bg-transparent outline-none" style={inputStyle} />
            <button onClick={() => onChange(rows.filter((_, j) => j !== i))} aria-label="Remove item" className="w-9 h-9 flex-shrink-0 flex items-center justify-center transition-transform duration-100 active:scale-90" style={{ background: T.panelAlt, borderRadius: T.rPill }}>
              <Trash2 size={14} color={T.alert} />
            </button>
          </div>
          <div className="flex gap-2 mb-2">
            {days.length > 1 && (
              <label className="flex-1 min-w-0">
                <span className="block text-[9px] font-semibold uppercase mb-0.5" style={small}>Day</span>
                <select value={r.day} onChange={(e) => setRow(i, { day: e.target.value })} className="w-full px-2 py-2 text-[13px] outline-none" style={inputStyle}>
                  <option value="">Pick a day</option>
                  {days.map((d) => <option key={d} value={d}>{scheduleDayLabel(d)}</option>)}
                </select>
              </label>
            )}
            <label className="flex-1 min-w-0">
              <span className="block text-[9px] font-semibold uppercase mb-0.5" style={small}>Starts</span>
              <input type="time" value={r.time} onChange={(e) => setRow(i, { time: e.target.value })} className="w-full px-2 py-2 text-[13px] outline-none" style={inputStyle} />
            </label>
            <label className="flex-1 min-w-0">
              <span className="block text-[9px] font-semibold uppercase mb-0.5" style={small}>Ends (optional)</span>
              <input type="time" value={r.endTime} onChange={(e) => setRow(i, { endTime: e.target.value })} className="w-full px-2 py-2 text-[13px] outline-none" style={inputStyle} />
            </label>
          </div>
          <textarea value={r.note} onChange={(e) => setRow(i, { note: e.target.value.slice(0, 400) })} placeholder="Short description (optional), e.g. Meet at the flagpole with eye pro on" rows={2}
            className="w-full px-2.5 py-2 text-[13px] bg-transparent outline-none" style={{ ...inputStyle, resize: "none", display: "block" }} />
        </div>
      ))}
      </div>
      {rows.length < SCHEDULE_MAX && (
        <button onClick={add} className="text-[12px] font-semibold transition-transform duration-100 active:scale-95" style={{ ...body, color: T.accent, minHeight: 36 }}>+ Add schedule item</button>
      )}
    </div>
  );
}

function TextField({ label, value, onChange, placeholder, type = "text", rows, showCount }) {
  const Tag = rows ? "textarea" : "input";
  // Native date/time widgets render their internal segments (day/month/
  // year, hour/minute/AM-PM) at a size proportional to font-size — on some
  // mobile browsers that internal rendering can ignore width constraints
  // on the input itself entirely, so a smaller font is the one thing that
  // actually shrinks what the browser draws, not just what CSS allows.
  const isDateOrTime = type === "date" || type === "time";
  return (
    // min-w-0 matters whenever this div lands directly inside a flex
    // container (e.g. the Date/End Date column below): a flex item's
    // default min-width is "auto", which for a native date/time input
    // resolves to its own intrinsic rendered width. Without min-w-0 the
    // box won't actually shrink/stretch to its assigned size — it holds
    // its intrinsic width instead and bleeds out one side (same bug as
    // the Start/End Time row, just on the cross axis of a column flex
    // instead of the main axis of a row flex). Harmless outside a flex
    // context.
    <div className="mb-3 min-w-0">
      {label && <label className="text-[10px] font-semibold uppercase block mb-1" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.04em" }}>{label}</label>}
      <Tag
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        type={rows ? undefined : type}
        rows={rows}
        className={`w-full ${isDateOrTime ? "px-2" : "px-3"} py-2.5 ${isDateOrTime ? "text-[13px]" : "text-[14px]"} bg-transparent outline-none`}
        style={{
          ...body,
          background: T.panelAlt,
          border: `1px solid ${T.line}`,
          borderRadius: T.rTight,
          color: T.ash,
          resize: rows ? "none" : undefined,
          colorScheme: T.scheme,
          // Defensive against a real Safari quirk we hit before: native
          // date inputs have a minimum content width that can silently
          // beat a plain width:100% and overflow their container. These
          // are harmless for every other input type too.
          boxSizing: "border-box",
          minWidth: 0,
          maxWidth: "100%",
          display: "block",
          // The font-size/min-width tricks above weren't enough on their
          // own — iOS Safari lays out a native date/time control's
          // segments using its own intrinsic sizing and can render past
          // whatever width we declare, regardless of box-sizing. Turning
          // off native appearance stops WebKit from using that special
          // layout path, so the control finally respects width like a
          // normal box; the tap-to-open native picker still works the
          // same either way, only the inline chrome's sizing changes.
          //
          // Side effect: native appearance was also what enforced a
          // touch-friendly minimum height — without it the box collapses
          // to just padding + line-height, visibly shorter than every
          // other field. An explicit height restores that (a plain
          // <input> vertically centers its text within a set height on
          // its own, so this doesn't need extra centering rules).
          ...(isDateOrTime ? { WebkitAppearance: "none", appearance: "none", height: "48px" } : {}),
        }}
      />
      {showCount && (
        <div className="text-[10px] mt-1 text-right" style={{ ...mono, color: (value || "").length > 500 ? T.alert : T.ashFaint }}>
          {(value || "").length} characters
        </div>
      )}
    </div>
  );
}

function PrimaryButton({ children, onClick, disabled, tone = "ash" }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="w-full py-3.5 font-semibold text-[14px] transition-transform duration-100 active:scale-[0.98]"
      style={{ ...display, background: T[tone], color: onTone(tone), borderRadius: T.rTight + 2, minHeight: 48, opacity: disabled ? 0.5 : 1 }}
    >
      {children}
    </button>
  );
}

/* ---------- Auth ---------- */
function LoginScreen({ signIn, signUp, sendPasswordReset, signInWithGoogle, requestSignInCode, signInWithCode }) {
  const [mode, setMode] = useState("signin"); // "signin" | "signup" | "reset" | "code"
  const [code, setCode] = useState("");
  const [codeNotice, setCodeNotice] = useState("");
  const [codeStep, setCodeStep] = useState("email"); // "email" | "code"
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [resetSentTo, setResetSentTo] = useState("");

  const friendlyError = (code) => {
    if (code === "auth/email-already-in-use") return "That email already has an account — try signing in instead.";
    if (code === "auth/invalid-email") return "That doesn't look like a valid email address.";
    if (code === "auth/weak-password") return "Password needs to be at least 6 characters.";
    if (code === "auth/invalid-credential" || code === "auth/wrong-password") return "Incorrect email or password.";
    if (code === "auth/user-not-found") return "No account found with that email.";
    if (code === "auth/user-disabled") return "This account is deactivated. Email support@airsoftatlas.app to turn it back on.";
    return "Something went wrong — try again.";
  };

  const handleGoogle = async () => {
    setError("");
    setBusy(true);
    try { await signInWithGoogle(); }
    catch (err) {
      if (err?.code !== "auth/popup-closed-by-user" && err?.code !== "auth/cancelled-popup-request") {
        setError(err?.code === "auth/popup-blocked" ? "Your browser blocked the Google window. Allow pop-ups for this site and try again." : "Couldn't sign in with Google — try again.");
      }
    } finally { setBusy(false); }
  };

  const sendCode = async () => {
    setError(""); setCodeNotice("");
    const addr = email.trim();
    if (!addr) { setError("Enter your email first."); return; }
    setBusy(true);
    try {
      const r = await requestSignInCode(addr);
      setCodeNotice(r?.throttled ? `A code went to ${addr} under a minute ago. Check your inbox and spam.` : `We emailed a 6-digit code to ${addr}. It works for 15 minutes.`);
      setCodeStep("code");
    } catch (err) {
      setError(err?.code === "functions/invalid-argument" ? "That doesn't look like a valid email address." : err?.code === "functions/resource-exhausted" ? err.message : "Couldn't send a code — try again in a minute.");
    } finally { setBusy(false); }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (mode === "code" && codeStep === "email") {
      await sendCode();
      return;
    }
    if (mode === "code") {
      if (!email.trim() || code.replace(/\D/g, "").length !== 6) { setError("Enter your email and the 6-digit code."); return; }
      setBusy(true);
      try { await signInWithCode(email, code.replace(/\D/g, "")); }
      catch (err) { setError(err?.code === "functions/permission-denied" || err?.code === "functions/invalid-argument" ? err.message : err?.message && String(err.code || "").startsWith("functions/") ? err.message : "Couldn't sign you in — try again."); }
      finally { setBusy(false); }
      return;
    }
    if (mode === "reset") {
      const addr = email.trim();
      if (!addr) { setError("Enter the email you use for Atlas."); return; }
      setBusy(true);
      try {
        // Same message whether or not an account exists (server never says).
        await sendPasswordReset(addr);
        setResetSentTo(addr);
      } catch (err) {
        setError(friendlyError(err.code));
      } finally {
        setBusy(false);
      }
      return;
    }
    setBusy(true);
    try {
      if (mode === "signup") {
        if (MAJOR_APP && !companyName.trim()) { setError("Enter your event company's name."); setBusy(false); return; }
        await signUp(email.trim(), password, name.trim(), MAJOR_APP ? companyName.trim() : "");
      } else {
        await signIn(email.trim(), password);
      }
    } catch (err) {
      setError(friendlyError(err.code));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="h-full flex flex-col px-6 overflow-y-auto" style={{ ...flatBg }}>
      <div className="flex flex-col items-center mt-12 mb-8">
        <div className="w-14 h-14 flex items-center justify-center mb-3 overflow-hidden" style={{ borderRadius: 8 }}>
          <img src={`${import.meta.env.BASE_URL}logo.jpg`} alt="Atlas" className="w-full h-full" style={{ objectFit: "cover" }} />
        </div>
        <span className="text-lg font-semibold" style={{ ...display, color: T.ash, letterSpacing: "0.1em" }}>ATLAS MAJOR</span>
      </div>

      {mode === "code" && (
        <>
          <h1 className="text-[21px] font-semibold mb-2" style={{ ...display, color: T.ash }}>Sign in with a code</h1>
          <p className="text-[13px] leading-relaxed mb-5" style={{ ...body, color: T.ashDim }}>
            {codeStep === "email" ? "No password needed. Enter your email and we'll send you a 6-digit code." : "Enter the 6-digit code from your email. Crew invites include one too."}
          </p>
        </>
      )}
      {mode === "reset" && (
        <>
          <h1 className="text-[21px] font-semibold mb-2" style={{ ...display, color: T.ash }}>Reset your password</h1>
          {!resetSentTo && (
            <p className="text-[13px] leading-relaxed mb-5" style={{ ...body, color: T.ashDim }}>
              Enter the email you use for Atlas and we'll send you a link to choose a new password.
            </p>
          )}
        </>
      )}
      {mode === "reset" && resetSentTo ? (
        <div className="p-4 flex flex-col gap-2" style={{ background: T.panel, borderRadius: 12, boxShadow: T.shadowMd }}>
          <p className="text-[15px] font-semibold" style={{ ...display, color: T.ash }}>Check your email</p>
          <p className="text-[13px] leading-relaxed" style={{ ...body, color: T.ashDim }}>
            If an Atlas account exists for <span style={{ color: T.ash, fontWeight: 600 }}>{resetSentTo}</span>, a link to reset your password is on its way. It expires in one hour. Check your spam folder if it doesn't show up in a minute or two.
          </p>
          <button
            type="button"
            onClick={() => setResetSentTo("")}
            className="self-start text-[12px] font-medium mt-1"
            style={{ ...body, color: T.accent }}
          >
            Didn't get it? Send again
          </button>
        </div>
      ) : (
      <form onSubmit={handleSubmit}>
        {mode === "signup" && (
          <TextField label="Your Name" value={name} onChange={setName} placeholder="Full name" />
        )}
        {mode === "signup" && MAJOR_APP && (
          <>
            <TextField label="Event Company Name" value={companyName} onChange={setCompanyName} placeholder="e.g. Screaming Wombats" />
            <p className="text-[10px] -mt-2 mb-3" style={{ ...body, color: T.ashFaint }}>Shown to players as the organizer of your events. Your name stays private.</p>
          </>
        )}
        <TextField label="Email" value={email} onChange={setEmail} placeholder="you@example.com" type="email" />
        {mode !== "reset" && mode !== "code" && (
          <TextField label="Password" value={password} onChange={setPassword} placeholder="••••••••" type="password" />
        )}
        {mode === "code" && codeStep === "code" && (
          <>
            <TextField label="6-digit code" value={code} onChange={(v) => setCode(v.replace(/[^0-9]/g, "").slice(0, 6))} placeholder="123456" />
            {codeNotice && <p className="text-[12px] mb-3" style={{ ...body, color: T.good }}>{codeNotice}</p>}
          </>
        )}
        {mode === "signin" && (
          <div className="flex justify-end -mt-1 mb-2">
            <button
              type="button"
              onClick={() => { setMode("reset"); setError(""); setResetSentTo(""); }}
              className="text-[12px] font-medium"
              style={{ ...body, color: T.accent }}
            >
              Forgot password?
            </button>
          </div>
        )}
        {error && <p className="text-[12px] mb-3" style={{ ...body, color: T.alert }}>{error}</p>}
        <button
          type="submit"
          disabled={busy}
          className="w-full py-3.5 font-semibold text-[14px] flex items-center justify-center gap-2 mt-2 transition-transform duration-100 active:scale-[0.98]"
          style={{ ...display, background: T.ash, color: T.onAsh, borderRadius: T.rPill, boxShadow: T.shadowMd, opacity: busy ? 0.6 : 1 }}
        >
          {busy ? "Please wait…" : mode === "signup" ? "Create Account" : mode === "reset" ? "Send Reset Link" : mode === "code" && codeStep === "email" ? "Email Me a Code" : "Sign In"} <ArrowRight size={16} />
        </button>
        {mode === "code" && (
          <button
            type="button"
            onClick={() => { setError(""); if (codeStep === "email") { setCodeStep("code"); setCodeNotice(""); } else { sendCode(); } }}
            disabled={busy}
            className="w-full py-3 mt-3 font-semibold text-[14px] transition-transform duration-100 active:scale-[0.98]"
            style={{ ...body, background: "transparent", color: T.ash, border: `1px solid ${T.line}`, borderRadius: T.rPill, opacity: busy ? 0.6 : 1 }}
          >
            {codeStep === "email" ? "I already have a code" : "Send a new code"}
          </button>
        )}
        {(mode === "signin" || mode === "signup") && (
          <>
            <div className="flex items-center gap-3 my-4">
              <div className="flex-1" style={{ height: 1, background: T.line }} />
              <span className="text-[11px]" style={{ ...body, color: T.ashFaint }}>or</span>
              <div className="flex-1" style={{ height: 1, background: T.line }} />
            </div>
            <button type="button" onClick={handleGoogle} disabled={busy} className="w-full py-3 font-semibold text-[14px] flex items-center justify-center gap-2 mb-2 transition-transform duration-100 active:scale-[0.98]" style={{ ...body, background: T.panel, color: T.ash, border: `1px solid ${T.line}`, borderRadius: T.rPill, opacity: busy ? 0.6 : 1 }}>
              <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
              Continue with Google
            </button>
            <button type="button" onClick={() => { setMode("code"); setCodeStep("email"); setError(""); setCodeNotice(""); }} disabled={busy} className="w-full py-3 font-semibold text-[14px] flex items-center justify-center gap-2 transition-transform duration-100 active:scale-[0.98]" style={{ ...body, background: "transparent", color: T.ash, border: `1px solid ${T.line}`, borderRadius: T.rPill }}>
              Sign in with a code
            </button>
          </>
        )}
      </form>
      )}

      <button
        onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setError(""); setResetSentTo(""); setCodeNotice(""); }}
        className="text-center text-[13px] mt-4 transition-transform duration-100 active:scale-95"
        style={{ ...body, color: T.accent }}
      >
        {mode === "reset" || mode === "code" ? "Back to sign in" : mode === "signin" ? "New here? Create an account" : "Already have an account? Sign in"}
      </button>
    </div>
  );
}

/* ---------- Venue waiver (2026-11-28) ---------- */
// A Major's optional second waiver, from the venue it runs at
// (event.venueWaiver). Mirrors atlas-players-app/functions/venueWaiver.js —
// keep in step. Venue signature docs carry waiverKind: "venue".
const hasVenueWaiver = (ev) => ev?.isMajor === true && typeof ev?.venueWaiver?.text === "string" && ev.venueWaiver.text.trim().length > 0;
const isVenueSig = (s) => s?.waiverKind === "venue";
const eventNeedsWaivers = (ev) => !!ev?.waiver || hasVenueWaiver(ev);
// uids whose own (adult) signatures cover every waiver the event asks for.
function fullySignedUids(signatures, ev) {
  const needEvent = !!ev?.waiver;
  const needVenue = hasVenueWaiver(ev);
  const eventUids = new Set();
  const venueUids = new Set();
  for (const s of signatures || []) {
    if (!s?.uid || s.dependentId) continue;
    if (isVenueSig(s)) venueUids.add(s.uid);
    else if (s.guardianAbsent !== true) eventUids.add(s.uid);
  }
  const all = new Set();
  for (const s of signatures || []) {
    if (!s?.uid) continue;
    if ((!needEvent || eventUids.has(s.uid)) && (!needVenue || venueUids.has(s.uid))) all.add(s.uid);
  }
  return all;
}

/* ---------- Dashboard ---------- */
/* ---------- Shared pieces for the 2026-11 operator redesign ---------- */
const APP_LABEL = "Atlas Major";

// "$1,216" for whole dollars, "$1,216.50" otherwise.
function formatMoney(cents) {
  const v = (cents || 0) / 100;
  return `$${v.toLocaleString(undefined, { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 })}`;
}

// Your share from bookings the Stripe webhook has marked paid — never an
// estimate. Same math as the After-Action Report.
function paidTakeCents(bookings) {
  return (bookings || []).reduce((sum, b) => {
    if (!b.paid || typeof b.amountPaidCents !== "number") return sum;
    return sum + (b.amountPaidCents - (typeof b.bookingFeeCents === "number" ? b.bookingFeeCents : 0) - (typeof b.skinCents === "number" ? b.skinCents : 0));
  }, 0);
}

function dateParts(d) {
  if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
  const [y, m, dd] = d.split("-").map(Number);
  const dt = new Date(y, m - 1, dd);
  return {
    day: String(dd).padStart(2, "0"),
    dow: dt.toLocaleDateString([], { weekday: "short" }),
    mon: dt.toLocaleDateString([], { month: "short" }),
    long: dt.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" }),
  };
}

// Whole days from today (local) to a YYYY-MM-DD date; negative = past.
function daysUntil(d) {
  const p = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || "");
  if (!p) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((new Date(+p[1], +p[2] - 1, +p[3]) - today) / 86400000);
}

function Pill({ label, tone = "faint" }) {
  const color = tone === "good" ? T.good : tone === "alert" ? T.alert : tone === "accent" ? T.accent : T.ashDim;
  const bg = tone === "good" ? T.tintGood : tone === "alert" ? T.tintAlert : tone === "accent" ? T.tint : T.panelAlt;
  return (
    <span className="inline-block text-[10px] font-semibold uppercase leading-none whitespace-nowrap" style={{ ...mono, color, background: bg, padding: "5px 8px", borderRadius: 6, letterSpacing: "0.08em" }}>
      {label}
    </span>
  );
}

function eventStatusPill(ev, today) {
  if (ev.deleted) return <Pill label="Deleted" />;
  if (ev.canceled) return <Pill label="Canceled" tone="alert" />;
  if (ev.draft) {
    // Venue approval (2026-11-28)
    const vs = ev.venueRequest?.status;
    if (vs === "pending") return <Pill label="Waiting on venue" tone="accent" />;
    if (vs === "countered") return <Pill label="Venue suggested changes" tone="accent" />;
    if (vs === "declined") return <Pill label="Venue declined" tone="alert" />;
    return <Pill label="Draft" />;
  }
  if ((ev.endDate || ev.date) && (ev.endDate || ev.date) < today) return <Pill label="Past" />;
  return <Pill label="Live" tone="good" />;
}

function DateBlock({ date, muted }) {
  const p = dateParts(date);
  return (
    <div className="flex flex-col items-center justify-center flex-shrink-0" style={{ width: 52, height: 56, borderRadius: 12, background: T.panelAlt }}>
      <span className="text-[10px] font-semibold uppercase leading-none" style={{ ...mono, color: muted ? T.ashFaint : T.accent, letterSpacing: "0.08em" }}>{p ? p.dow : "TBD"}</span>
      <span className="text-[26px] font-bold leading-none mt-1" style={{ ...cond, color: muted ? T.ashDim : T.ash }}>{p ? p.day : "--"}</span>
    </div>
  );
}

function SectionHead({ title, actionLabel, onAction }) {
  return (
    <div className="flex items-center justify-between" style={{ minHeight: 44, paddingTop: 20, paddingBottom: 6 }}>
      <div className="text-[20px] font-bold uppercase leading-none" style={{ ...cond, color: T.ash }}>{title}</div>
      {actionLabel && (
        <button onClick={onAction} className="text-[13px] font-semibold inline-flex items-center transition-transform duration-100 active:scale-95" style={{ ...body, color: T.accent, minHeight: 44, padding: "0 4px" }}>
          {actionLabel}
        </button>
      )}
    </div>
  );
}

function StatTile({ label, value, sub, onClick }) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag onClick={onClick} className={`p-3 text-left min-w-0 ${onClick ? "transition-transform duration-100 active:scale-95" : ""}`} style={{ background: T.panel, border: `1px solid ${T.line}`, borderRadius: 14 }}>
      <div className="text-[10px] font-semibold uppercase leading-none" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.08em" }}>{label}</div>
      <div className="text-[26px] font-bold leading-none mt-2 truncate" style={{ ...cond, color: T.ash }}>{value}</div>
      {sub && <div className="text-[11px] mt-1" style={{ ...body, color: T.ashFaint }}>{sub}</div>}
    </Tag>
  );
}

function CapacityBar({ booked, cap, segments }) {
  if (typeof cap !== "number" || cap <= 0) return null;
  const pct = Math.min(100, Math.round(((booked || 0) / cap) * 100));
  if (segments) {
    const on = Math.round((pct / 100) * segments);
    return (
      <div className="flex" style={{ gap: 3, height: 12 }} role="img" aria-label={`${booked || 0} of ${cap} booked`}>
        {Array.from({ length: segments }).map((_, i) => (
          <div key={i} className="flex-1" style={{ borderRadius: 2, background: i < on ? T.accent : T.panelAlt }} />
        ))}
      </div>
    );
  }
  return (
    <div style={{ height: 6, borderRadius: 3, background: T.panelAlt, overflow: "hidden" }}>
      <div style={{ width: `${pct}%`, height: "100%", background: T.accent }} />
    </div>
  );
}

/* ---------- Home (Ops Board) ---------- */
function DashboardScreen({ profile, myFields, myFieldsLoading, pendingFields, pendingLoading, events, eventsLoading, activity, activityLoading, onOpenField, onOpenClaim, onOpenEventsList, onCreateEvent, onOpenEvent, onOpenPayouts, onOpenBilling, onOpenYearInReview, onLogout, isFieldOwner, isOrganizer, onOpenRoster, onOpenCheckIn, onOpenAnalytics , onOpenEventStaff }) {
  const showFieldsSection = isFieldOwner || !isOrganizer;
  const today = localDateStr();
  const upcoming = events
    .filter((e) => !e.draft && !e.deleted && !e.canceled && e.date && (e.endDate || e.date) >= today)
    .sort((a, b) => a.date.localeCompare(b.date));
  const next = upcoming[0] || null;
  const drafts = events.filter((e) => e.draft && !e.deleted);

  // Live numbers for the next event only.
  const { bookings: nextBookings, bookingsLoading: nextBookingsLoading } = useEventBookings(next ? next.id : null);
  const { signatures: nextSignatures, signaturesLoading: nextSigsLoading } = useEventWaivers(next ? next.id : null, next?.hostOwnerId, next?.fieldId);
  const { afterActionBanner } = useAfterActionCandidate(events);
  const [selectedActivity, setSelectedActivity] = useState(null);

  const signedUids = fullySignedUids(nextSignatures, next);
  const missingWaivers = next && eventNeedsWaivers(next) && !nextBookingsLoading && !nextSigsLoading ? nextBookings.filter((b) => !signedUids.has(b.uid) && !b.paperWaiver).length : 0;
  const checkedInCount = nextBookings.filter((b) => b.checkedIn).length;
  const daysOut = next ? daysUntil(next.date) : null;
  const isToday = daysOut !== null && daysOut <= 0;
  const cap = next && typeof next.maxCapacity === "number" ? next.maxCapacity : null;
  const headerName = profile?.organizerName || (myFields.length === 1 ? myFields[0].name : profile?.name) || "Owner";
  const [orderIssues, setOrderIssues] = useState([]);
  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (!uid || !isOrganizer) return undefined;
    return onSnapshot(
      query(collection(db, "orderEmailIssues"), where("hostOwnerId", "==", uid), where("dismissed", "==", false)),
      (s) => setOrderIssues(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => console.error("orderEmailIssues:", err)
    );
  }, [isOrganizer]);

  const attention = [];
  // Orders PDFs that couldn't be attached to a player's email (2026-12-18).
  orderIssues.slice(0, 5).forEach((x) => attention.push({
    key: `orders-${x.id}`, tone: "alert", icon: Mail,
    title: `Orders didn't attach for ${x.playerName || "a player"}`,
    sub: `${x.eventTitle || "Event"} · ${(x.files || []).join(", ")}. Send them yourself, then tap to mark done.`,
    onClick: () => { if (window.confirm("Mark this as handled?")) updateDoc(doc(db, "orderEmailIssues", x.id), { dismissed: true, dismissedAt: serverTimestamp() }).catch((e) => console.error("dismiss order issue:", e)); },
  }));
  if ((myFields.length > 0 || isOrganizer) && !profile?.payoutsEnabled) {
    attention.push({ key: "payouts", tone: "accent", icon: TrendingUp, title: "Set up payouts", sub: isOrganizer ? "You can't publish events until this is done, even free ones. Takes a few minutes." : "Players can't pay for bookings until this is done. Takes a few minutes.", onClick: onOpenPayouts });
  }
  if (missingWaivers > 0) {
    attention.push({ key: "waivers", tone: "alert", icon: FileSignature, title: `${missingWaivers} ${missingWaivers === 1 ? "player hasn't" : "players haven't"} signed the waiver`, sub: `${next.title} · open the roster`, onClick: () => onOpenRoster(next) });
  }
  if (afterActionBanner) {
    attention.push({
      key: "aar", tone: "good", icon: PartyPopper,
      title: `After-action report: ${afterActionBanner.event.title}`,
      sub: `${afterActionBanner.reservedCount} reserved · ${afterActionBanner.checkedInCount} checked in${afterActionBanner.revenueCents > 0 ? ` · ${formatMoney(afterActionBanner.revenueCents)}` : ""}`,
      onClick: () => onOpenEvent(afterActionBanner.event),
    });
  }
  if (isReviewWindow() && ownerHasYearInReview(events)) {
    attention.push({ key: "yir", tone: "accent", icon: Calendar, title: `Your ${reviewYear()} Year in Review is ready`, sub: "See what this year looked like", onClick: onOpenYearInReview });
  }
  if (!pendingLoading) {
    pendingFields.forEach((f) => attention.push({ key: `pending-${f.id}`, tone: "faint", icon: Shield, title: `${f.name}: pending review`, sub: "Awaiting manual review. There's no website on file to verify against.", onClick: null }));
  }
  // Staff controls (2026-11-29): staffing for events on sale.
  if (onOpenEventStaff) {
    staffAttentionItems((events || []).filter((e) => !!e.hostOwnerId), onOpenEventStaff, today).forEach((i) => attention.push({
      key: i.key, tone: i.kind === "declined" ? "alert" : i.kind === "none" ? "accent" : "faint", icon: Users, title: i.title, sub: i.sub, onClick: i.onClick,
    }));
  }
  drafts.slice(0, 3).forEach((ev) => attention.push({ key: `draft-${ev.id}`, tone: "faint", icon: Pencil, title: `Draft: ${ev.title || "Untitled event"}`, sub: "Finish it and publish when you're ready", onClick: () => onOpenEvent(ev) }));

  const toneColor = (t) => (t === "good" ? T.good : t === "alert" ? T.alert : t === "accent" ? T.accent : T.ashDim);
  const toneBg = (t) => (t === "good" ? T.tintGood : t === "alert" ? T.tintAlert : t === "accent" ? T.tint : T.panelAlt);
  const card = { background: T.panel, border: `1px solid ${T.line}`, borderRadius: T.rCard };

  return (
    <div className="h-full overflow-y-auto" style={{ ...flatBg, paddingBottom: 120 }}>
      <div className="px-5 pt-6 pb-2 flex items-center gap-3 lg:px-8 lg:pt-8 lg:pb-4">
        <div className="flex-1 min-w-0">
          <div className="text-[10px] font-semibold uppercase leading-none" style={{ ...mono, color: T.accent, letterSpacing: "0.1em" }}>{APP_LABEL}</div>
          <div className="text-[28px] font-bold uppercase leading-none truncate mt-1.5" style={{ ...cond, color: T.ash }}>{headerName}</div>
        </div>
        {(myFields.length > 0 || isOrganizer) && (
          <button onClick={onCreateEvent} className="flex items-center gap-1.5 px-4 text-[14px] font-semibold flex-shrink-0 transition-transform duration-100 active:scale-95" style={{ ...body, minHeight: 44, borderRadius: 12, background: T.accent, color: T.onAccent }}>
            <Plus size={16} strokeWidth={2.4} /> New event
          </button>
        )}
      </div>

      <div className="px-4 lg:px-8 lg:grid lg:grid-cols-3 lg:gap-x-5 lg:gap-y-6 lg:grid-flow-row-dense lg:items-start">
        <div className="empty:hidden min-w-0 lg:[&>*:first-child]:!mt-0 lg:col-span-2">
        {/* Next event */}
        {(myFields.length > 0 || isOrganizer) && (
          eventsLoading ? (
            <div className="mt-3 p-6 text-center text-[13px]" style={{ ...card, ...body, color: T.ashFaint }}>Loading…</div>
          ) : next ? (
            <div className="mt-3 overflow-hidden" style={{ ...card, borderRadius: T.rHero }}>
              <button onClick={() => onOpenEvent(next)} className="w-full text-left flex items-start justify-between gap-3 transition-transform duration-100 active:scale-[0.99]" style={{ padding: "18px 18px 14px" }}>
                <div className="min-w-0">
                  <div className="text-[10px] font-semibold uppercase leading-none" style={{ ...mono, color: T.accent, letterSpacing: "0.1em" }}>
                    Next event · {dateParts(next.date)?.long || next.date}
                  </div>
                  <div className="text-[30px] font-bold uppercase leading-none mt-2" style={{ ...cond, color: T.ash }}>{next.title}</div>
                  <div className="text-[12px] mt-2" style={{ ...body, color: T.ashDim }}>
                    {[next.fieldName || next.venueName, next.startTime ? formatTimeStr(next.startTime) : null, displayPrice(next.price)].filter(Boolean).join(" · ")}
                  </div>
                </div>
                <div className="text-right flex-shrink-0">
                  <div className="text-[44px] font-bold leading-none" style={{ ...cond, color: T.ash }}>{isToday ? "Now" : daysOut}</div>
                  <div className="text-[10px] font-semibold uppercase mt-1" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.08em" }}>{isToday ? "today" : daysOut === 1 ? "day out" : "days out"}</div>
                </div>
              </button>
              <div style={{ padding: "0 18px" }}>
                <CapacityBar booked={next.bookedCount} cap={cap} segments={20} />
                <div className="flex justify-between mt-2 text-[12px]" style={{ ...body, color: T.ashDim }}>
                  <span><b style={{ color: T.ash }}>{next.bookedCount || 0}</b>{cap ? ` of ${cap}` : ""} booked</span>
                  <span>{next.interestCount || 0} interested</span>
                </div>
              </div>
              <div className="grid grid-cols-3 mt-4" style={{ borderTop: `1px solid ${T.line}` }}>
                <div className="px-4 py-3 min-w-0">
                  <div className="text-[10px] font-semibold uppercase leading-none" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.08em" }}>Collected</div>
                  <div className="text-[22px] font-bold leading-none mt-1.5 truncate" style={{ ...cond, color: T.ash }}>{nextBookingsLoading ? "…" : formatMoney(paidTakeCents(nextBookings))}</div>
                </div>
                <div className="px-4 py-3 min-w-0" style={{ borderLeft: `1px solid ${T.line}` }}>
                  <div className="text-[10px] font-semibold uppercase leading-none" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.08em" }}>{eventNeedsWaivers(next) ? "Waivers" : "Booked"}</div>
                  <div className="text-[22px] font-bold leading-none mt-1.5" style={{ ...cond, color: T.ash }}>
                    {nextBookingsLoading || (eventNeedsWaivers(next) && nextSigsLoading) ? "…" : eventNeedsWaivers(next) ? <>{nextBookings.length - missingWaivers}<span style={{ color: T.ashFaint, fontSize: 16 }}>/{nextBookings.length}</span></> : nextBookings.length}
                  </div>
                </div>
                <div className="px-4 py-3 min-w-0" style={{ borderLeft: `1px solid ${T.line}` }}>
                  <div className="text-[10px] font-semibold uppercase leading-none" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.08em" }}>Checked in</div>
                  <div className="text-[22px] font-bold leading-none mt-1.5" style={{ ...cond, color: T.ash }}>{nextBookingsLoading ? "…" : checkedInCount}</div>
                </div>
              </div>
              <div className="flex gap-2 px-3 pb-3">
                {isToday ? (
                  <button onClick={() => onOpenCheckIn(next)} className="flex-1 flex items-center justify-center gap-2 text-[14px] font-semibold transition-transform duration-100 active:scale-[0.98]" style={{ ...body, minHeight: 48, borderRadius: 12, background: T.accent, color: T.onAccent }}>
                    <ScanLine size={18} /> Start check-in
                  </button>
                ) : (
                  <button onClick={() => onOpenEvent(next)} className="flex-1 text-[14px] font-semibold transition-transform duration-100 active:scale-[0.98]" style={{ ...body, minHeight: 48, borderRadius: 12, background: T.accent, color: T.onAccent }}>
                    Open event
                  </button>
                )}
                <button onClick={() => onOpenRoster(next)} className="flex-1 text-[14px] font-semibold transition-transform duration-100 active:scale-[0.98]" style={{ ...body, minHeight: 48, borderRadius: 12, border: `1px solid ${T.line}`, color: T.ash }}>
                  Roster
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-3 p-6 flex flex-col items-center text-center" style={card}>
              <Calendar size={22} color={T.ashDim} className="mb-2" />
              <div className="text-[14px] font-semibold mb-1" style={{ ...body, color: T.ash }}>No upcoming events</div>
              <p className="text-[12px] mb-4" style={{ ...body, color: T.ashDim }}>Create one: add the date and price, and publish when you're ready.{isOrganizer && !profile?.payoutsEnabled ? " Set up payouts first: every event needs them to publish." : ""}</p>
              <PrimaryButton onClick={onCreateEvent} tone="accent">Create an event</PrimaryButton>
            </div>
          )
        )}

        </div>
        <div className="empty:hidden min-w-0 lg:[&>*:first-child]:!mt-0 lg:row-span-2">
        {/* Needs attention */}
        {attention.length > 0 && (
          <>
            <div className="flex items-center justify-between" style={{ minHeight: 44, paddingTop: 20, paddingBottom: 6 }}>
              <div className="text-[20px] font-bold uppercase leading-none" style={{ ...cond, color: T.ash }}>Needs attention</div>
              <Pill label={`${attention.length} ${attention.length === 1 ? "item" : "items"}`} tone="accent" />
            </div>
            <div style={card}>
              {attention.map((a, i) => {
                const Icon = a.icon;
                const Tag = a.onClick ? "button" : "div";
                return (
                  <Tag
                    key={a.key}
                    onClick={a.onClick || undefined}
                    className={`w-full flex items-center gap-3 text-left ${a.onClick ? "transition-transform duration-100 active:scale-[0.99]" : ""}`}
                    style={{ padding: "12px 14px", minHeight: 60, borderTop: i ? `1px solid ${T.line}` : "none" }}
                  >
                    <span className="flex items-center justify-center flex-shrink-0" style={{ width: 36, height: 36, borderRadius: 10, background: toneBg(a.tone) }}>
                      <Icon size={18} color={toneColor(a.tone)} />
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-[14px] font-semibold" style={{ ...body, color: T.ash }}>{a.title}</span>
                      <span className="block text-[12px]" style={{ ...body, color: T.ashDim }}>{a.sub}</span>
                    </span>
                    {a.onClick && <ChevronRight size={16} color={T.ashFaint} className="flex-shrink-0" />}
                  </Tag>
                );
              })}
            </div>
          </>
        )}

        </div>
        <div className="empty:hidden min-w-0 lg:[&>*:first-child]:!mt-0">
        {/* Coming up after the next one */}
        {upcoming.length > 1 && (
          <>
            <SectionHead title="Coming up" actionLabel="All events" onAction={onOpenEventsList} />
            <div className="flex flex-col gap-2">
              {upcoming.slice(1, 4).map((ev) => (
                <button key={ev.id} onClick={() => onOpenEvent(ev)} className="w-full flex items-center gap-3 text-left transition-transform duration-100 active:scale-[0.98]" style={{ ...card, padding: "10px 14px 10px 10px" }}>
                  <DateBlock date={ev.date} />
                  <span className="flex-1 min-w-0">
                    <span className="block text-[14px] font-semibold truncate" style={{ ...body, color: T.ash }}>{ev.title}</span>
                    <span className="block text-[12px] truncate" style={{ ...body, color: T.ashDim }}>{[ev.fieldName || ev.venueName, displayPrice(ev.price)].filter(Boolean).join(" · ")}</span>
                  </span>
                  <span className="text-[18px] font-bold flex-shrink-0" style={{ ...cond, color: T.ash }}>
                    {ev.bookedCount || 0}{typeof ev.maxCapacity === "number" ? <span style={{ color: T.ashFaint }}>/{ev.maxCapacity}</span> : ""}
                  </span>
                </button>
              ))}
            </div>
          </>
        )}

        </div>
        <div className="empty:hidden min-w-0 lg:[&>*:first-child]:!mt-0">
        {(myFields.length > 0 || isOrganizer) && (
          <button onClick={onOpenAnalytics} className="w-full mt-4 flex items-center gap-3 text-left transition-transform duration-100 active:scale-[0.98]" style={{ ...card, padding: "12px 14px", minHeight: 60 }}>
            <span className="flex items-center justify-center flex-shrink-0" style={{ width: 36, height: 36, borderRadius: 10, background: T.panelAlt }}>
              <TrendingUp size={18} color={T.ash} />
            </span>
            <span className="flex-1">
              <span className="block text-[14px] font-semibold" style={{ ...body, color: T.ash }}>Analytics</span>
              <span className="block text-[12px]" style={{ ...body, color: T.ashDim }}>Revenue, check-in rate and returning players</span>
            </span>
            <ChevronRight size={16} color={T.ashFaint} />
          </button>
        )}

        {/* Recent activity */}
        {!activityLoading && activity.length > 0 && (
          <>
            <SectionHead title="Recent activity" />
            <div style={card}>
              {activity.map((a, i) => {
                const ev = events.find((e) => e.id === a.eventId);
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setSelectedActivity(a)}
                    className="w-full text-left flex items-center gap-3 transition-transform duration-100 active:scale-[0.99]"
                    style={{ padding: "12px 14px", minHeight: 52, borderTop: i ? `1px solid ${T.line}` : "none" }}
                  >
                    <FileSignature size={16} color={T.good} className="flex-shrink-0" />
                    <div className="flex-1 min-w-0 text-[13px]" style={{ ...body, color: T.ashDim }}>
                      <span style={{ fontWeight: 600, color: T.ash }}>{a.signedName}</span> {a.guardianAbsent ? "confirmed they're not playing at" : isVenueSig(a) ? "signed the venue waiver for" : "signed the waiver for"} {ev?.title || "an event"}
                    </div>
                    {a.signedAt && (
                      <div className="text-[10px] flex-shrink-0" style={{ ...mono, color: T.ashFaint }}>{timeAgo(a.signedAt)}</div>
                    )}
                  </button>
                );
              })}
            </div>
          </>
        )}

        </div>
        <div className="empty:hidden min-w-0 lg:[&>*:first-child]:!mt-0 lg:col-span-3">
        {/* Fields */}
        {showFieldsSection && (
          <>
            <SectionHead title={myFields.length === 1 ? "My field" : "My fields"} actionLabel="+ Claim a field" onAction={onOpenClaim} />
            {myFieldsLoading ? (
              <div className="text-[13px] py-6 text-center" style={{ ...body, color: T.ashFaint }}>Loading…</div>
            ) : myFields.length === 0 ? (
              <div className="p-6 flex flex-col items-center text-center" style={card}>
                <Shield size={22} color={T.ashDim} className="mb-2" />
                <div className="text-[14px] font-semibold mb-1" style={{ ...body, color: T.ash }}>No fields claimed yet</div>
                <p className="text-[12px] mb-4" style={{ ...body, color: T.ashDim }}>Find your field and claim it to start managing events.</p>
                <PrimaryButton onClick={onOpenClaim} tone="accent">Claim a field</PrimaryButton>
              </div>
            ) : (
              <div className="flex flex-col gap-2 lg:grid lg:grid-cols-3 lg:gap-3">
                {myFields.map((f) => (
                  <button
                    key={f.id}
                    onClick={() => onOpenField(f.id)}
                    className="w-full flex items-center gap-3 text-left transition-transform duration-100 active:scale-[0.98]"
                    style={{ ...card, padding: "12px 14px", minHeight: 60 }}
                  >
                    <MapPin size={18} color={T.accent} className="flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="text-[15px] font-semibold truncate" style={{ ...body, color: T.ash }}>{f.name}</div>
                      <div className="text-[12px]" style={{ ...body, color: T.ashFaint }}>{f.city}</div>
                    </div>
                    <ChevronRight size={16} color={T.ashFaint} />
                  </button>
                ))}
              </div>
            )}
          </>
        )}
        </div>
      </div>

      {selectedActivity && (
        <SignedWaiverModal
          activity={selectedActivity}
          event={events.find((e) => e.id === selectedActivity.eventId)}
          onClose={() => setSelectedActivity(null)}
        />
      )}
    </div>
  );
}

// Lowercase, trim, and collapse punctuation/whitespace so "Black Ops
// Paintball & Airsoft" and a differently-punctuated variant would be
// treated the same — used only to flag same-name-different-location
// collisions in the claim flow, not for search or display.
function normalizeFieldName(name) {
  return (name || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/* ---------- Claim a field ---------- */
function ClaimFieldScreen({ onBack, allFields, allFieldsLoading, ownerId, ownerEmail, claimField, requestClaimCode, verifyWebsiteClaim, requestEmailClaim, verifyEmailClaim, onClaimed }) {
  const [search, setSearch] = useState("");
  const [claimingId, setClaimingId] = useState(null);
  const [error, setError] = useState("");
  const [pendingMsg, setPendingMsg] = useState("");

  // Website-verification sub-flow — opened instead of claiming directly
  // when the claiming account's email doesn't match the field's domain
  // (or there's no domain on file at all) but the field does have a real
  // site to prove ownership of.
  const [verifyField, setVerifyField] = useState(null);
  const [verifyCode, setVerifyCode] = useState("");
  const [verifyWebsiteUrl, setVerifyWebsiteUrl] = useState("");
  const [verifyLoading, setVerifyLoading] = useState(false);
  const [verifyError, setVerifyError] = useState("");

  // Email-code sub-flow — for fields flagged emailClaimEnabled: the server
  // emails a 6-digit code to the invited address, and entering it claims
  // the field.
  const [emailField, setEmailField] = useState(null);
  const [emailSentTo, setEmailSentTo] = useState("");
  const [emailCode, setEmailCode] = useState("");
  const [emailLoading, setEmailLoading] = useState(false);
  const [emailError, setEmailError] = useState("");

  // Same exclusion the players app applies: a relocated, closed, or
  // airsoft-less field has nothing an owner could legitimately claim —
  // it either isn't the field's current home, doesn't exist as a business
  // anymore, or was never really an airsoft venue to begin with.
  const nameCounts = useMemo(() => {
    const counts = {};
    for (const f of allFields) {
      const key = normalizeFieldName(f.name);
      counts[key] = (counts[key] || 0) + 1;
    }
    return counts;
  }, [allFields]);

  const filtered = allFields
    .filter((f) => !["relocated", "closed", "no-airsoft", "delisted"].includes(f.status))
    .filter((f) => {
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return f.name.toLowerCase().includes(q) || (f.city || "").toLowerCase().includes(q);
    });

  const startWebsiteVerification = async (field) => {
    setVerifyError("");
    setVerifyCode("");
    setVerifyWebsiteUrl(field.website || "");
    setVerifyField(field);
    try {
      const codeRes = await requestClaimCode(field.id);
      setVerifyCode(codeRes.code);
      setVerifyWebsiteUrl(codeRes.website || field.website || "");
    } catch (err) {
      setVerifyError(err.message || "Couldn't start website verification — try again.");
    }
  };

  // Returns true if a code was sent (modal opened), false if this account's
  // email isn't the invited one. Real errors (rate limit, send failure)
  // surface in the claim screen's normal error line via the throw.
  const startEmailVerification = async (field) => {
    const res = await requestEmailClaim(field.id);
    if (!res?.eligible) return false;
    setEmailError("");
    setEmailCode("");
    setEmailSentTo(res.sentTo || ownerEmail || "");
    setEmailField(field);
    return true;
  };

  const handleResendEmailCode = async () => {
    if (!emailField) return;
    setEmailLoading(true);
    setEmailError("");
    try {
      const res = await requestEmailClaim(emailField.id);
      if (res?.eligible) setEmailSentTo(res.sentTo || emailSentTo);
    } catch (err) {
      setEmailError(err.message || "Couldn't resend the code — try again.");
    } finally {
      setEmailLoading(false);
    }
  };

  const handleVerifyEmail = async () => {
    if (!emailField) return;
    setEmailLoading(true);
    setEmailError("");
    try {
      const res = await verifyEmailClaim(emailField.id, emailCode);
      if (res.verified) {
        const fieldId = emailField.id;
        setEmailField(null);
        onClaimed(fieldId);
      } else if (res.reason === "expired") {
        setEmailError("That code expired — tap Send a new code.");
      } else if (res.reason === "too-many-attempts") {
        setEmailError("Too many tries — tap Send a new code.");
      } else {
        setEmailError("That code doesn't match — check the email and try again.");
      }
    } catch (err) {
      setEmailError(err.message || "Couldn't verify — try again.");
    } finally {
      setEmailLoading(false);
    }
  };

  const handleClaim = async (field) => {
    setClaimingId(field.id);
    setError("");
    setPendingMsg("");
    try {
      const hasCollision = nameCounts[normalizeFieldName(field.name)] > 1;
      const result = await claimField(field, ownerEmail, ownerId, hasCollision);
      if (result === "claimed" || result === "claimed-unverified") {
        onClaimed(field.id);
      } else if (result === "pending") {
        setPendingMsg("This field's name matches another listing elsewhere, so we're holding your claim for a quick check before it's activated.");
      } else if (result === "verify-own-email") {
        setPendingMsg(`We sent a verification link to ${ownerEmail}. Open it to confirm this address is yours, then tap Claim again.`);
      } else if (result === "verify-website") {
        await startWebsiteVerification(field);
      } else if (result === "verify-email") {
        const started = await startEmailVerification(field);
        if (!started) {
          // This account's email isn't the invited one — fall back to the
          // normal website route if the field has a site, else explain.
          if (field.website) {
            await startWebsiteVerification(field);
          } else {
            setError("This field was set up for a different email address. Sign in with the address it was sent to, or reach out and we'll sort it out.");
          }
        }
      }
    } catch (err) {
      setError(err.message || "Couldn't claim that field — try again.");
    } finally {
      setClaimingId(null);
    }
  };

  const handleVerifyWebsite = async () => {
    if (!verifyField) return;
    setVerifyLoading(true);
    setVerifyError("");
    try {
      const res = await verifyWebsiteClaim(verifyField.id);
      if (res.verified) {
        const fieldId = verifyField.id;
        setVerifyField(null);
        onClaimed(fieldId);
      } else {
        setVerifyError("Didn't find that code on your site yet — make sure the page is saved and live, then try again.");
      }
    } catch (err) {
      setVerifyError(err.message || "Couldn't verify — try again.");
    } finally {
      setVerifyLoading(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto pb-24" style={{ ...flatBg }}>
      <div className="desk-head px-6 pt-2 pb-4 flex items-center" style={{ borderBottom: `1px solid ${T.line}` }}>
        <button onClick={onBack} className="w-9 h-9 -ml-2 flex items-center justify-center transition-transform duration-100 active:scale-90">
          <ChevronLeft size={20} color={T.ash} />
        </button>
        <h1 className="flex-1 text-center text-[18px] font-semibold mr-9" style={{ ...display, color: T.ash }}>Claim a Field</h1>
      </div>

      <div className="px-6 pt-4">
        <div className="mb-4 flex items-center gap-2 px-3 py-2.5" style={{ border: `1px solid ${T.line}`, background: T.panel, borderRadius: 4 }}>
          <Search size={15} color={T.ashFaint} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by field name or city"
            className="flex-1 text-[13px] bg-transparent outline-none"
            style={{ ...body, color: T.ash }}
          />
        </div>

        {error && <p className="text-[12px] mb-3" style={{ ...body, color: T.alert }}>{error}</p>}
        {pendingMsg && <p className="text-[12px] mb-3" style={{ ...body, color: T.good }}>{pendingMsg}</p>}

        {allFieldsLoading ? (
          <div className="text-[13px] py-6 text-center" style={{ ...body, color: T.ashFaint }}>Loading fields…</div>
        ) : (
          filtered.map((f) => {
            const isClaimed = f.claimed === true;
            const isPending = f.claimPending === true;
            return (
              <div key={f.id} className="mb-3 p-4 flex items-center gap-3" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
                <div className="flex-1">
                  <div className="text-[14px] font-semibold" style={{ ...display, color: T.ash }}>{f.name}</div>
                  <div className="text-[12px]" style={{ ...body, color: T.ashFaint }}>{f.city}</div>
                  {nameCounts[normalizeFieldName(f.name)] > 1 && !isClaimed && !isPending && (
                    <div className="text-[10px] mt-0.5" style={{ ...body, color: T.alert }}>
                      Another field elsewhere is also named "{f.name}" — double check this is {f.city}.
                    </div>
                  )}
                  {!isClaimed && !isPending && (
                    <div className="text-[10px] mt-0.5" style={{ ...body, color: T.ashFaint }}>
                      {f.emailClaimEnabled
                        ? `Claim with the email address you were invited with — we'll send a 6-digit code to confirm it's you${f.website ? " (or verify your site instead if that's not your address)" : ""}`
                        : f.ownerEmailDomain
                        ? `Verified instantly with an @${f.ownerEmailDomain} email${f.website ? " — or verify your site instead if that's not your address" : ""}`
                        : f.website
                        ? "No matching email on file — verify instantly by proving you control the field's website"
                        : nameCounts[normalizeFieldName(f.name)] > 1
                        ? "No website on file and the name matches another listing — claim will be held for a quick manual check"
                        : "No website on file — claims instantly, flagged for review if ever disputed"}
                    </div>
                  )}
                </div>
                {isClaimed ? (
                  <span className="text-[11px] font-medium" style={{ ...body, color: T.ashFaint }}>Already claimed</span>
                ) : isPending ? (
                  <span className="text-[11px] font-medium" style={{ ...body, color: T.accent }}>Pending Review</span>
                ) : (
                  <button
                    onClick={() => handleClaim(f)}
                    disabled={claimingId === f.id}
                    className="px-3 py-2 text-[12px] font-semibold flex-shrink-0 transition-transform duration-100 active:scale-95"
                    style={{ ...display, background: T.ash, color: T.onAsh, borderRadius: T.rPill, boxShadow: T.shadowMd, opacity: claimingId === f.id ? 0.6 : 1 }}
                  >
                    {claimingId === f.id ? "…" : "Claim"}
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>

      {emailField && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center px-4 pb-4 sm:pb-0" style={{ background: "rgba(0,0,0,0.5)" }}>
          <div className="w-full sm:max-w-md p-6" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
            <h2 className="text-[16px] font-semibold mb-2" style={{ ...display, color: T.ash }}>Claim {emailField.name}</h2>
            <p className="text-[12px] mb-3" style={{ ...body, color: T.ashFaint }}>
              We emailed a 6-digit code to {emailSentTo}. Enter it below to confirm it's you. It expires in 15 minutes.
            </p>
            <input
              value={emailCode}
              onChange={(e) => setEmailCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="000000"
              className="w-full mb-3 px-3 py-2 text-center text-[20px] font-mono tracking-widest outline-none"
              style={{ background: T.bg, borderRadius: 4, border: `1px solid ${T.line}`, color: T.ash }}
            />
            {emailError && <p className="text-[12px] mb-3" style={{ ...body, color: T.alert }}>{emailError}</p>}
            <div className="flex gap-2 mb-2">
              <button
                onClick={() => setEmailField(null)}
                className="flex-1 px-3 py-2.5 text-[13px] font-semibold transition-transform duration-100 active:scale-95"
                style={{ ...display, background: "transparent", color: T.ashFaint, border: `1px solid ${T.line}`, borderRadius: T.rPill }}
              >
                Cancel
              </button>
              <button
                onClick={handleVerifyEmail}
                disabled={emailLoading || emailCode.length !== 6}
                className="flex-1 px-3 py-2.5 text-[13px] font-semibold transition-transform duration-100 active:scale-95"
                style={{ ...display, background: T.ash, color: T.onAsh, borderRadius: T.rPill, boxShadow: T.shadowMd, opacity: emailLoading || emailCode.length !== 6 ? 0.6 : 1 }}
              >
                {emailLoading ? "Checking…" : "Verify & claim"}
              </button>
            </div>
            <button
              onClick={handleResendEmailCode}
              disabled={emailLoading}
              className="w-full text-[12px] py-1.5"
              style={{ ...body, color: T.accent, background: "transparent" }}
            >
              Send a new code
            </button>
          </div>
        </div>
      )}

      {verifyField && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center px-4 pb-4 sm:pb-0" style={{ background: "rgba(0,0,0,0.5)" }}>
          <div className="w-full sm:max-w-md p-6" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
            <h2 className="text-[16px] font-semibold mb-2" style={{ ...display, color: T.ash }}>Verify {verifyField.name}</h2>
            <p className="text-[12px] mb-3" style={{ ...body, color: T.ashFaint }}>
              Paste the code below anywhere on your site's homepage ({verifyWebsiteUrl || verifyField.website}), save it live, then come back and tap Verify. No manual review needed once it's found.
            </p>
            {verifyCode ? (
              <div className="mb-3 px-3 py-2 text-center text-[15px] font-mono select-all" style={{ background: T.bg, borderRadius: 4, border: `1px solid ${T.line}`, color: T.ash }}>
                {verifyCode}
              </div>
            ) : (
              <div className="text-[12px] mb-3" style={{ ...body, color: T.ashFaint }}>Generating your code…</div>
            )}
            {verifyError && <p className="text-[12px] mb-3" style={{ ...body, color: T.alert }}>{verifyError}</p>}
            <div className="flex gap-2">
              <button
                onClick={() => setVerifyField(null)}
                className="flex-1 px-3 py-2.5 text-[13px] font-semibold transition-transform duration-100 active:scale-95"
                style={{ ...display, background: "transparent", color: T.ashFaint, border: `1px solid ${T.line}`, borderRadius: T.rPill }}
              >
                Cancel
              </button>
              <button
                onClick={handleVerifyWebsite}
                disabled={verifyLoading || !verifyCode}
                className="flex-1 px-3 py-2.5 text-[13px] font-semibold transition-transform duration-100 active:scale-95"
                style={{ ...display, background: T.ash, color: T.onAsh, borderRadius: T.rPill, boxShadow: T.shadowMd, opacity: verifyLoading || !verifyCode ? 0.6 : 1 }}
              >
                {verifyLoading ? "Checking…" : "I've added it — Verify"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- Field profile editing ---------- */
const PRESET_AMENITIES = ["Pro Shop", "Chrono Station", "HPA Refills", "Rentals Available", "Parking", "Restrooms", "Food/Drinks", "Accepts Credit/Debit Cards"];

// The real landing page when an owner taps into one of their fields —
// a summary with real numbers, not straight into the edit form. Editing
// lives one tap away via the pencil icon in the header.
function FieldOverviewScreen({ field, events, eventsLoading, onBack, onEdit, onOpenEvent, onCreateEvent }) {
  const isDesktop = useIsDesktop();
  const [showDtbQr, setShowDtbQr] = useState(false);
  const [dtbQrUrl, setDtbQrUrl] = useState(null);
  const [shareState, setShareState] = useState(null);
  const handleShare = async () => {
    const result = await shareFieldLink(field);
    if (result === "copied") {
      setShareState("copied");
      setTimeout(() => setShareState(null), 2000);
    }
  };

  const fieldEvents = events.filter((e) => e.fieldId === field.id && !e.deleted);
  const today = new Date().toISOString().slice(0, 10);
  const upcoming = fieldEvents.filter((e) => !e.draft && (e.endDate || e.date) >= today).sort((a, b) => a.date.localeCompare(b.date));
  const totalInterest = fieldEvents.reduce((sum, e) => sum + (e.interestCount || 0), 0);
  const totalBooked = fieldEvents.reduce((sum, e) => sum + (e.bookedCount || 0), 0);
  // Summed only across real upcoming, non-canceled events — counting a
  // canceled event's would-have-been revenue here would be genuinely
  // misleading, not just imprecise.
  const totalProjectedRevenue = upcoming.reduce((sum, e) => {
    if (e.canceled) return sum;
    const p = parsePrice(e.price);
    const cap = typeof e.maxCapacity === "number" ? e.maxCapacity : parseInt(e.maxCapacity, 10);
    return sum + (p && cap ? p * cap : 0);
  }, 0);

  const handleShowDtbQr = () => {
    if (!dtbQrUrl) {
      QRCode.toDataURL("atlas:redeem:dtb", { width: 280, margin: 4, color: { dark: "#111315", light: "#FFFFFF" } }).then(setDtbQrUrl);
    }
    setShowDtbQr(true);
  };

  return (
    <div className="h-full overflow-y-auto pb-24" style={{ ...flatBg }}>
      <div className="desk-head px-6 pt-2 pb-4 flex items-center" style={{ borderBottom: `1px solid ${T.line}` }}>
        <button onClick={onBack} className="w-9 h-9 -ml-2 flex items-center justify-center transition-transform duration-100 active:scale-90">
          <ChevronLeft size={20} color={T.ash} />
        </button>
        <h1 className="flex-1 text-center text-[16px] font-semibold truncate px-2" style={{ ...display, color: T.ash }}>{field.name}</h1>
        <button onClick={handleShare} className="w-9 h-9 flex items-center justify-center transition-transform duration-100 active:scale-90" title="Copy this field's Atlas link">
          {shareState === "copied" ? <Check size={16} color={T.good} /> : <Share2 size={16} color={T.ash} />}
        </button>
      </div>
      {shareState === "copied" && (
        <div className="px-6 pt-2 text-[11px] text-center" style={{ ...body, color: T.good }}>
          Field link copied — paste it anywhere.
        </div>
      )}

      <div className="px-6 pt-4">
        <DeskSections desktop={isDesktop} heads={DESK_HEADS}>
        {(() => {
          const gaps = fieldCompletenessGaps(field);
          if (gaps.length === 0) return null;
          const list = gaps.length > 1 ? `${gaps.slice(0, -1).join(", ")} and ${gaps[gaps.length - 1]}` : gaps[0];
          return (
            <button
              onClick={onEdit}
              className="w-full mb-4 p-3 flex items-center gap-3 text-left transition-transform duration-100 active:scale-[0.98]"
              style={{ background: "rgba(21,84,184,0.08)", border: `1px solid ${T.accent}`, borderRadius: 6 }}
            >
              <ImageIcon size={16} color={T.accent} style={{ flexShrink: 0 }} />
              <div className="text-[12px]" style={{ ...body, color: T.ashDim }}>
                <span style={{ fontWeight: 600, color: T.accent }}>{gaps.length} thing{gaps.length === 1 ? "" : "s"} left</span> to finish this field's profile — missing {list}. Amenities, rules, and chrono limits fall back to Atlas's own placeholder text (tagged as such) until you add your field's real info.
              </div>
            </button>
          );
        })()}
        <div className="flex items-center gap-3 mb-4">
          {field.imageUrl ? (
            <div className="w-12 h-12 flex-shrink-0" style={{ backgroundImage: `url("${field.imageUrl}")`, backgroundSize: "cover", backgroundPosition: "center", borderRadius: 8 }} />
          ) : (
            <div className="w-12 h-12 flex-shrink-0 flex items-center justify-center" style={{ background: T.panelAlt, borderRadius: 8 }}>
              <ImageIcon size={18} color={T.ashFaint} />
            </div>
          )}
          <div>
            <div className="text-[15px] font-semibold" style={{ ...display, color: T.ash }}>{field.name}</div>
            {field.city && <div className="text-[12px]" style={{ ...body, color: T.ashFaint }}>{field.city}</div>}
          </div>
        </div>

        <div className="flex gap-2 mb-5">
          <button
            onClick={onEdit}
            className="flex-1 py-2.5 flex items-center justify-center gap-2 transition-transform duration-100 active:scale-[0.98]"
            style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}
          >
            <Pencil size={14} color={T.ash} />
            <span className="text-[13px] font-semibold" style={{ ...body, color: T.ash }}>Edit Field Profile</span>
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 mb-5">
          <div className="p-3 text-center" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
            <div className="text-[18px] font-semibold" style={{ ...display, color: T.ash }}>{eventsLoading ? "…" : upcoming.length}</div>
            <div className="text-[10px]" style={{ ...body, color: T.ashFaint }}>Upcoming</div>
          </div>
          <div className="p-3 text-center" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
            <div className="text-[18px] font-semibold" style={{ ...display, color: T.good }}>{eventsLoading ? "…" : totalBooked}</div>
            <div className="text-[10px]" style={{ ...body, color: T.ashFaint }}>Reserved</div>
          </div>
          <div className="p-3 text-center" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
            <div className="text-[18px] font-semibold" style={{ ...display, color: T.ash }}>{eventsLoading ? "…" : totalInterest}</div>
            <div className="text-[10px]" style={{ ...body, color: T.ashFaint }}>Interested</div>
          </div>
        </div>

        {!eventsLoading && totalProjectedRevenue > 0 && (
          <div className="p-3 mb-5" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
            <div className="text-[12px]" style={{ ...body, color: T.ashDim }}>
              Projected Revenue (Gross, Upcoming): <span style={{ fontWeight: 600, color: T.accent }}>${totalProjectedRevenue.toFixed(2)}</span> — summed across this field's upcoming events at full capacity, not a real payment yet
            </div>
          </div>
        )}

        <div className="flex items-center justify-between mb-2">
          <Eyebrow>Upcoming Events</Eyebrow>
          <button onClick={() => onCreateEvent(field)} className="text-[12px] font-semibold transition-transform duration-100 active:scale-95" style={{ ...body, color: T.accent }}>+ New Event</button>
        </div>
        {eventsLoading ? (
          <p className="text-[13px] py-4 text-center" style={{ ...body, color: T.ashFaint }}>Loading…</p>
        ) : upcoming.length === 0 ? (
          <p className="text-[12px] mb-5" style={{ ...body, color: T.ashFaint }}>No upcoming published events.</p>
        ) : (
          <div className="flex flex-col gap-2 mb-5">
            {upcoming.map((ev) => (
              <button key={ev.id} onClick={() => onOpenEvent(ev)} className="p-3 flex items-center justify-between text-left transition-transform duration-100 active:scale-95" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
                <div>
                  <div className="text-[13px] font-semibold" style={{ ...display, color: T.ash }}>{ev.title}</div>
                  <div className="text-[11px]" style={{ ...body, color: T.ashFaint }}>{ev.date}</div>
                </div>
                <ChevronRight size={16} color={T.ashFaint} />
              </button>
            ))}
          </div>
        )}

        {field.id === "the-compound" && (
          <>
            <Eyebrow>DTB Patch</Eyebrow>
            <p className="text-[11px] mb-2 -mt-1" style={{ ...body, color: T.ashFaint }}>
              Real players earn this automatically after 3 real check-ins here — this QR is a special, faster way to hand it to someone in person.
            </p>
            {!showDtbQr ? (
              <button onClick={handleShowDtbQr} className="w-full py-3 flex items-center justify-center gap-2 transition-transform duration-100 active:scale-[0.98]" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
                <QrCode size={16} color={T.ashDim} />
                <span className="text-[13px] font-medium" style={{ ...body, color: T.ash }}>Show DTB QR</span>
              </button>
            ) : (
              <div className="p-4 flex flex-col items-center" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
                <button onClick={() => setShowDtbQr(false)} className="self-end -mt-1 -mr-1 w-7 h-7 flex items-center justify-center transition-transform duration-100 active:scale-90">
                  <X size={16} color={T.ashFaint} />
                </button>
                {dtbQrUrl ? (
                  <img src={dtbQrUrl} alt="DTB redemption code" className="w-56 h-56" />
                ) : (
                  <div className="w-56 h-56 flex items-center justify-center" style={{ color: T.ashFaint }}>Generating…</div>
                )}
                <p className="text-[11px] text-center mt-2" style={{ ...body, color: T.ashFaint }}>Have them scan this from their own Profile → Scan a Code.</p>
              </div>
            )}
          </>
        )}
        </DeskSections>
      </div>
    </div>
  );
}

/* ---------- Gifted free-entry vouchers (2026-10-24) ---------- */
// Lives at the top of a field's manage page: how many gifts are left this
// month, the button to give one, and this month's gifts with their status.
function FreeEntryGiftsCard({ field, profile }) {
  const { gifts, giftsLoading, remaining } = useVoucherGifts(field.id);
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState("");

  return (
    <div className="mb-5">
      <Eyebrow>Free Entry Vouchers</Eyebrow>
      <div className="p-4" style={{ background: T.panel, borderRadius: 12, boxShadow: T.shadowMd }}>
        <p className="text-[13px] mb-3" style={{ ...body, color: T.ashDim }}>
          Give any Atlas player one free entry to any event here, whatever the ticket price. You pick when it expires.
        </p>
        <div className="flex items-center justify-between gap-3">
          <div className="text-[12px] font-semibold" style={{ ...mono, color: remaining > 0 ? T.ash : T.alert }}>
            {giftsLoading ? "…" : `${remaining} of ${GIFT_MONTHLY_CAP} left this month`}
          </div>
          <button
            onClick={() => { setToast(""); setOpen(true); }}
            disabled={giftsLoading || remaining <= 0}
            className="px-4 py-2 text-[12px] font-semibold flex items-center gap-1.5 transition-transform duration-100 active:scale-95"
            style={{ ...display, background: T.accent, color: T.onAccent, borderRadius: T.rPill, opacity: giftsLoading || remaining <= 0 ? 0.5 : 1 }}
          >
            <Ticket size={13} /> Gift a Free Entry
          </button>
        </div>
        {toast && <p className="text-[12px] mt-3" style={{ ...body, color: T.good }}>{toast}</p>}
        {gifts.length > 0 && (
          <div className="mt-3 pt-3" style={{ borderTop: `1px solid ${T.line}` }}>
            {gifts.map((g) => (
              <div key={g.id} className="py-1.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[13px] font-medium truncate" style={{ ...body, color: T.ash }}>{g.callsign || "Player"}</div>
                  <div className="text-[11px]" style={{ ...body, color: T.ashFaint }}>
                    Given {formatShortDate(g.giftedAt)} · expires {formatShortDate(g.expiresAt)}
                  </div>
                </div>
                <span
                  className="text-[9px] font-semibold px-1.5 py-0.5 flex-shrink-0"
                  style={{ ...mono, color: g.redeemedAt ? T.good : T.ashDim, border: `1px solid ${g.redeemedAt ? T.good : T.line}`, borderRadius: T.rPill }}
                  title={g.redeemedEventTitle || undefined}
                >
                  {g.redeemedAt ? "USED" : "NOT USED YET"}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
      {open && (
        <GiftFreeEntryModal
          field={field}
          profile={profile}
          onClose={() => setOpen(false)}
          onGifted={(callsign) => { setOpen(false); setToast(`Free entry sent to ${callsign}.`); }}
        />
      )}
    </div>
  );
}

function GiftFreeEntryModal({ field, profile, onClose, onGifted }) {
  const [queryText, setQueryText] = useState("");
  const [results, setResults] = useState(null); // null = not searched yet
  const [searching, setSearching] = useState(false);
  const [picked, setPicked] = useState(null);
  const [expiresOn, setExpiresOn] = useState(() => dateInputFromToday(profile?.voucherExpirationDays || 365));
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const runSearch = async (e) => {
    e?.preventDefault();
    const q = queryText.trim();
    if (q.length < 2) { setError("Type at least 2 characters of a callsign, or a full email."); return; }
    setError("");
    setSearching(true);
    try {
      setResults(await searchPlayersForGift(field.id, q));
    } catch (err) {
      console.error("searchPlayersForGift failed:", err);
      setError(giftErrorMessage(err, "Search didn't work — try again."));
    } finally {
      setSearching(false);
    }
  };

  const handleGift = async () => {
    if (!picked) return;
    const expiresAtMs = endOfLocalDayMs(expiresOn);
    if (!expiresAtMs) { setError("Pick an expiration date after today."); return; }
    setError("");
    setBusy(true);
    try {
      await giftFreeEntry({ fieldId: field.id, uid: picked.uid, expiresAtMs, note });
      onGifted(picked.callsign);
    } catch (err) {
      console.error("giftFreeEntryVoucher failed:", err);
      setError(giftErrorMessage(err, "Couldn't send that free entry — try again, or reach out on Discord if it keeps happening."));
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 flex items-center justify-center px-6" style={{ background: "rgba(0,0,0,0.5)", zIndex: 2000 }} onClick={() => !busy && onClose()}>
      <div onClick={(e) => e.stopPropagation()} className="w-full p-5 overflow-y-auto" style={{ background: T.panel, borderRadius: 8, maxWidth: 360, maxHeight: "85vh" }}>
        <div className="flex items-center justify-between mb-1">
          <div className="text-[15px] font-semibold" style={{ ...display, color: T.ash }}>Gift a free entry</div>
          <button onClick={onClose} disabled={busy} className="w-8 h-8 -mr-2 flex items-center justify-center"><X size={18} color={T.ashDim} /></button>
        </div>
        <p className="text-[12px] mb-4" style={{ ...body, color: T.ashDim }}>
          Good for one person at any one event at {field.name}, at any ticket price.
        </p>

        {!picked ? (
          <>
            <form onSubmit={runSearch} className="flex gap-2 mb-3">
              <input
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder="Callsign or email"
                autoCapitalize="none"
                autoCorrect="off"
                className="flex-1 min-w-0 px-3 py-2.5 text-[14px] outline-none"
                style={{ ...body, background: T.panel, border: `1px solid ${T.line}`, borderRadius: 6, color: T.ash }}
              />
              <button type="submit" disabled={searching} className="px-3 flex items-center justify-center" style={{ background: T.ash, borderRadius: 6, opacity: searching ? 0.6 : 1 }} aria-label="Search">
                <Search size={16} color={T.onAsh} />
              </button>
            </form>
            {searching && <p className="text-[12px] mb-2" style={{ ...body, color: T.ashFaint }}>Searching…</p>}
            {results && !searching && results.length === 0 && (
              <p className="text-[12px] mb-2" style={{ ...body, color: T.ashFaint }}>
                No Atlas player found. Callsigns match from the start; emails have to be exact. They need an Atlas account first.
              </p>
            )}
            {results && results.map((r) => (
              <button
                key={r.uid}
                onClick={() => { setPicked(r); setError(""); }}
                className="w-full mb-2 p-2.5 flex items-center gap-3 text-left transition-transform duration-100 active:scale-[0.98]"
                style={{ border: `1px solid ${T.line}`, borderRadius: 8, background: T.panel }}
              >
                <div className="w-9 h-9 flex-shrink-0 overflow-hidden flex items-center justify-center" style={{ borderRadius: 999, background: T.tint }}>
                  {r.avatarUrl ? <img src={r.avatarUrl} alt="" className="w-full h-full" style={{ objectFit: "cover" }} /> : <Users size={16} color={T.ashFaint} />}
                </div>
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold truncate" style={{ ...body, color: T.ash }}>{r.callsign}</div>
                  {r.teamName && <div className="text-[11px] truncate" style={{ ...body, color: T.ashFaint }}>{r.teamName}</div>}
                </div>
              </button>
            ))}
          </>
        ) : (
          <>
            <div className="mb-4 p-2.5 flex items-center justify-between gap-3" style={{ background: T.tint, borderRadius: 8 }}>
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 flex-shrink-0 overflow-hidden flex items-center justify-center" style={{ borderRadius: 999, background: T.panel }}>
                  {picked.avatarUrl ? <img src={picked.avatarUrl} alt="" className="w-full h-full" style={{ objectFit: "cover" }} /> : <Users size={16} color={T.ashFaint} />}
                </div>
                <div className="text-[13px] font-semibold truncate" style={{ ...body, color: T.ash }}>{picked.callsign}</div>
              </div>
              <button onClick={() => setPicked(null)} disabled={busy} className="text-[12px] font-medium flex-shrink-0" style={{ ...body, color: T.accent }}>Change</button>
            </div>
            <TextField label="Expires on" type="date" value={expiresOn} onChange={setExpiresOn} />
            <TextField label="Note (optional)" value={note} onChange={(v) => setNote(v.slice(0, 140))} placeholder="Thanks for helping set up!" />
          </>
        )}

        {error && <p className="text-[12px] mb-3" style={{ ...body, color: T.alert }}>{error}</p>}

        {picked && (
          <div className="flex gap-2 mt-1">
            <button onClick={onClose} disabled={busy} className="flex-1 py-2.5 text-[13px] font-medium transition-transform duration-100 active:scale-95" style={{ ...body, border: `1px solid ${T.line}`, color: T.ashDim, borderRadius: T.rPill }}>
              Cancel
            </button>
            <button onClick={handleGift} disabled={busy} className="flex-1 py-2.5 text-[13px] font-semibold transition-transform duration-100 active:scale-95" style={{ ...display, background: T.accent, color: T.onAccent, borderRadius: T.rPill, opacity: busy ? 0.6 : 1 }}>
              {busy ? "Sending…" : "Send Free Entry"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Field patches (2026-10-27) ──────────────────────────────────────────────
// Owner-built unlockable patches for this field: create (art + name + 1–2
// rule templates, OR'd), see how close players are, hand one out manually to
// anyone who has checked in here, edit rules, retire. Stored at
// fields/{fieldId}/fieldPatches; players' apps unlock them on their own
// (retroactively — past check-ins count). Name and art can't be changed after
// creation (players who have it keep the original) — retire and add a new one.
const FIELD_PATCH_NAME_MAX = 40;
const FIELD_PATCH_DETAILS_MAX = 200;

function blankRule(type = "checkins") {
  return { type, count: 10, eventType: "TOURNAMENT", hour: 20, keywords: "", start: "", end: "" };
}

// UI rule -> stored rule: only the keys that type uses (the Firestore rules
// reject unknown keys), numbers as integers.
function cleanRule(r) {
  const out = { type: r.type, count: Math.round(Number(r.count)) };
  if (r.type === "event_type") out.eventType = r.eventType;
  if (r.type === "night") out.hour = Math.round(Number(r.hour));
  if (r.type === "keywords") out.keywords = String(r.keywords || "").split(",").map((k) => k.trim()).filter(Boolean).slice(0, 5);
  if (r.type === "date_range") { out.start = r.start; out.end = r.end; }
  return out;
}

function ruleToForm(r) {
  return { ...blankRule(r.type), ...r, keywords: (r.keywords || []).join(", ") };
}

function ruleError(r) {
  const n = Number(r.count);
  if (!Number.isInteger(n) || n < 1 || n > 100) return "The number has to be a whole number from 1 to 100.";
  if (r.type === "keywords" && cleanRule(r).keywords.length === 0) return "Add at least one title keyword.";
  if (r.type === "date_range") {
    if (!r.start || !r.end) return "Pick both dates.";
    if (r.end < r.start) return "The end date is before the start date.";
    if ((new Date(r.end) - new Date(r.start)) / 86400000 > 366) return "Keep the date range to a year or less.";
  }
  return null;
}

function RuleEditor({ rule, onChange }) {
  const inputStyle = { ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash };
  const set = (k, v) => onChange({ ...rule, [k]: v });
  return (
    <div className="flex flex-col gap-2">
      <select value={rule.type} onChange={(e) => onChange({ ...blankRule(e.target.value), count: rule.count })}
        className="w-full px-3 py-2 text-[13px] outline-none" style={inputStyle}>
        {FIELD_RULE_TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
      </select>
      <div className="flex items-center gap-2">
        <span className="text-[12px]" style={{ ...body, color: T.ashDim }}>N =</span>
        <input type="number" min={1} max={100} value={rule.count} onChange={(e) => set("count", e.target.value)}
          className="w-20 px-3 py-2 text-[13px] outline-none" style={inputStyle} />
        {rule.type === "event_type" && (
          <select value={rule.eventType} onChange={(e) => set("eventType", e.target.value)} className="flex-1 px-3 py-2 text-[13px] outline-none" style={inputStyle}>
            {PATCH_EVENT_TYPES.map((g) => <option key={g.key} value={g.key}>{g.label}</option>)}
          </select>
        )}
        {rule.type === "night" && (
          <select value={rule.hour} onChange={(e) => set("hour", e.target.value)} className="flex-1 px-3 py-2 text-[13px] outline-none" style={inputStyle}>
            {[16, 17, 18, 19, 20, 21, 22].map((h) => <option key={h} value={h}>starting {h - 12} PM or later</option>)}
          </select>
        )}
      </div>
      {rule.type === "keywords" && (
        <input value={rule.keywords} onChange={(e) => set("keywords", e.target.value)} placeholder="Title keywords, comma-separated (e.g. halloween, zombie)"
          className="w-full px-3 py-2 text-[13px] outline-none" style={inputStyle} />
      )}
      {rule.type === "date_range" && (
        <div className="flex gap-2">
          <input type="date" value={rule.start} onChange={(e) => set("start", e.target.value)} className="flex-1 px-3 py-2 text-[13px] outline-none" style={inputStyle} />
          <input type="date" value={rule.end} onChange={(e) => set("end", e.target.value)} className="flex-1 px-3 py-2 text-[13px] outline-none" style={inputStyle} />
        </div>
      )}
    </div>
  );
}

// Rules form shared by create and "edit rules". value = { manual, rules: [r] or [r, r] }.
function RulesForm({ value, onChange }) {
  const { manual, rules } = value;
  return (
    <div className="flex flex-col gap-2">
      <label className="flex items-center gap-2 text-[12px]" style={{ ...body, color: T.ashDim }}>
        <input type="checkbox" checked={manual} onChange={(e) => onChange({ ...value, manual: e.target.checked })} />
        Manual only (no automatic unlock — you give it out yourself)
      </label>
      {!manual && (
        <>
          <RuleEditor rule={rules[0]} onChange={(r) => onChange({ ...value, rules: [r, ...rules.slice(1)] })} />
          {rules.length > 1 ? (
            <>
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.08em" }}>or</span>
                <button onClick={() => onChange({ ...value, rules: [rules[0]] })} className="text-[12px]" style={{ ...body, color: T.alert }}>Remove</button>
              </div>
              <RuleEditor rule={rules[1]} onChange={(r) => onChange({ ...value, rules: [rules[0], r] })} />
            </>
          ) : (
            <button onClick={() => onChange({ ...value, rules: [rules[0], blankRule("event_streak")] })} className="text-[12px] font-medium text-left" style={{ ...body, color: T.accent }}>
              + Add an "or" rule
            </button>
          )}
        </>
      )}
      <p className="text-[12px] p-2" style={{ ...body, color: T.ash, background: T.panelAlt, borderRadius: 6 }}>
        {describeRules(manual ? [] : rules.map(cleanRule), PATCH_EVENT_TYPES)}
      </p>
    </div>
  );
}

function FieldPatchesCard({ field, events }) {
  const [patches, setPatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [catalogNames, setCatalogNames] = useState([]);
  const [expandedId, setExpandedId] = useState(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState(null);
  const [editRules, setEditRules] = useState(null); // { manual, rules } while editing the expanded patch
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [players, setPlayers] = useState(null); // loadFieldCheckins result, loaded on demand
  const [holders, setHolders] = useState(null);
  const [picked, setPicked] = useState(new Set());
  const fileRef = useRef(null);

  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, "fields", field.id, "fieldPatches"),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        list.sort((a, b) => (b.active === a.active ? (a.createdAt?.toMillis?.() || 0) - (b.createdAt?.toMillis?.() || 0) : a.active ? -1 : 1));
        setPatches(list);
        setLoading(false);
      },
      (err) => { console.error("fieldPatches:", err); setLoading(false); }
    );
    getDocs(collection(db, "achievementPatches"))
      .then((s) => setCatalogNames(s.docs.map((d) => (d.data().name || "").trim().toLowerCase())))
      .catch(() => {});
    return unsub;
  }, [field.id]);

  useEffect(() => () => { if (form?.preview) URL.revokeObjectURL(form.preview); }, [form?.preview]);

  const activeCount = patches.filter((p) => p.active !== false).length;
  const expanded = patches.find((p) => p.id === expandedId) || null;
  const inputStyle = { ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash };

  const startCreate = () => {
    setError(""); setToast(""); setExpandedId(null);
    setForm({ name: "", details: "", blob: null, preview: null, rules: { manual: false, rules: [blankRule()] } });
    setCreating(true);
  };

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const blob = await resizeImageFile(file, 512, 1, "image/png");
      setForm((f) => ({ ...f, blob, preview: URL.createObjectURL(blob) }));
    } catch (err) {
      setError(err.message || "Couldn't read that image.");
    }
  };

  const rulesFromForm = (v) => (v.manual ? [] : v.rules.map(cleanRule));
  const formRulesError = (v) => (v.manual ? null : v.rules.map(ruleError).find(Boolean) || null);

  const handleCreate = async () => {
    const name = form.name.trim();
    if (!form.blob) return setError("Pick an image for the patch.");
    if (!name) return setError("Give the patch a name.");
    if (catalogNames.includes(name.toLowerCase())) return setError(`"${name}" is already an Atlas patch name. Pick a different name.`);
    if (patches.some((p) => p.name.trim().toLowerCase() === name.toLowerCase())) return setError("This field already has a patch with that name.");
    const rErr = formRulesError(form.rules);
    if (rErr) return setError(rErr);
    if (activeCount >= MAX_ACTIVE_FIELD_PATCHES) return setError(`You can have up to ${MAX_ACTIVE_FIELD_PATCHES} active patches. Retire one first.`);
    setBusy(true); setError("");
    try {
      const patchRef = doc(collection(db, "fields", field.id, "fieldPatches"));
      const sRef = ref(storage, `fieldPatches/${field.id}/${patchRef.id}.png`);
      await uploadBytes(sRef, form.blob, { contentType: "image/png" });
      const imageUrl = await getDownloadURL(sRef);
      await setDoc(patchRef, {
        name,
        imageUrl,
        details: form.details.trim().slice(0, FIELD_PATCH_DETAILS_MAX) || null,
        rules: rulesFromForm(form.rules),
        active: true,
        grantDocId: `field-${field.id}-${patchRef.id}`,
        createdBy: auth.currentUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setCreating(false);
      setForm(null);
      setToast(form.rules.manual
        ? `${name} created. Open it to give it out.`
        : `${name} is live. Players who already qualify will unlock it the next time they open Atlas.`);
    } catch (err) {
      console.error("create field patch:", err);
      setError("Couldn't create the patch — try again.");
    } finally {
      setBusy(false);
    }
  };

  const expand = async (p) => {
    setError(""); setToast(""); setEditRules(null); setPicked(new Set()); setHolders(null);
    if (expandedId === p.id) { setExpandedId(null); return; }
    setExpandedId(p.id);
    setCreating(false);
    try {
      const pl = players || await loadFieldCheckins(field.id, events);
      if (!players) setPlayers(pl);
      setHolders(await loadHolders(p.grantDocId, Object.keys(pl)));
    } catch (err) {
      console.error("load progress:", err);
      setError("Couldn't load player progress — try again.");
    }
  };

  const saveRules = async () => {
    const rErr = formRulesError(editRules);
    if (rErr) return setError(rErr);
    setBusy(true); setError("");
    try {
      await updateDoc(doc(db, "fields", field.id, "fieldPatches", expanded.id), { rules: rulesFromForm(editRules), updatedAt: serverTimestamp() });
      setEditRules(null);
      setToast("Rules saved. Making a rule easier unlocks it for anyone who now qualifies; making it harder never takes it away.");
    } catch (err) {
      console.error("save rules:", err);
      setError("Couldn't save the rules — try again.");
    } finally {
      setBusy(false);
    }
  };

  const setActive = async (active) => {
    if (active && activeCount >= MAX_ACTIVE_FIELD_PATCHES) return setError(`You can have up to ${MAX_ACTIVE_FIELD_PATCHES} active patches. Retire one first.`);
    if (!active && !window.confirm(`Retire ${expanded.name}? It stops unlocking and can't be given out. Players who have it keep it.`)) return;
    setBusy(true); setError("");
    try {
      await updateDoc(doc(db, "fields", field.id, "fieldPatches", expanded.id), { active, updatedAt: serverTimestamp() });
    } catch (err) {
      console.error("retire:", err);
      setError("Couldn't update the patch — try again.");
    } finally {
      setBusy(false);
    }
  };

  const give = async () => {
    if (picked.size === 0) return;
    setBusy(true); setError("");
    let granted = 0; let failed = 0;
    await Promise.all([...picked].map(async (uid) => {
      try {
        // Adults: users/{uid}/patches. Children (Child Patches, 2026-10-27):
        // their parent's dependents/{depId}/childPatches — same doc, and
        // proofEventId is the parent's checked-in booking with the child on it.
        await setDoc(patchDocRef(uid, expanded.grantDocId), {
          name: expanded.name,
          imageUrl: expanded.imageUrl,
          details: expanded.details || null,
          addedAt: serverTimestamp(),
          granted: true,
          seen: false,
          fieldId: field.id,
          fieldPatchId: expanded.id,
          grantedBy: auth.currentUser.uid,
          proofEventId: players[uid].proofEventId,
        });
        granted += 1;
      } catch (err) {
        console.error("give field patch:", uid, err);
        failed += 1;
      }
    }));
    setBusy(false);
    setPicked(new Set());
    setHolders(await loadHolders(expanded.grantDocId, Object.keys(players)).catch(() => holders));
    setToast(`Given to ${granted} ${granted === 1 ? "player" : "players"}${failed ? ` · ${failed} failed` : ""}.`);
  };

  const rows = expanded && players && holders ? patchProgressRows(expanded, field.id, events, players, holders) : null;
  const manualRows = expanded && players && holders && (expanded.rules || []).length === 0
    ? Object.values(players).filter((p) => !holders.has(p.uid)).map((p) => ({ uid: p.uid, callsign: p.callsign, paths: [] })).sort((a, b) => a.callsign.localeCompare(b.callsign))
    : null;
  const listRows = manualRows || rows;

  return (
    <div className="mb-5">
      <Eyebrow>Unlockable Patches</Eyebrow>
      <div className="p-4" style={{ background: T.panel, borderRadius: 12, boxShadow: T.shadowMd }}>
        <p className="text-[13px] mb-3" style={{ ...body, color: T.ashDim }}>
          Make your own patches and set what it takes to earn them. Players unlock them automatically (past games count), and you can also hand them out to anyone who has played here.
        </p>
        {loading ? (
          <p className="text-[12px]" style={{ ...body, color: T.ashFaint }}>Loading…</p>
        ) : (
          <div className="flex flex-col">
            {patches.map((p) => (
              <div key={p.id} style={{ borderTop: `1px solid ${T.line}` }}>
                <button onClick={() => expand(p)} className="w-full py-2 flex items-center gap-3 text-left">
                  <img src={p.imageUrl} alt="" className="w-10 h-10 flex-shrink-0" style={{ objectFit: "contain", opacity: p.active === false ? 0.4 : 1 }} />
                  <div className="flex-1 min-w-0">
                    <div className="text-[13px] font-semibold truncate" style={{ ...display, color: T.ash }}>{p.name}</div>
                    <div className="text-[11px]" style={{ ...body, color: T.ashFaint }}>{describeRules(p.rules, PATCH_EVENT_TYPES)}</div>
                  </div>
                  {p.active === false && <span className="text-[9px] font-semibold px-1.5 py-0.5" style={{ ...mono, color: T.ashDim, border: `1px solid ${T.line}`, borderRadius: T.rPill }}>RETIRED</span>}
                  <ChevronRight size={14} color={T.ashFaint} style={{ transform: expandedId === p.id ? "rotate(90deg)" : "none" }} />
                </button>
                {expandedId === p.id && (
                  <div className="pb-3">
                    {p.details && <p className="text-[12px] mb-2" style={{ ...body, color: T.ashDim }}>{p.details}</p>}
                    {editRules ? (
                      <>
                        <RulesForm value={editRules} onChange={setEditRules} />
                        <div className="flex gap-2 mt-2">
                          <button onClick={() => setEditRules(null)} className="flex-1 py-2 text-[12px] font-medium" style={{ ...body, border: `1px solid ${T.line}`, color: T.ashDim, borderRadius: T.rPill }}>Cancel</button>
                          <button onClick={saveRules} disabled={busy} className="flex-1 py-2 text-[12px] font-semibold" style={{ ...display, background: T.accent, color: T.onAccent, borderRadius: T.rPill, opacity: busy ? 0.6 : 1 }}>Save rules</button>
                        </div>
                      </>
                    ) : (
                      <div className="flex gap-3 mb-2">
                        {p.active !== false && (
                          <button onClick={() => setEditRules({ manual: (p.rules || []).length === 0, rules: (p.rules || []).length ? p.rules.map(ruleToForm) : [blankRule()] })}
                            className="text-[12px] font-medium" style={{ ...body, color: T.accent }}>Edit rules</button>
                        )}
                        <button onClick={() => setActive(p.active === false)} disabled={busy} className="text-[12px] font-medium" style={{ ...body, color: p.active === false ? T.accent : T.alert }}>
                          {p.active === false ? "Reactivate" : "Retire"}
                        </button>
                      </div>
                    )}

                    {!editRules && (
                      listRows === null ? (
                        <p className="text-[12px]" style={{ ...body, color: T.ashFaint }}>Loading players who've played here…</p>
                      ) : listRows.length === 0 ? (
                        <p className="text-[12px]" style={{ ...body, color: T.ashFaint }}>
                          {Object.keys(players || {}).length === 0 ? "Nobody has checked in at your events yet." : "Everyone who has played here already has it."}
                        </p>
                      ) : (
                        <>
                          <div className="text-[11px] mb-1" style={{ ...body, color: T.ashFaint }}>
                            {manualRows ? "Players who've played here" : "Closest to unlocking"} · {holders.size} already {holders.size === 1 ? "has" : "have"} it
                          </div>
                          <div className="flex flex-col max-h-80 overflow-y-auto">
                            {listRows.map((r) => (
                              <label key={r.uid} className="py-2 flex items-start gap-2" style={{ borderBottom: `1px solid ${T.line}` }}>
                                {p.active !== false && (
                                  <input type="checkbox" className="mt-1" checked={picked.has(r.uid)} onChange={() => setPicked((s) => { const n = new Set(s); if (n.has(r.uid)) n.delete(r.uid); else n.add(r.uid); return n; })} />
                                )}
                                <div className="flex-1 min-w-0">
                                  <div className="text-[13px] font-medium truncate" style={{ ...body, color: T.ash }}>{r.callsign}</div>
                                  {r.paths.map((x, i) => (
                                    <div key={i} className="mt-1">
                                      <div className="flex justify-between text-[11px]" style={body}>
                                        <span style={{ color: T.ashDim }}>{i > 0 ? "or " : ""}{x.current} of {x.target} {x.label}</span>
                                        <span style={{ ...mono, color: T.ashFaint }}>{x.remaining} to go</span>
                                      </div>
                                      <div className="h-1 w-full mt-0.5" style={{ background: T.panelAlt, borderRadius: 999 }}>
                                        <div className="h-full" style={{ width: `${Math.round((x.current / Math.max(1, x.target)) * 100)}%`, background: T.accent, borderRadius: 999 }} />
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </label>
                            ))}
                          </div>
                          {p.active !== false && (
                            <button onClick={give} disabled={busy || picked.size === 0} className="w-full mt-2 py-2 text-[12px] font-semibold"
                              style={{ ...display, background: T.accent, color: T.onAccent, borderRadius: T.rPill, opacity: busy || picked.size === 0 ? 0.5 : 1 }}>
                              {busy ? "Giving…" : picked.size ? `Give ${p.name} to ${picked.size}` : "Select players to give it to"}
                            </button>
                          )}
                        </>
                      )
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {!creating ? (
          <button onClick={startCreate} disabled={loading} className="mt-3 px-4 py-2 text-[12px] font-semibold flex items-center gap-1.5 transition-transform duration-100 active:scale-95"
            style={{ ...display, background: T.accent, color: T.onAccent, borderRadius: T.rPill }}>
            <Plus size={13} /> Create a patch
          </button>
        ) : (
          <div className="mt-3 pt-3 flex flex-col gap-2" style={{ borderTop: `1px solid ${T.line}` }}>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleFile} />
            <button onClick={() => fileRef.current?.click()} className="flex items-center gap-3 p-2" style={{ border: `1px dashed ${T.line}`, borderRadius: 8 }}>
              {form.preview ? <img src={form.preview} alt="" className="w-14 h-14" style={{ objectFit: "contain" }} />
                : <div className="w-14 h-14 flex items-center justify-center" style={{ background: T.panelAlt, borderRadius: 8 }}><Plus size={18} color={T.ashFaint} /></div>}
              <span className="text-[12px] text-left" style={{ ...body, color: T.ashDim }}>{form.preview ? "Change image" : "Choose patch image (a PNG with a transparent background looks best)"}</span>
            </button>
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value.slice(0, FIELD_PATCH_NAME_MAX) })} placeholder="Patch name"
              className="w-full px-3 py-2 text-[13px] outline-none" style={inputStyle} />
            <textarea value={form.details} onChange={(e) => setForm({ ...form, details: e.target.value.slice(0, FIELD_PATCH_DETAILS_MAX) })} rows={2}
              placeholder="Description players see (optional)" className="w-full px-3 py-2 text-[13px] outline-none resize-none" style={inputStyle} />
            <RulesForm value={form.rules} onChange={(rules) => setForm({ ...form, rules })} />
            <p className="text-[11px]" style={{ ...body, color: T.ashFaint }}>Name and image can't be changed after you create it.</p>
            <div className="flex gap-2">
              <button onClick={() => { setCreating(false); setForm(null); setError(""); }} className="flex-1 py-2 text-[12px] font-medium" style={{ ...body, border: `1px solid ${T.line}`, color: T.ashDim, borderRadius: T.rPill }}>Cancel</button>
              <button onClick={handleCreate} disabled={busy} className="flex-1 py-2 text-[12px] font-semibold" style={{ ...display, background: T.accent, color: T.onAccent, borderRadius: T.rPill, opacity: busy ? 0.6 : 1 }}>
                {busy ? "Creating…" : "Create patch"}
              </button>
            </div>
          </div>
        )}
        {error && <p className="text-[12px] mt-2" style={{ ...body, color: T.alert }}>{error}</p>}
        {toast && <p className="text-[12px] mt-2" style={{ ...body, color: T.good }}>{toast}</p>}
      </div>
    </div>
  );
}

// ── Vouchers issued (2026-10-27) ────────────────────────────────────────────
// Full read-only history of every voucher issued at this field: cancellation
// credits and gifted free entries, via the listFieldVouchers callable (owners
// can't read players' voucher docs directly). Loaded on tap, not on every
// visit to this screen.
const VOUCHER_STATUS = {
  active: { label: "ACTIVE", tone: "accent" },
  "partly-used": { label: "PARTLY USED", tone: "accent" },
  used: { label: "USED", tone: "good" },
  expired: { label: "EXPIRED", tone: "dim" },
};

function formatMsDate(ms) {
  if (!ms) return "—";
  return new Date(ms).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function VouchersIssuedCard({ field }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");

  const load = async () => {
    setLoading(true); setError("");
    try {
      const res = await httpsCallable(functions, "listFieldVouchers")({ fieldId: field.id });
      setData(res.data);
    } catch (err) {
      console.error("listFieldVouchers:", err);
      setError("Couldn't load vouchers — try again.");
    } finally {
      setLoading(false);
    }
  };

  const list = data ? data.vouchers.filter((v) => filter === "all" || v.status === filter || (filter === "active" && v.status === "partly-used")) : [];
  const count = (s) => (data ? data.vouchers.filter((v) => (s === "active" ? v.status === "active" || v.status === "partly-used" : v.status === s)).length : 0);

  return (
    <div className="mb-5">
      <Eyebrow>Vouchers Issued</Eyebrow>
      <div className="p-4" style={{ background: T.panel, borderRadius: 12, boxShadow: T.shadowMd }}>
        <p className="text-[13px] mb-3" style={{ ...body, color: T.ashDim }}>
          Every voucher issued at this field: credits from canceled events or bookings, and free entries you've gifted.
        </p>
        {!data ? (
          <button onClick={load} disabled={loading} className="px-4 py-2 text-[12px] font-semibold flex items-center gap-1.5"
            style={{ ...display, background: T.accent, color: T.onAccent, borderRadius: T.rPill, opacity: loading ? 0.6 : 1 }}>
            <Ticket size={13} /> {loading ? "Loading…" : "Show voucher history"}
          </button>
        ) : data.vouchers.length === 0 ? (
          <p className="text-[12px]" style={{ ...body, color: T.ashFaint }}>No vouchers have been issued at this field yet.</p>
        ) : (
          <>
            <div className="flex flex-wrap gap-2 mb-2">
              {[["all", `All (${data.vouchers.length})`], ["active", `Active (${count("active")})`], ["used", `Used (${count("used")})`], ["expired", `Expired (${count("expired")})`]].map(([k, label]) => (
                <button key={k} onClick={() => setFilter(k)} className="px-3 py-1 text-[11px] font-semibold"
                  style={{ ...body, borderRadius: T.rPill, border: `1px solid ${filter === k ? T.accent : T.line}`, color: filter === k ? T.accent : T.ashDim }}>
                  {label}
                </button>
              ))}
            </div>
            <div className="flex flex-col max-h-96 overflow-y-auto">
              {list.map((v) => {
                const st = VOUCHER_STATUS[v.status] || { label: v.status.toUpperCase(), tone: "dim" };
                const color = st.tone === "good" ? T.good : st.tone === "accent" ? T.accent : T.ashDim;
                return (
                  <div key={`${v.uid}-${v.id}`} className="py-2 flex items-start justify-between gap-2" style={{ borderTop: `1px solid ${T.line}` }}>
                    <div className="min-w-0">
                      <div className="text-[13px] font-medium truncate" style={{ ...body, color: T.ash }}>{v.callsign}</div>
                      <div className="text-[11px]" style={{ ...body, color: T.ashDim }}>
                        {v.kind === "freeEntry"
                          ? (v.gifted ? "Gifted free entry" : "Free entry (restored)")
                          : `$${(v.amountCents / 100).toFixed(2)} of $${(v.originalAmountCents / 100).toFixed(2)} credit left`}
                        {v.sourceEventTitle ? ` · from ${v.sourceEventTitle}` : ""}
                      </div>
                      <div className="text-[11px]" style={{ ...body, color: T.ashFaint }}>
                        Issued {formatMsDate(v.issuedAtMs)} · expires {formatMsDate(v.expiresAtMs)}
                        {v.redeemedAtMs ? ` · used ${formatMsDate(v.redeemedAtMs)}${v.redeemedEventTitle ? ` on ${v.redeemedEventTitle}` : ""}` : ""}
                      </div>
                    </div>
                    <span className="text-[9px] font-semibold px-1.5 py-0.5 flex-shrink-0" style={{ ...mono, color, border: `1px solid ${color}`, borderRadius: T.rPill }}>{st.label}</span>
                  </div>
                );
              })}
            </div>
            {data.truncated && <p className="text-[11px] mt-2" style={{ ...body, color: T.ashFaint }}>Showing the 500 most recent.</p>}
            <button onClick={load} disabled={loading} className="text-[12px] font-medium mt-2" style={{ ...body, color: T.accent }}>{loading ? "Refreshing…" : "Refresh"}</button>
          </>
        )}
        {error && <p className="text-[12px] mt-2" style={{ ...body, color: T.alert }}>{error}</p>}
      </div>
    </div>
  );
}

function FieldManageScreen({ field, events = [], onBack, updateFieldProfile, onOpenEvents, profile }) {
  const isDesktop = useIsDesktop();
  // Tabbed layout (2026-11 redesign): one group of settings at a time
  // instead of one very long page. All state stays in this component.
  const FIELD_SECTIONS = [["profile", "Profile"], ["rules", "Rules & gear"], ["rewards", "Rewards"], ["shipping", "Shipping"]];
  const [section, setSection] = useState("profile");
  const fieldScrollRef = useRef(null);
  useEffect(() => { if (fieldScrollRef.current) fieldScrollRef.current.scrollTop = 0; }, [section]);
  const [imageUrl, setImageUrl] = useState(field.imageUrl || null);
  const [bannerUploading, setBannerUploading] = useState(false);
  const bannerInputRef = React.useRef(null);
  const [name, setName] = useState(field.name || "");
  // Whole years; blank = no minimum. Enforced for real server-side when a
  // parent books a child (resolveAttendees in the players app's functions).
  const [minimumAge, setMinimumAge] = useState(field.minimumAge ? String(field.minimumAge) : "");
  const [address, setAddress] = useState(field.address || "");
  // field.city is stored (and read by the player app) as a single combined
  // "City, ST" string — split it here just for a better editing experience.
  // Recombined back into that same format on save, so the player app's
  // existing display and state-filtering logic needs no changes at all.
  const [city, setCity] = useState((field.city || "").split(",")[0]?.trim() || "");
  const [state, setState] = useState((field.city || "").split(",")[1]?.trim() || "");
  const [phone, setPhone] = useState(field.phone || "");
  const [email, setEmail] = useState(field.email || "");
  const [website, setWebsite] = useState(field.website || "");
  const [about, setAbout] = useState(field.about || "");
  const [amenities, setAmenities] = useState(field.amenities || []);
  const [customAmenity, setCustomAmenity] = useState("");
  const [rulesText, setRulesText] = useState((field.rules || []).join("\n"));
  // A flexible list of { label, value } pairs (e.g. { label: "AEG", value:
  // "400 FPS max (0.20g)" }) instead of a fixed aeg/sniper/dmr shape, so an
  // owner can add or remove as many chrono limits as their field actually
  // needs. A field saved under the old fixed shape gets read in here as its
  // 3 named rows and upgraded to this list shape the next time it's saved;
  // FieldFacts on the player app reads both shapes.
  const initialChronoLimits = (() => {
    const ch = field.chrono;
    if (Array.isArray(ch)) return ch.map((item) => ({ label: item?.label || "", value: item?.value || "" }));
    return [
      { label: "AEG", value: ch?.aeg || "" },
      { label: "Sniper", value: ch?.sniper || "" },
      { label: "DMR", value: ch?.dmr || "" },
    ];
  })();
  const [chronoLimits, setChronoLimits] = useState(initialChronoLimits);
  // Rental items need a stable id (like priceOptions.choices already have
  // on events) so the checkout Cloud Function can safely re-validate a
  // player's selection against this field's real, current rental catalog
  // by id rather than trusting a client-sent price. Existing rentals saved
  // before this had no id — backfilled here on load, same
  // read-old-shape-then-upgrade-on-save approach already used for Chrono
  // Limits above.
  const [rentals, setRentals] = useState(
    (field.rentals || []).map((r, i) => ({ ...r, id: r.id || `rental_legacy_${i}` }))
  );
  const [savedWaivers, setSavedWaivers] = useState(field.savedWaivers || []);

  // Private shipping/mailing address — loaded separately (a different,
  // non-public doc) and hydrated into local state once, the first time it
  // loads. Not folded into the field.* defaults above like everything else
  // on this screen, since it isn't part of the field prop at all.
  const { shippingAddress, shippingAddressLoading } = useFieldShippingAddress(field.id);
  const { saveShippingAddress } = useShippingAddressActions();
  const [shipHydrated, setShipHydrated] = useState(false);
  const [shipRecipient, setShipRecipient] = useState("");
  const [shipLine1, setShipLine1] = useState("");
  const [shipLine2, setShipLine2] = useState("");
  const [shipCity, setShipCity] = useState("");
  const [shipState, setShipState] = useState("");
  const [shipZip, setShipZip] = useState("");
  const [shipNotes, setShipNotes] = useState("");

  useEffect(() => {
    if (shippingAddressLoading || shipHydrated) return;
    const a = shippingAddress || {};
    setShipRecipient(a.recipientName || "");
    setShipLine1(a.line1 || "");
    setShipLine2(a.line2 || "");
    setShipCity(a.city || "");
    setShipState(a.state || "");
    setShipZip(a.zip || "");
    setShipNotes(a.notes || "");
    setShipHydrated(true);
    // Also backfills the snapshot below with the real loaded values, once
    // — otherwise hasChanges would spuriously flip true the instant this
    // async load lands (local state moving from "" to a real value, with
    // nothing in snapshot yet to match it), even though the owner hasn't
    // touched anything.
    setSnapshot((prev) => ({
      ...prev,
      shipRecipient: a.recipientName || "", shipLine1: a.line1 || "", shipLine2: a.line2 || "",
      shipCity: a.city || "", shipState: a.state || "", shipZip: a.zip || "", shipNotes: a.notes || "",
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shippingAddressLoading, shipHydrated]);

  const [gallery, setGallery] = useState(field.galleryPhotos || []);
  const [galleryUploading, setGalleryUploading] = useState(false);
  const galleryInputRef = React.useRef(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  // Captured once, at mount — compared against current state to decide
  // whether Save should even be tappable. Updated after a successful save
  // so the button correctly disables again until something new changes.
  const [snapshot, setSnapshot] = useState({
    imageUrl: field.imageUrl || null, name: field.name || "", address: field.address || "",
    minimumAge: field.minimumAge ? String(field.minimumAge) : "",
    city: (field.city || "").split(",")[0]?.trim() || "", state: (field.city || "").split(",")[1]?.trim() || "",
    phone: field.phone || "", email: field.email || "", website: field.website || "",
    about: field.about || "", amenities: field.amenities || [],
    rulesText: (field.rules || []).join("\n"), chronoLimits: initialChronoLimits, rentals: field.rentals || [],
    savedWaivers: field.savedWaivers || [],
    shipRecipient: "", shipLine1: "", shipLine2: "", shipCity: "", shipState: "", shipZip: "", shipNotes: "",
  });
  const hasChanges =
    imageUrl !== snapshot.imageUrl || name !== snapshot.name || address !== snapshot.address || minimumAge !== snapshot.minimumAge ||
    city !== snapshot.city || state !== snapshot.state ||
    phone !== snapshot.phone || email !== snapshot.email || website !== snapshot.website ||
    about !== snapshot.about ||
    JSON.stringify(amenities) !== JSON.stringify(snapshot.amenities) ||
    rulesText !== snapshot.rulesText ||
    JSON.stringify(chronoLimits) !== JSON.stringify(snapshot.chronoLimits) ||
    JSON.stringify(rentals) !== JSON.stringify(snapshot.rentals) ||
    JSON.stringify(savedWaivers) !== JSON.stringify(snapshot.savedWaivers) ||
    shipRecipient !== snapshot.shipRecipient || shipLine1 !== snapshot.shipLine1 || shipLine2 !== snapshot.shipLine2 ||
    shipCity !== snapshot.shipCity || shipState !== snapshot.shipState || shipZip !== snapshot.shipZip || shipNotes !== snapshot.shipNotes;

  const toggleAmenity = (a) => {
    setAmenities(amenities.includes(a) ? amenities.filter((x) => x !== a) : [...amenities, a]);
  };
  const addCustomAmenity = () => {
    const val = customAmenity.trim();
    if (val && !amenities.includes(val)) setAmenities([...amenities, val]);
    setCustomAmenity("");
  };
  const removeAmenity = (a) => setAmenities(amenities.filter((x) => x !== a));

  const addChronoLimit = () => setChronoLimits([...chronoLimits, { label: "", value: "" }]);
  const updateChronoLimit = (i, key, value) => {
    const next = [...chronoLimits];
    next[i] = { ...next[i], [key]: value };
    setChronoLimits(next);
  };
  const removeChronoLimit = (i) => setChronoLimits(chronoLimits.filter((_, idx) => idx !== i));

  const addRental = () => setRentals([...rentals, { id: `rental_${Date.now()}_${rentals.length}`, name: "", price: "", includes: "", availability: "" }]);
  const updateRental = (i, key, value) => {
    const next = [...rentals];
    next[i] = { ...next[i], [key]: value };
    setRentals(next);
  };
  const removeRental = (i) => setRentals(rentals.filter((_, idx) => idx !== i));

  const addSavedWaiver = () => setSavedWaivers([...savedWaivers, { name: "", text: "" }]);
  const updateSavedWaiver = (i, key, value) => {
    const next = [...savedWaivers];
    next[i] = { ...next[i], [key]: value };
    setSavedWaivers(next);
  };
  const removeSavedWaiver = (i) => setSavedWaivers(savedWaivers.filter((_, idx) => idx !== i));

  const handleBannerPick = () => bannerInputRef.current?.click();
  const handleBannerSelected = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBannerUploading(true);
    setError("");
    try {
      const resized = await resizeImageFile(file, 1200, 0.85);
      const storageRef = ref(storage, `fieldGallery/${field.id}/banner.jpg`);
      await uploadBytes(storageRef, resized, { contentType: "image/jpeg" });
      const url = await getDownloadURL(storageRef);
      setImageUrl(url);
      await updateFieldProfile(field.id, { imageUrl: url });
    } catch (err) {
      setError("Couldn't upload that image — try again.");
    } finally {
      setBannerUploading(false);
    }
  };

  const handleGalleryPick = () => galleryInputRef.current?.click();
  const handleGallerySelected = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setGalleryUploading(true);
    setError("");
    try {
      const resized = await resizeImageFile(file, 1000, 0.85);
      const fileName = `${Date.now()}.jpg`;
      const storageRef = ref(storage, `fieldGallery/${field.id}/${fileName}`);
      await uploadBytes(storageRef, resized, { contentType: "image/jpeg" });
      const url = await getDownloadURL(storageRef);
      const nextGallery = [...gallery, { url, path: `fieldGallery/${field.id}/${fileName}` }];
      setGallery(nextGallery);
      await updateFieldProfile(field.id, { galleryPhotos: nextGallery });
    } catch (err) {
      setError("Couldn't upload that photo — try again.");
    } finally {
      setGalleryUploading(false);
    }
  };
  const removeGalleryPhoto = async (photo) => {
    const nextGallery = gallery.filter((g) => g.url !== photo.url);
    setGallery(nextGallery);
    try {
      await deleteObject(ref(storage, photo.path));
    } catch {
      // file may already be gone — not worth failing the UI over
    }
    await updateFieldProfile(field.id, { galleryPhotos: nextGallery });
  };

  const handleSave = async () => {
    setSaving(true);
    setSaved(false);
    setError("");
    try {
      const rules = rulesText.split("\n").map((s) => s.trim()).filter(Boolean);
      const cleanChrono = chronoLimits
        .map((ch) => ({ label: ch.label.trim(), value: ch.value.trim() }))
        .filter((ch) => ch.label || ch.value);
      const chrono = cleanChrono.length > 0 ? cleanChrono : null;
      // priceCents is the trustworthy number checkout validates a player's
      // rental selection against server-side — the free-text `price` stays
      // exactly as typed for display/editing (e.g. "$30"), parsed the same
      // way priceOptionsChoices' price already is on events.
      // quantity = stock per event (blank = unlimited); maxPerPerson = how
      // many one player can rent (default 1). Both enforced server-side in
      // createBookingCheckout (2026-10-24).
      const cleanRentals = rentals
        .filter((r) => r.name.trim())
        .map((r) => {
          const stock = parseInt(r.quantity, 10);
          const perPerson = parseInt(r.maxPerPerson, 10);
          return {
            ...r,
            priceCents: Math.round((parsePrice(r.price) || 0) * 100),
            quantity: Number.isInteger(stock) && stock >= 0 ? stock : null,
            maxPerPerson: Number.isInteger(perPerson) && perPerson >= 1 ? Math.min(perPerson, 50) : 1,
          };
        });
      const combinedCity = state.trim() ? `${city.trim()}, ${state.trim()}` : city.trim();
      const minAgeNum = parseInt(minimumAge, 10);
      const cleanMinAge = Number.isInteger(minAgeNum) && minAgeNum > 0 && minAgeNum <= 99 ? minAgeNum : null;
      await updateFieldProfile(field.id, {
        name, address, city: combinedCity, phone, email, website, about, amenities, rules, chrono, rentals: cleanRentals, imageUrl,
        minimumAge: cleanMinAge,
        // Explicitly cleared, not just omitted — hours are per-event now,
        // not per-field, so this actively wipes any stale value already
        // sitting on a field's document rather than leaving it dangling.
        hours: null,
        savedWaivers: savedWaivers.filter((w) => w.name.trim() && w.text.trim()),
      });
      // Separate write, separate (private) document — never goes anywhere
      // near the public fields/{id} doc above.
      await saveShippingAddress(field.id, {
        recipientName: shipRecipient.trim(),
        line1: shipLine1.trim(),
        line2: shipLine2.trim(),
        city: shipCity.trim(),
        state: shipState.trim(),
        zip: shipZip.trim(),
        notes: shipNotes.trim(),
      });
      setSnapshot({
        imageUrl, name, address, minimumAge, city, state, phone, email, website, about, amenities, rulesText, chronoLimits, rentals, savedWaivers,
        shipRecipient, shipLine1, shipLine2, shipCity, shipState, shipZip, shipNotes,
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch (err) {
      setError("Couldn't save — try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="h-full relative">
    <div ref={fieldScrollRef} className="h-full overflow-y-auto" style={{ ...flatBg, paddingBottom: 120 }}>
      <div className="flex items-center gap-2 px-3 pt-3">
        <button onClick={onBack} aria-label="Back" className="flex items-center justify-center flex-shrink-0 transition-transform duration-100 active:scale-90" style={{ width: 44, height: 44, borderRadius: 12, background: T.panel, border: `1px solid ${T.line}` }}>
          <ChevronLeft size={20} color={T.ash} />
        </button>
        <div className="flex-1 min-w-0">
          <div className="text-[10px] font-semibold uppercase leading-none" style={{ ...mono, color: T.accent, letterSpacing: "0.1em" }}>Field profile</div>
          <div className="text-[26px] font-bold uppercase leading-none truncate mt-1" style={{ ...cond, color: T.ash }}>{field.name}</div>
        </div>
      </div>

      <div className="flex gap-2 mt-4 px-4 overflow-x-auto" style={{ scrollbarWidth: "none" }}>
        {FIELD_SECTIONS.map(([key, label]) => (
          <button
            key={key}
            onClick={() => setSection(key)}
            aria-current={section === key ? "page" : undefined}
            className="text-[13px] font-semibold whitespace-nowrap flex-shrink-0 transition-transform duration-100 active:scale-95"
            style={{ ...body, minHeight: 44, padding: "0 16px", borderRadius: T.rPill, border: `1px solid ${section === key ? T.ash : T.line}`, background: section === key ? T.ash : "transparent", color: section === key ? T.onAsh : T.ashDim }}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="px-5 pt-5">
        <DeskSections desktop={isDesktop} heads={DESK_HEADS}>
        {section === "rewards" && (<>
          <p className="text-[12px] mb-4" style={{ ...body, color: T.ashDim }}>Free-entry gifts, check-in patches and vouchers. These save as you go.</p>
          <FreeEntryGiftsCard field={field} profile={profile} />
          <FieldPatchesCard field={field} events={events} />
          <VouchersIssuedCard field={field} />
        </>)}

        {section === "profile" && (<>
        <Eyebrow>Field Banner</Eyebrow>
        <input ref={bannerInputRef} type="file" accept="image/*" onChange={handleBannerSelected} className="hidden" />
        <button
          onClick={handleBannerPick}
          disabled={bannerUploading}
          className="w-full h-44 mb-5 flex flex-col items-center justify-center gap-1 overflow-hidden transition-transform duration-100 active:scale-[0.98]"
          style={{ background: T.panelAlt, border: `1px dashed ${T.line}`, borderRadius: 6 }}
        >
          {imageUrl ? (
            // contain (not cover) so the owner always sees the whole banner here —
            // a cropped preview made it look like the upload was getting cut off.
            <img src={imageUrl} alt="" className="w-full h-full" style={{ objectFit: "contain" }} />
          ) : (
            <>
              <ImageIcon size={20} color={T.ashDim} />
              <span className="text-[12px] font-medium" style={{ ...body, color: T.accent }}>{bannerUploading ? "Uploading…" : "Upload field banner photo"}</span>
              <span className="text-[10px]" style={{ ...body, color: T.ashFaint }}>This is the main photo players see on your field's page</span>
            </>
          )}
        </button>

        <button
          onClick={onOpenEvents}
          className="w-full mb-5 p-4 flex items-center gap-3 text-left transition-transform duration-100 active:scale-[0.98]"
          style={{ background: T.panel, borderRadius: 6, border: `1.5px solid ${T.accent}` }}
        >
          <Calendar size={18} color={T.accent} />
          <div className="flex-1 text-[14px] font-semibold" style={{ ...display, color: T.ash }}>Manage Events</div>
          <ChevronRight size={16} color={T.ashFaint} />
        </button>

        <Eyebrow>Basic Information</Eyebrow>
        <TextField label="Field Name" value={name} onChange={setName} />
        <TextField label="Street Address" value={address} onChange={setAddress} />
        <div className="flex gap-2">
          <div className="flex-1">
            <TextField label="City" value={city} onChange={setCity} placeholder="Auburn" />
          </div>
          <div style={{ width: 90 }}>
            <TextField label="State" value={state} onChange={setState} placeholder="MI" />
          </div>
        </div>
        {field.lat && (
          <p className="text-[10px] mb-3 -mt-2" style={{ ...body, color: T.ashFaint }}>
            Changing the address here won't move the map pin — that needs a separate re-geocoding pass. Contact support if the address changes significantly.
          </p>
        )}
        <TextField label="Contact Phone" value={phone} onChange={setPhone} placeholder="+1 (555) 000-0000" />
        <TextField label="Email Address" value={email} onChange={setEmail} placeholder="contact@yourfield.com" type="email" />
        <TextField label="Website" value={website} onChange={setWebsite} placeholder="https://yourfield.com" />

        <Eyebrow>About & Hours</Eyebrow>
        <TextField label="About" value={about} onChange={setAbout} rows={4} placeholder="Tell players about your field — atmosphere, general hours, what to expect…" showCount />

        <Eyebrow>Field Amenities</Eyebrow>
        <div className="flex flex-wrap gap-2 mb-2">
          {PRESET_AMENITIES.map((a) => {
            const active = amenities.includes(a);
            return (
              <button
                key={a}
                onClick={() => toggleAmenity(a)}
                className="px-3 py-1.5 text-[12px] font-medium flex items-center gap-1 transition-transform duration-100 active:scale-95"
                style={{ ...body, border: `1px solid ${active ? T.good : T.line}`, background: active ? "rgba(15,122,82,0.1)" : "transparent", color: active ? T.good : T.ashDim, borderRadius: 999 }}
              >
                {active && <Check size={12} strokeWidth={3} />} {a}
              </button>
            );
          })}
          {amenities.filter((a) => !PRESET_AMENITIES.includes(a)).map((a) => (
            <button
              key={a}
              onClick={() => removeAmenity(a)}
              className="px-3 py-1.5 text-[12px] font-medium flex items-center gap-1 transition-transform duration-100 active:scale-95"
              style={{ ...body, border: `1px solid ${T.good}`, background: "rgba(15,122,82,0.1)", color: T.good, borderRadius: 999 }}
            >
              <Check size={12} strokeWidth={3} /> {a} ×
            </button>
          ))}
        </div>
        <div className="flex gap-2 mb-4">
          <input
            value={customAmenity}
            onChange={(e) => setCustomAmenity(e.target.value)}
            placeholder="Add a custom amenity…"
            className="flex-1 px-3 py-2 text-[12px] bg-transparent outline-none"
            style={{ ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash }}
          />
          <button onClick={addCustomAmenity} className="px-3 py-2 text-[12px] font-semibold transition-transform duration-100 active:scale-95" style={{ ...body, border: `1px solid ${T.line}`, color: T.ashDim, borderRadius: T.rPill }}>
            Add
          </button>
        </div>

        <Eyebrow>Venue Gallery Photos</Eyebrow>
        <div className="flex flex-wrap gap-2 mb-4">
          {gallery.map((g) => (
            <div key={g.url} className="relative w-20 h-20">
              <img src={g.url} alt="" className="w-full h-full" style={{ objectFit: "cover", borderRadius: 4 }} />
              <button onClick={() => removeGalleryPhoto(g)} className="absolute -top-1.5 -right-1.5 w-5 h-5 flex items-center justify-center transition-transform duration-100 active:scale-95" style={{ background: T.alert, borderRadius: 999 }}>
                <span style={{ color: T.onAlert, fontSize: 11, lineHeight: 1 }}>×</span>
              </button>
            </div>
          ))}
          <input ref={galleryInputRef} type="file" accept="image/*" onChange={handleGallerySelected} className="hidden" />
          <button
            onClick={handleGalleryPick}
            disabled={galleryUploading}
            className="w-20 h-20 flex flex-col items-center justify-center gap-1 transition-transform duration-100 active:scale-95"
            style={{ background: T.panelAlt, border: `1px dashed ${T.line}`, borderRadius: 4 }}
          >
            <ImageIcon size={16} color={T.ashDim} />
            <span className="text-[9px]" style={{ ...body, color: T.ashFaint }}>{galleryUploading ? "…" : "Add Photo"}</span>
          </button>
        </div>

        </>)}

        {section === "rules" && (<>
        <Eyebrow>Field Rules (one per line)</Eyebrow>
        <TextField value={rulesText} onChange={setRulesText} rows={5} placeholder="Full-seal eye protection required at all times…" />

        <Eyebrow>Minimum Age to Play</Eyebrow>
        <TextField value={minimumAge} onChange={setMinimumAge} type="number" placeholder="Leave blank for no minimum" />
        <p className="text-[11px] mb-4" style={{ ...body, color: T.ashFaint }}>
          Parents can bring children who meet this age, counted on the event's start date. Blank means no minimum.
        </p>

        <div className="mb-2 flex items-center justify-between">
          <label className="text-[10px] font-semibold uppercase" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.04em" }}>Chrono Limits</label>
          <button onClick={addChronoLimit} className="text-[12px] font-semibold transition-transform duration-100 active:scale-95" style={{ ...body, color: T.accent }}>+ Add Item</button>
        </div>
        <div className="mb-3">
          {chronoLimits.map((ch, i) => (
            <div key={i} className="flex gap-2 mb-2">
              <input value={ch.label} onChange={(e) => updateChronoLimit(i, "label", e.target.value)} placeholder="e.g. AEG, Sniper, Pistol"
                className="w-28 flex-shrink-0 px-2.5 py-2 text-[13px] bg-transparent outline-none" style={{ ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash }} />
              <input value={ch.value} onChange={(e) => updateChronoLimit(i, "value", e.target.value)} placeholder="e.g. 400 FPS max (0.20g)"
                className="flex-1 min-w-0 px-2.5 py-2 text-[13px] bg-transparent outline-none" style={{ ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash }} />
              <button onClick={() => removeChronoLimit(i)} className="w-9 h-9 flex-shrink-0 flex items-center justify-center transition-transform duration-100 active:scale-90" style={{ background: T.panelAlt, borderRadius: T.rPill }}>
                <Trash2 size={14} color={T.alert} />
              </button>
            </div>
          ))}
          {chronoLimits.length === 0 && (
            <p className="text-[11px]" style={{ ...body, color: T.ashFaint }}>No chrono limits added yet.</p>
          )}
        </div>

        <div className="mb-2 flex items-center justify-between">
          <label className="text-[10px] font-semibold uppercase" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.04em" }}>Rental Gear</label>
          <button onClick={addRental} className="text-[12px] font-semibold transition-transform duration-100 active:scale-95" style={{ ...body, color: T.accent }}>+ Add Item</button>
        </div>
        {rentals.map((r, i) => (
          <div key={i} className="mb-3 p-3" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
            <div className="flex gap-2 mb-2">
              <input value={r.name} onChange={(e) => updateRental(i, "name", e.target.value)} placeholder="Item name"
                className="flex-1 px-2.5 py-2 text-[13px] bg-transparent outline-none" style={{ ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash }} />
              <input value={r.price} onChange={(e) => updateRental(i, "price", e.target.value)} placeholder="$30"
                className="w-20 px-2.5 py-2 text-[13px] bg-transparent outline-none" style={{ ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash }} />
              <button onClick={() => removeRental(i)} className="w-9 h-9 flex-shrink-0 flex items-center justify-center transition-transform duration-100 active:scale-90" style={{ background: T.panelAlt, borderRadius: T.rPill }}>
                <Trash2 size={14} color={T.alert} />
              </button>
            </div>
            <input value={r.includes} onChange={(e) => updateRental(i, "includes", e.target.value)} placeholder="What's included"
              className="w-full mb-2 px-2.5 py-2 text-[12px] bg-transparent outline-none" style={{ ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash }} />
            <input value={r.availability} onChange={(e) => updateRental(i, "availability", e.target.value)} placeholder="Availability note"
              className="w-full px-2.5 py-2 text-[12px] bg-transparent outline-none" style={{ ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash }} />
            <div className="flex gap-2 mt-2">
              <label className="flex-1 min-w-0">
                <span className="text-[9px] font-semibold uppercase block mb-1" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.04em" }}>Stock per event</span>
                <input value={r.quantity ?? ""} onChange={(e) => updateRental(i, "quantity", e.target.value.replace(/[^0-9]/g, ""))} placeholder="Unlimited" inputMode="numeric"
                  className="w-full px-2.5 py-2 text-[12px] bg-transparent outline-none" style={{ ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash }} />
              </label>
              <label className="flex-1 min-w-0">
                <span className="text-[9px] font-semibold uppercase block mb-1" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.04em" }}>Max per person</span>
                <input value={r.maxPerPerson ?? ""} onChange={(e) => updateRental(i, "maxPerPerson", e.target.value.replace(/[^0-9]/g, ""))} placeholder="1" inputMode="numeric"
                  className="w-full px-2.5 py-2 text-[12px] bg-transparent outline-none" style={{ ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash }} />
              </label>
            </div>
          </div>
        ))}

        <div className="mb-2 flex items-center justify-between">
          <label className="text-[10px] font-semibold uppercase" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.04em" }}>Saved Waivers</label>
          <button onClick={addSavedWaiver} className="text-[12px] font-semibold transition-transform duration-100 active:scale-95" style={{ ...body, color: T.accent }}>+ Add Waiver</button>
        </div>
        <p className="text-[11px] mb-2 -mt-1" style={{ ...body, color: T.ashFaint }}>
          Save a waiver here once, then pick it from a list when creating an event instead of retyping it every time.
        </p>
        {savedWaivers.map((w, i) => (
          <div key={i} className="mb-3 p-3" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
            <div className="flex gap-2 mb-2">
              <input value={w.name} onChange={(e) => updateSavedWaiver(i, "name", e.target.value)} placeholder="e.g. Standard Waiver, MilSim Waiver"
                className="flex-1 px-2.5 py-2 text-[13px] bg-transparent outline-none" style={{ ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash }} />
              <button onClick={() => removeSavedWaiver(i)} className="w-9 h-9 flex-shrink-0 flex items-center justify-center transition-transform duration-100 active:scale-90" style={{ background: T.panelAlt, borderRadius: T.rPill }}>
                <Trash2 size={14} color={T.alert} />
              </button>
            </div>
            <textarea value={w.text} onChange={(e) => updateSavedWaiver(i, "text", e.target.value)} placeholder="Waiver text…" rows={5}
              className="w-full px-2.5 py-2 text-[12px] bg-transparent outline-none" style={{ ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash, resize: "none" }} />
          </div>
        ))}

        </>)}

        {section === "shipping" && (<>
        <Eyebrow>Shipping Address</Eyebrow>
        <p className="text-[11px] mb-3 -mt-1" style={{ ...body, color: T.ashFaint }}>
          Where should we send your welcome package (stickers, a tablet stand, etc.)? This can be different from your field's public address above — handy for fields where no one's usually on-site to receive mail. Private: only you and the Atlas team can see this, it's never shown to players.
        </p>
        <TextField label="Recipient Name (optional)" value={shipRecipient} onChange={setShipRecipient} placeholder="Who should it be addressed to?" />
        <TextField label="Address Line 1" value={shipLine1} onChange={setShipLine1} placeholder="Street address or PO Box" />
        <TextField label="Address Line 2 (optional)" value={shipLine2} onChange={setShipLine2} placeholder="Apt, suite, unit, etc." />
        <div className="flex gap-2">
          <div className="flex-1">
            <TextField label="City" value={shipCity} onChange={setShipCity} />
          </div>
          <div style={{ width: 84 }}>
            <TextField label="State" value={shipState} onChange={setShipState} placeholder="MI" />
          </div>
          <div style={{ width: 110 }}>
            <TextField label="ZIP" value={shipZip} onChange={setShipZip} />
          </div>
        </div>
        <TextField label="Delivery Notes (optional)" value={shipNotes} onChange={setShipNotes} placeholder="Gate code, best drop-off spot, etc." rows={2} />

        </>)}

        {error && <p className="text-[13px] mb-2" style={{ ...body, color: T.alert }}>{error}</p>}
        {saved && !hasChanges && <p className="text-[13px] mb-2" style={{ ...body, color: T.good }}>Saved. It's live on the player app now.</p>}
        </DeskSections>
      </div>
    </div>
    {(hasChanges || saving) && (
      <div className="absolute left-3 right-3 flex items-center gap-3" style={{ bottom: "calc(12px + env(safe-area-inset-bottom, 0px))", padding: "8px 8px 8px 16px", borderRadius: T.rFloat, background: T.glassFill, backdropFilter: T.glassBlur, WebkitBackdropFilter: T.glassBlur, border: T.glassBorder, boxShadow: T.shadowFloat, zIndex: 50 }}>
        <span className="flex-1 text-[13px]" style={{ ...body, color: T.ashDim }}>Unsaved changes</span>
        <button onClick={handleSave} disabled={saving} className="px-6 text-[14px] font-semibold transition-transform duration-100 active:scale-[0.98]" style={{ ...body, minHeight: 52, borderRadius: 14, background: T.accent, color: T.onAccent, opacity: saving ? 0.6 : 1 }}>
          {saving ? "Saving…" : "Save"}
        </button>
      </div>
    )}
    </div>
  );
}

const GAME_TYPES = [
  { key: "OUTDOOR", label: "Open Play" },
  { key: "MILSIM", label: "MilSim" },
  { key: "INDOOR", label: "Indoor" },
  { key: "SPEEDSOFT", label: "Speedsoft" },
  { key: "TOURNAMENT", label: "Tournament" },
];
// Patch rules can also target Major (organizer) events, which carry
// type "MAJOR" instead of a game type (2026-11-23). Not offered in the
// field event editor.
const PATCH_EVENT_TYPES = [...GAME_TYPES, { key: "MAJOR", label: "Major" }];

// The real landing page when an owner taps into one of their events — a
// summary with real stats, not straight into the edit form. Mirrors
// FieldOverviewScreen's exact pattern: view first, edit is one tap away
// via the pencil icon.
// ── Teams & Roles (2026-11-23) ──────────────────────────────────────────────
// The editor shows Teams, one shared Roles list (spots per team) and Other
// questions; it saves them as plain `selectionGroups` so the server, Stripe
// metadata, roster and CSV keep working unchanged:
//  - one team group  { kind: "team", label: "Team", required: true }
//  - one role group per team { kind: "role", label: "Role", required: true,
//    showIf: { groupId: <team group>, choiceId: <team> } } — the server only
//    asks for (and only accepts) the role group of the picked team. Each
//    role choice carries `roleKey`, the shared role it came from.
//  - other questions { kind: "question" } (and any group saved by the old
//    editor, which had no `kind`).
// With roles but no teams, one role group with no showIf is saved.
const NO_TEAM = "_none";
const TEAM_GROUP_ID = "team";

function centsToText(c) { return c ? String(c / 100) : ""; }
function capToText(c) { return typeof c === "number" ? String(c) : ""; }

function splitSelectionGroups(list) {
  const all = (Array.isArray(list) ? list : []).filter((g) => g && g.id && Array.isArray(g.choices));
  const teamGroup = all.find((g) => g.kind === "team") || null;
  const roleGroups = all.filter((g) => g.kind === "role");
  const teams = teamGroup
    ? teamGroup.choices.map((c) => ({ id: c.id, label: c.label || "", price: centsToText(c.priceCents), capacity: capToText(c.capacity) }))
    : [];
  const roles = [];
  const byKey = {};
  const roleGroupIds = {};
  roleGroups.forEach((g) => {
    const teamId = g.showIf?.choiceId || NO_TEAM;
    roleGroupIds[teamId] = g.id;
    g.choices.forEach((c) => {
      const key = c.roleKey || c.id;
      if (!byKey[key]) {
        byKey[key] = { key, label: c.label || "", price: centsToText(c.priceCents), spots: {}, choiceIds: {} };
        roles.push(byKey[key]);
      }
      byKey[key].spots[teamId] = capToText(c.capacity);
      byKey[key].choiceIds[teamId] = c.id;
    });
  });
  return {
    teamGroupId: teamGroup?.id || TEAM_GROUP_ID,
    teams,
    roles,
    roleGroupIds,
    questions: all.filter((g) => g.kind !== "team" && g.kind !== "role"),
  };
}

function buildTeamRoleGroups(tr) {
  const toCap = (v) => { const n = parseInt(v, 10); return Number.isFinite(n) && n > 0 ? n : null; };
  const toCents = (v) => Math.round((parsePrice(v) || 0) * 100);
  const teams = tr.teams.filter((t) => t.label.trim());
  const roles = tr.roles.filter((r) => r.label.trim());
  const out = [];
  const roleChoices = (teamId) => roles.map((r) => ({
    id: r.choiceIds?.[teamId] || `${teamId}__${r.key}`,
    roleKey: r.key,
    label: r.label.trim(),
    priceCents: toCents(r.price),
    capacity: toCap(r.spots?.[teamId]),
  }));
  if (teams.length > 0) {
    out.push({
      id: tr.teamGroupId, kind: "team", label: "Team", required: true,
      choices: teams.map((t) => ({ id: t.id, label: t.label.trim(), priceCents: toCents(t.price), capacity: toCap(t.capacity) })),
    });
    if (roles.length > 0) {
      teams.forEach((t) => {
        out.push({
          id: tr.roleGroupIds?.[t.id] || `role_${t.id}`, kind: "role", label: "Role", required: true,
          showIf: { groupId: tr.teamGroupId, choiceId: t.id },
          choices: roleChoices(t.id),
        });
      });
    }
  } else if (roles.length > 0) {
    out.push({ id: tr.roleGroupIds?.[NO_TEAM] || "role_all", kind: "role", label: "Role", required: true, choices: roleChoices(NO_TEAM) });
  }
  return out;
}

// Display label for a group: a team's role group reads "Green Team roles".
function selectionGroupTitle(g, allGroups) {
  if (g?.kind === "role" && g.showIf) {
    const tg = (allGroups || []).find((x) => x.id === g.showIf.groupId);
    const team = tg?.choices?.find((c) => c.id === g.showIf.choiceId);
    if (team?.label) return `${team.label} roles`;
  }
  return g?.label || "";
}

// CSV columns for a booking's picks: every role group folds into one "Role"
// column (a booking only ever has its own team's role).
function selectionCsvColumns(groups) {
  const list = Array.isArray(groups) ? groups : [];
  const roleIds = list.filter((g) => g.kind === "role").map((g) => g.id);
  const cols = [];
  list.forEach((g) => {
    if (g.kind === "role") {
      if (g.id === roleIds[0]) cols.push({ label: "Role", ids: roleIds });
    } else {
      cols.push({ label: g.label, ids: [g.id] });
    }
  });
  return cols;
}

// Desktop editor (2026-12-16): the team-then-role picker the way players
// see it, from the editor's unsaved teams and roles. Display only.
function TeamsRolesPreview({ tr }) {
  const [pick, setPick] = useState(null);
  const teams = (tr.teams || []).filter((t) => (t.label || "").trim());
  const team = teams.find((t) => t.id === pick) || teams[0] || null;
  const roles = (tr.roles || []).filter((r) => (r.label || "").trim() && (!team || String(r.spots?.[team.id] ?? "") !== "0"));
  const money = (v) => { const n = parseFloat(String(v || "").replace(/[^0-9.]/g, "")); return n > 0 ? ` · +$${n % 1 ? n.toFixed(2) : n}` : ""; };
  const chip = (on) => ({ ...body, borderRadius: 12, border: `1px solid ${on ? "#1554B8" : "#2A3B57"}`, background: on ? "#1554B8" : "transparent", color: "#FFFFFF" });
  return (
    <div className="mt-3 p-5" style={{ borderRadius: 24, background: "#0F1A2B", border: `1px solid ${T.line}` }}>
      {teams.length === 0 && roles.length === 0 ? (
        <div className="text-[13px]" style={{ ...body, color: "#9FB4D3" }}>Add a team or a role to see the picker.</div>
      ) : (<>
        {teams.length > 1 && (<>
          <div className="text-[12px]" style={{ ...body, color: "#9FB4D3" }}>Pick your team</div>
          <div className="flex flex-wrap gap-2 mt-2 mb-4">
            {teams.map((t) => (
              <button key={t.id} onClick={() => setPick(t.id)} className="flex-1 text-[13px] font-semibold py-2.5 px-2" style={chip(team?.id === t.id)}>{t.label}{money(t.price)}</button>
            ))}
          </div>
        </>)}
        {roles.length > 0 && (<>
          <div className="text-[12px]" style={{ ...body, color: "#9FB4D3" }}>{team ? `Pick your role on ${team.label}` : "Pick your role"}</div>
          <div className="flex flex-col gap-2 mt-2">
            {roles.map((r) => {
              const spots = team ? r.spots?.[team.id] : null;
              return (
                <div key={r.key} className="flex justify-between gap-2 text-[13px] py-2.5 px-3" style={{ ...body, borderRadius: 12, border: "1px solid #2A3B57", color: "#FFFFFF" }}>
                  <span>{r.label}</span><span style={{ color: "#9FB4D3" }}>{spots ? `${spots} spots` : "Open"}{money(r.price)}</span>
                </div>
              );
            })}
          </div>
        </>)}
      </>)}
    </div>
  );
}

function TeamsRolesEditor({ tr, setTr, lockedIds }) {
  const inputStyle = { ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash };
  const headStyle = { ...mono, color: T.ashFaint, letterSpacing: "0.04em" };
  const teamLocked = (t) => lockedIds.has(t.id);
  const roleLocked = (r) => Object.values(r.choiceIds || {}).some((id) => lockedIds.has(id));
  const teamCols = tr.teams.length > 0 ? tr.teams : [{ id: NO_TEAM, label: "" }];

  const addTeam = () => setTr({ ...tr, teams: [...tr.teams, { id: `t${Date.now().toString(36)}${tr.teams.length}`, label: "", price: "", capacity: "" }] });
  const updateTeam = (i, key, value) => setTr({ ...tr, teams: tr.teams.map((t, idx) => (idx === i ? { ...t, [key]: value } : t)) });
  const removeTeam = (i) => setTr({ ...tr, teams: tr.teams.filter((_, idx) => idx !== i) });
  const addRole = () => setTr({ ...tr, roles: [...tr.roles, { key: `r${Date.now().toString(36)}${tr.roles.length}`, label: "", price: "", spots: {}, choiceIds: {} }] });
  const updateRole = (i, patch) => setTr({ ...tr, roles: tr.roles.map((r, idx) => (idx === i ? { ...r, ...patch } : r)) });
  const removeRole = (i) => setTr({ ...tr, roles: tr.roles.filter((_, idx) => idx !== i) });

  return (
    <>
      <div className="mb-2 flex items-center justify-between">
        <label className="text-[10px] font-semibold uppercase" style={headStyle}>Teams</label>
        <button onClick={addTeam} className="text-[12px] font-semibold transition-transform duration-100 active:scale-95" style={{ ...body, color: T.accent }}>+ Add Team</button>
      </div>
      <p className="text-[11px] mb-2 -mt-1" style={{ ...body, color: T.ashFaint }}>
        Players pick one team when they book. Leave empty if your event has no teams.
      </p>
      {tr.teams.length > 0 && (
        <div className="mb-3 p-3" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
          <div className="flex gap-2 mb-1 text-[10px] font-semibold uppercase" style={headStyle}>
            <span className="flex-1">Team name</span><span className="w-16">Spots</span><span className="w-16">Extra cost</span><span className="w-9" />
          </div>
          {tr.teams.map((t, i) => (
            <div key={t.id} className="flex gap-2 mb-2">
              <input value={t.label} onChange={(e) => updateTeam(i, "label", e.target.value)} placeholder="e.g. Green Team"
                className="flex-1 min-w-0 px-2.5 py-2 text-[13px] bg-transparent outline-none" style={inputStyle} />
              <input value={t.capacity} onChange={(e) => updateTeam(i, "capacity", e.target.value.replace(/[^0-9]/g, ""))} placeholder="No limit" inputMode="numeric"
                className="w-16 px-2 py-2 text-[12px] bg-transparent outline-none" style={inputStyle} />
              <input value={t.price} onChange={(e) => updateTeam(i, "price", e.target.value)} placeholder="$0" inputMode="decimal"
                className="w-16 px-2 py-2 text-[12px] bg-transparent outline-none" style={inputStyle} />
              {teamLocked(t) ? <span className="w-9 flex-shrink-0" /> : (
                <button onClick={() => removeTeam(i)} aria-label="Remove team" className="w-9 h-9 flex-shrink-0 flex items-center justify-center transition-transform duration-100 active:scale-90" style={{ background: T.panelAlt, borderRadius: T.rPill }}>
                  <Trash2 size={14} color={T.alert} />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="mb-2 flex items-center justify-between">
        <label className="text-[10px] font-semibold uppercase" style={headStyle}>Roles</label>
        <button onClick={addRole} className="text-[12px] font-semibold transition-transform duration-100 active:scale-95" style={{ ...body, color: T.accent }}>+ Add Role</button>
      </div>
      <p className="text-[11px] mb-2 -mt-1" style={{ ...body, color: T.ashFaint }}>
        {tr.teams.length > 0
          ? "Roles are shared by every team. After picking a team, players pick one of its roles. Spots are per team."
          : "Players pick one role when they book. Leave empty if your event has no roles."}
      </p>
      {tr.roles.map((r, i) => (
        <div key={r.key} className="mb-3 p-3" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
          <div className="flex gap-2 mb-1 text-[10px] font-semibold uppercase" style={headStyle}>
            <span className="flex-1">Role name</span><span className="w-16">Extra cost</span><span className="w-9" />
          </div>
          <div className="flex gap-2 mb-2">
            <input value={r.label} onChange={(e) => updateRole(i, { label: e.target.value })} placeholder="e.g. Rifleman, Medic, Sniper"
              className="flex-1 min-w-0 px-2.5 py-2 text-[13px] bg-transparent outline-none" style={inputStyle} />
            <input value={r.price} onChange={(e) => updateRole(i, { price: e.target.value })} placeholder="$0" inputMode="decimal"
              className="w-16 px-2 py-2 text-[12px] bg-transparent outline-none" style={inputStyle} />
            {roleLocked(r) ? <span className="w-9 flex-shrink-0" /> : (
              <button onClick={() => removeRole(i)} aria-label="Remove role" className="w-9 h-9 flex-shrink-0 flex items-center justify-center transition-transform duration-100 active:scale-90" style={{ background: T.panelAlt, borderRadius: T.rPill }}>
                <Trash2 size={14} color={T.alert} />
              </button>
            )}
          </div>
          <div className="text-[10px] font-semibold uppercase mb-1" style={headStyle}>Spots{tr.teams.length > 0 ? " per team" : ""}</div>
          <div className="flex flex-wrap gap-2">
            {teamCols.map((t) => (
              <label key={t.id} className="flex items-center gap-1.5 text-[12px]" style={{ ...body, color: T.ashDim }}>
                {t.label ? <span className="truncate max-w-[96px]">{t.label.trim() || "Team"}</span> : null}
                <input value={r.spots?.[t.id] || ""} onChange={(e) => updateRole(i, { spots: { ...(r.spots || {}), [t.id]: e.target.value.replace(/[^0-9]/g, "") } })}
                  placeholder="No limit" inputMode="numeric"
                  className="w-20 px-2 py-1.5 text-[12px] bg-transparent outline-none" style={inputStyle} />
              </label>
            ))}
          </div>
        </div>
      ))}
      <p className="text-[11px] mb-4" style={{ ...body, color: T.ashFaint }}>
        Spots: leave blank for no limit. Every person in a party takes a spot. Extra cost is added to the ticket price; leave blank for $0.
        {(tr.teams.some(teamLocked) || tr.roles.some(roleLocked)) ? " Players have already booked, so existing teams and roles can be renamed or re-spotted but not removed." : ""}
      </p>
    </>
  );
}

// Per-group head count for an organizer event's Team / Role / Options
// groups: "Green 42/50, Red 38/50". Counts every head in a party (a booking
// of 3 adds 3), the same way the server's hard cap does. A choice past its
// cap (a paid-checkout race can overshoot by a head or two) shows in red.
// Renders nothing for an event with no selection groups.
function SelectionTally({ event, bookings }) {
  const groups = (Array.isArray(event?.selectionGroups) ? event.selectionGroups : []).filter((g) => g?.id && Array.isArray(g.choices));
  if (groups.length === 0) return null;
  const taken = {};
  (bookings || []).forEach((b) => {
    const heads = Math.max(1, Number(b.attendeeCount) || 1);
    (Array.isArray(b.selections) ? b.selections : []).forEach((x) => {
      const k = `${x.groupId}:${x.choiceId}`;
      taken[k] = (taken[k] || 0) + heads;
    });
  });
  return (
    <div className="mb-4">
      {groups.map((g) => (
        <div key={g.id} className="p-3 mb-2" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
          <div className="text-[10px] font-semibold uppercase mb-2" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.04em" }}>{selectionGroupTitle(g, groups)}</div>
          <div className="flex flex-col gap-1.5">
            {g.choices.map((c) => {
              const n = taken[`${g.id}:${c.id}`] || 0;
              const over = typeof c.capacity === "number" && n > c.capacity;
              return (
                <div key={c.id} className="flex items-center justify-between text-[12px]" style={{ ...body, color: T.ashDim }}>
                  <span>{c.label}</span>
                  <span style={{ ...mono, color: over ? T.alert : T.accent, fontWeight: 600 }}>{n}{typeof c.capacity === "number" ? ` / ${c.capacity}` : ""}</span>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

// Guest checkout (Phase C): the button for the organizer's own website.
// Copy the snippet or link, show a QR for flyers, resend the email.
function TicketButtonCard({ ev }) {
  const url = guestPageUrl(ev.id);
  const html = guestButtonHtml({ eventId: ev.id, style: ev.guestButtonStyle, text: ev.guestButtonText });
  const [qr, setQr] = useState(null);
  const [copied, setCopied] = useState("");
  const [sending, setSending] = useState(false);
  const [note, setNote] = useState("");
  useEffect(() => {
    QRCode.toDataURL(url, { width: 240, margin: 2, color: { dark: "#111315", light: "#FFFFFF" } }).then(setQr).catch(() => {});
  }, [url]);
  const copy = async (text, what) => {
    try { await navigator.clipboard.writeText(text); setCopied(what); setTimeout(() => setCopied(""), 2000); } catch { setNote("Couldn't copy. Select and copy it by hand."); }
  };
  const resend = async () => {
    setSending(true); setNote("");
    try {
      await httpsCallable(functions, "resendGuestButtonEmail")({ eventId: ev.id });
      setNote("Sent. Check your inbox.");
    } catch (err) {
      setNote(err?.message || "Couldn't send. Try again.");
    } finally { setSending(false); }
  };
  return (
    <div className="mt-2 p-3" style={{ background: T.panel, borderRadius: T.rCard, border: `1px solid ${T.line}` }}>
      <div className="flex items-center justify-between mb-2">
        <span className="text-[13px] font-semibold" style={{ ...body, color: T.ash }}>Ticket button for your website</span>
        {ev.draft && <span className="text-[11px]" style={{ ...body, color: T.ashDim }}>Works once published</span>}
      </div>
      <div className="p-4 mb-2" style={{ background: "#FFFFFF", borderRadius: 8, border: `1px solid ${T.line}` }} dangerouslySetInnerHTML={{ __html: html }} />
      <div className="flex flex-wrap gap-2 mb-2">
        <button onClick={() => copy(html, "snippet")} className="px-3 py-2 text-[12px] font-semibold" style={{ ...body, background: T.accent, color: T.onAccent, borderRadius: 999 }}>{copied === "snippet" ? "Copied" : "Copy button code"}</button>
        <button onClick={() => copy(url, "link")} className="px-3 py-2 text-[12px] font-semibold" style={{ ...body, border: `1px solid ${T.line}`, color: T.ash, borderRadius: 999 }}>{copied === "link" ? "Copied" : "Copy link"}</button>
        <button onClick={resend} disabled={sending || ev.draft} className="px-3 py-2 text-[12px] font-semibold" style={{ ...body, border: `1px solid ${T.line}`, color: T.ash, borderRadius: 999, opacity: sending || ev.draft ? 0.5 : 1 }}>{sending ? "Sending…" : "Email it to me"}</button>
      </div>
      <p className="text-[11px] mb-2" style={{ ...body, color: T.ashDim }}>
        Paste the button code into your site (Squarespace: add a Code block). Changed the style or text in the editor? Paste it again.
      </p>
      {qr && (
        <div className="flex items-center gap-3">
          <img src={qr} alt="QR code for the ticket page" style={{ width: 96, height: 96, borderRadius: 6 }} />
          <a href={qr} download={`${(ev.title || "tickets").replace(/[^A-Za-z0-9 _-]/g, "")} tickets QR.png`} className="text-[12px] font-semibold" style={{ ...body, color: T.accent }}>Download QR for flyers</a>
        </div>
      )}
      {note && <p className="text-[12px] mt-2" style={{ ...body, color: T.ashDim }}>{note}</p>}
    </div>
  );
}

// Pack List results (2026-12-18, Michael): every checked-in person and how
// their staff gear check went (Passed / Failed / Not checked), headed by
// "N/N passed · %". Only checked-in people count, since check-in comes first
// and the gear check happens later in the day. Per person, like the check
// itself. Live: the organizer's own bookings and packing docs.
function PackResultsScreen({ ev, onBack }) {
  const { bookings, bookingsLoading } = useEventBookings(ev.id);
  const attendeeDetails = useAttendeeDetails(ev.id, bookings);
  const [packing, setPacking] = useState({});
  const [packLoading, setPackLoading] = useState(true);
  const [filter, setFilter] = useState("all"); // all | none | failed | passed
  const [openId, setOpenId] = useState(null);
  useEffect(() => onSnapshot(
    collection(db, "events", ev.id, "packing"),
    (snap) => { setPacking(Object.fromEntries(snap.docs.map((d) => [d.id, d.data()]))); setPackLoading(false); },
    (err) => { console.error("pack results read failed:", err); setPackLoading(false); }
  ), [ev.id]);

  const labelOf = Object.fromEntries(packingItems(ev.packingList).map((i) => [i.id, i.label]));
  const people = [];
  bookings.filter((b) => b.checkedIn).forEach((b) => {
    const uid = b.uid || b.id;
    const kids = attendeeDetails[uid] || [];
    packingAttendeeKeys(b, kids.map((a) => a.dependentId || a.id)).forEach((key) => {
      const kid = key === "self" ? null : kids.find((a) => (a.dependentId || a.id) === key);
      const rec = packing[uid]?.staffCheck?.[key] || null;
      people.push({
        id: `${uid}:${key}`,
        name: key === "self" ? (b.callsign || "Player") : (kid?.callsign || kid?.fullName || "Child"),
        party: key === "self" ? "" : (b.callsign || ""),
        status: !rec ? "none" : rec.status === "passed" ? "passed" : "failed",
        rec,
      });
    });
  });
  const order = { failed: 0, none: 1, passed: 2 };
  people.sort((a, b) => order[a.status] - order[b.status] || a.name.localeCompare(b.name));
  const n = { passed: 0, failed: 0, none: 0 };
  people.forEach((p) => { n[p.status] += 1; });
  const total = people.length;
  const pctPassed = total ? Math.round((n.passed / total) * 100) : 0;
  const shown = filter === "all" ? people : people.filter((p) => p.status === filter);
  const loading = bookingsLoading || packLoading;
  const chip = (key, label) => (
    <button key={key} onClick={() => setFilter(key)} className="px-3 text-[12px] font-semibold flex-shrink-0" style={{ ...body, minHeight: 36, borderRadius: T.rPill, background: filter === key ? T.ash : T.panel, color: filter === key ? T.onAsh : T.ash, border: `1px solid ${filter === key ? T.ash : T.line}` }}>
      {label}
    </button>
  );
  return (
    <div className="h-full overflow-y-auto pb-24" style={{ ...flatBg }}>
      <StaffHeader title="Pack List checks" sub={ev.title} onBack={onBack} />
      <div className="px-4 pt-4">
        {loading ? (
          <div className="text-[13px] py-6 text-center" style={{ ...body, color: T.ashFaint }}>Loading…</div>
        ) : (
          <>
            <div className="p-4 mb-3" style={{ background: T.panel, borderRadius: T.rCard, border: `1px solid ${T.line}` }}>
              <div className="text-[11px] font-semibold uppercase" style={{ ...mono, color: T.ashDim, letterSpacing: "0.08em" }}>Passed</div>
              <div className="flex items-baseline gap-3 mt-1">
                <div className="text-[34px] font-bold leading-none" style={{ ...cond, color: T.ash }}>{n.passed}<span style={{ color: T.ashFaint, fontSize: 22 }}>/{total}</span></div>
                <div className="text-[20px] font-bold" style={{ ...cond, color: total && n.passed === total ? T.good : T.ashDim }}>{pctPassed}%</div>
              </div>
              <div className="text-[12px] mt-1.5" style={{ ...body, color: T.ashFaint }}>
                {total === 0 ? "Nobody's checked in yet." : `Of ${total} checked-in ${total === 1 ? "person" : "people"} · ${n.failed} failed · ${n.none} not checked`}
              </div>
            </div>
            {total > 0 && (
              <div className="flex gap-2 mb-3 overflow-x-auto pb-1">
                {chip("all", `All ${total}`)}
                {chip("none", `Not checked ${n.none}`)}
                {chip("failed", `Failed ${n.failed}`)}
                {chip("passed", `Passed ${n.passed}`)}
              </div>
            )}
            {total > 0 && shown.length === 0 && <p className="text-[13px] px-1" style={{ ...body, color: T.ashFaint }}>Nobody here.</p>}
            <div className="desk-tiles">
            {shown.map((p) => {
              const open = openId === p.id && !!p.rec;
              const at = p.rec?.at?.toDate ? p.rec.at.toDate().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : "";
              return (
                <div key={p.id} className="mb-2" style={{ background: T.panel, borderRadius: T.rCard, border: `1px solid ${p.status === "failed" ? T.alert : T.line}` }}>
                  <button onClick={() => setOpenId(open ? null : p.id)} className="w-full p-3 flex items-center justify-between gap-3 text-left">
                    <div className="min-w-0">
                      <div className="text-[14px] font-semibold truncate" style={{ ...body, color: T.ash }}>{p.name}</div>
                      {p.party && <div className="text-[11px] truncate" style={{ ...body, color: T.ashFaint }}>With {p.party}</div>}
                    </div>
                    {p.status === "passed" ? <Pill label="Passed" tone="good" />
                      : p.status === "failed" ? <Pill label={`Failed · ${p.rec.missing?.length || 0} missing`} tone="alert" />
                      : <Pill label="Not checked" />}
                  </button>
                  {open && (
                    <div className="px-3 pb-3" style={{ borderTop: `1px solid ${T.line}` }}>
                      {p.status === "failed" && (p.rec.missing || []).length > 0 && (
                        <div className="pt-2">
                          <div className="text-[10px] font-semibold uppercase mb-1" style={{ ...mono, color: T.alert, letterSpacing: "0.08em" }}>Missing</div>
                          {(p.rec.missing || []).map((id) => (
                            <div key={id} className="text-[13px]" style={{ ...body, color: T.ash }}>{labelOf[id] || "Removed item"}</div>
                          ))}
                        </div>
                      )}
                      <div className="text-[11px] pt-2" style={{ ...body, color: T.ashFaint }}>
                        Checked{p.rec.byName ? ` by ${p.rec.byName}` : ""}{at ? ` at ${at}` : ""}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function EventOverviewScreen({ ev, onBack, onEdit, onOpenRoster, onOpenCheckIn, allMyEvents, onOpenStaff, onOpenAnalytics, onOpenSchedule, onOpenBookingEmail, onOpenPackResults }) {
  const isDesktop = useIsDesktop();
  // Local date, not UTC: in Michigan the UTC date rolls over at 7-8 PM, which
  // used to flip an event to "past" on the evening of its own day.
  const today = localDateStr();
  const isPast = !ev.draft && !!(ev.endDate || ev.date) && (ev.endDate || ev.date) < today;

  // After-Action Report data - only fetched for a past, non-draft event
  // (each hook's own falsy-id/empty-events short-circuit makes this free
  // for an upcoming event's overview). New-vs-returning specifically is
  // the expensive one (the owner's entire multi-event booking history) -
  // deliberately gated the same way, per the 2026-09-28 scoping's
  // Decision #4, rather than fetched unconditionally.
  const { bookings: aarBookings, bookingsLoading: aarBookingsLoading } = useEventBookings(ev.id);
  const { signatures: aarSignatures, signaturesLoading: aarSigsLoading } = useEventWaivers(ev.id, ev.hostOwnerId, ev.fieldId);
  const { interestedCount: aarInterestedCount } = useEventInterestedCount(isPast ? ev.id : null);
  const { reservationBookings: aarAllBookings } = useOwnerReservationStats(isPast ? (allMyEvents || []) : []);

  let aarStats = null;
  if (isPast && !aarBookingsLoading) {
    const reservedCount = aarBookings.length;
    const checkedInCount = aarBookings.filter((b) => b.checkedIn).length;
    const revenueCents = aarBookings.reduce((sum, b) => {
      if (!b.paid || typeof b.amountPaidCents !== "number") return sum;
      return sum + (b.amountPaidCents - (typeof b.bookingFeeCents === "number" ? b.bookingFeeCents : 0) - (typeof b.skinCents === "number" ? b.skinCents : 0));
    }, 0);
    const rentalCounts = {};
    aarBookings.forEach((b) => {
      (b.selectedRentals || []).forEach((r) => {
        rentalCounts[r.name] = (rentalCounts[r.name] || 0) + (Number.isInteger(r.qty) && r.qty > 0 ? r.qty : 1);
      });
    });
    const choiceCounts = {};
    aarBookings.forEach((b) => {
      if (b.selectedChoiceLabel) choiceCounts[b.selectedChoiceLabel] = (choiceCounts[b.selectedChoiceLabel] || 0) + 1;
    });
    const classified = classifyReturning(aarAllBookings).filter((b) => b.eventId === ev.id);
    const returningCount = classified.filter((b) => b.isReturning).length;

    aarStats = {
      reservedCount,
      checkedInCount,
      noShowCount: reservedCount - checkedInCount,
      checkInRate: reservedCount > 0 ? (checkedInCount / reservedCount) * 100 : null,
      revenueCents,
      // Event waiver docs only — venue waiver docs and "not playing"
      // acknowledgements are counted on their own.
      waiverCount: aarSignatures.filter((s) => !isVenueSig(s) && s.guardianAbsent !== true).length,
      venueWaiverCount: aarSignatures.filter(isVenueSig).length,
      interestedCount: aarInterestedCount,
      rentalCounts,
      choiceCounts,
      returningCount,
      newCount: classified.length - returningCount,
      classifiedCount: classified.length,
    };
  }

  const todayStr = localDateStr();
  const cap = typeof ev.maxCapacity === "number" ? ev.maxCapacity : null;
  const signedUidsLive = fullySignedUids(aarSignatures, ev);
  const missingWaiversLive = eventNeedsWaivers(ev) ? aarBookings.filter((b) => !signedUidsLive.has(b.uid) && !b.paperWaiver).length : 0;
  const rentalsLive = {};
  aarBookings.forEach((b) => (b.selectedRentals || []).forEach((r) => {
    rentalsLive[r.name] = (rentalsLive[r.name] || 0) + (Number.isInteger(r.qty) && r.qty > 0 ? r.qty : 1);
  }));
  const whenLine = [
    dateParts(ev.date)?.long || ev.date || "No date set",
    ev.endDate ? `– ${dateParts(ev.endDate)?.long || ev.endDate}` : null,
    ev.startTime ? `· ${formatTimeStr(ev.startTime)}${ev.endTime ? ` – ${formatTimeStr(ev.endTime)}` : ""}` : null,
  ].filter(Boolean).join(" ");
  const iconBtn = { width: 44, height: 44, borderRadius: 12, background: T.panel, border: `1px solid ${T.line}` };
  const card = { background: T.panel, border: `1px solid ${T.line}`, borderRadius: T.rCard };
  const projected = (() => {
    if (ev.priceOptions?.choices?.length) return "Price varies";
    const p = parsePrice(ev.price);
    const c2 = typeof ev.maxCapacity === "number" ? ev.maxCapacity : parseInt(ev.maxCapacity, 10);
    return p && c2 ? formatMoney(Math.round(p * c2 * 100)) : null;
  })();

  return (
    <div className="h-full relative">
    <div className="h-full overflow-y-auto" style={{ ...flatBg, paddingBottom: 120 }}>
      <div style={{ background: `linear-gradient(180deg, ${T.panelAlt} 0%, ${T.void} 100%)`, padding: "12px 12px 18px" }}>
        <div className="flex justify-between">
          <button onClick={onBack} aria-label="Back" className="flex items-center justify-center transition-transform duration-100 active:scale-90" style={iconBtn}>
            <ChevronLeft size={20} color={T.ash} />
          </button>
          <button onClick={onEdit} aria-label="Edit event" className="flex items-center justify-center transition-transform duration-100 active:scale-90" style={iconBtn}>
            <Pencil size={18} color={T.ash} />
          </button>
        </div>
        <div style={{ padding: "14px 8px 0" }}>
          <div className="flex items-center gap-2.5 flex-wrap">
            {eventStatusPill(ev, todayStr)}
            <span className="text-[10px] font-semibold uppercase" style={{ ...mono, color: T.ashDim, letterSpacing: "0.08em" }}>{whenLine}</span>
          </div>
          <div className="text-[38px] font-bold uppercase mt-2" style={{ ...cond, color: T.ash, lineHeight: 0.95 }}>{ev.title}</div>
          <div className="text-[13px] mt-2" style={{ ...body, color: T.ashDim }}>{ev.fieldName || ev.venueName}{ev.isMajor && ev.venueCity ? ` · ${ev.venueCity}${ev.venueState ? `, ${ev.venueState}` : ""}` : ""}</div>
        </div>
      </div>

      <div className="px-4">
        <DeskSections desktop={isDesktop} heads={DESK_HEADS} minWidth={300} gap={20}>
        <VenueStatusCard ev={ev} onEdit={onEdit} />
        <div data-full className="grid grid-cols-3 gap-2 mt-1">
          <StatTile label="Booked" onClick={() => onOpenRoster(ev)} value={<>{ev.bookedCount || 0}{cap ? <span style={{ color: T.ashFaint, fontSize: 16 }}>/{cap}</span> : null}</>} />
          <StatTile label="Collected" value={aarBookingsLoading ? "…" : formatMoney(paidTakeCents(aarBookings))} />
          {eventNeedsWaivers(ev) ? (
            <StatTile label="Waivers" value={aarBookingsLoading || aarSigsLoading ? "…" : <>{aarBookings.length - missingWaiversLive}<span style={{ color: T.ashFaint, fontSize: 16 }}>/{aarBookings.length}</span></>} />
          ) : (
            <StatTile label="Interested" value={ev.interestCount || 0} />
          )}
        </div>
        {onOpenAnalytics && !ev.draft && !ev.deleted && (
          <button onClick={() => onOpenAnalytics(ev)} className="w-full mt-2 p-3 flex items-center justify-between text-left transition-transform duration-100 active:scale-[0.99]" style={{ background: T.panel, borderRadius: T.rCard, border: `1px solid ${T.line}` }}>
            <span className="flex items-center gap-2 text-[13px] font-semibold" style={{ ...body, color: T.ash }}><TrendingUp size={15} color={T.ashDim} /> Analytics</span>
            <span className="flex items-center gap-1 text-[12px]" style={{ ...body, color: T.ashDim }}>Sales, views, check-ins <ChevronRight size={14} color={T.ashFaint} /></span>
          </button>
        )}
        {onOpenPackResults && ev.isMajor && hasPackingList(ev) && !ev.draft && !ev.deleted && !ev.canceled && (
          <button onClick={() => onOpenPackResults(ev)} className="w-full mt-2 p-3 flex items-center justify-between text-left transition-transform duration-100 active:scale-[0.99]" style={{ background: T.panel, borderRadius: T.rCard, border: `1px solid ${T.line}` }}>
            <span className="flex items-center gap-2 text-[13px] font-semibold" style={{ ...body, color: T.ash }}><Check size={15} color={T.ashDim} /> Pack List checks</span>
            <span className="flex items-center gap-1 text-[12px]" style={{ ...body, color: T.ashDim }}>Passed, failed, not checked <ChevronRight size={14} color={T.ashFaint} /></span>
          </button>
        )}
        {onOpenStaff && !ev.deleted && !ev.canceled && (
          <button onClick={() => onOpenStaff(ev)} className="w-full mt-2 p-3 flex items-center justify-between text-left transition-transform duration-100 active:scale-[0.99]" style={{ background: T.panel, borderRadius: T.rCard, border: `1px solid ${T.line}` }}>
            <span className="flex items-center gap-2 text-[13px] font-semibold" style={{ ...body, color: T.ash }}><Users size={15} color={T.ashDim} /> Crew</span>
            <span className="text-[12px]" style={{ ...body, color: (ev.staffSummary?.declined || []).length > 0 ? T.alert : T.ashDim }}>
              {(ev.staffSummary?.assigned || 0) > 0 ? `${ev.staffSummary.assigned} working${(ev.staffSummary?.declined || []).length > 0 ? ` · ${ev.staffSummary.declined.length} can't make it` : ""}` : ev.staffNotNeeded ? "Running it yourself" : "Add your crew"}
            </span>
          </button>
        )}
        {onOpenSchedule && ev.isMajor && !ev.deleted && !ev.canceled && (
          <button onClick={() => onOpenSchedule(ev)} className="w-full mt-2 p-3 flex items-center justify-between text-left transition-transform duration-100 active:scale-[0.99]" style={{ background: T.panel, borderRadius: T.rCard, border: `1px solid ${T.line}` }}>
            <span className="flex items-center gap-2 text-[13px] font-semibold" style={{ ...body, color: T.ash }}><Calendar size={15} color={T.ashDim} /> Schedule of Events</span>
            <span className="flex items-center gap-1 text-[12px]" style={{ ...body, color: T.ashDim }}>{Array.isArray(ev.schedule) && ev.schedule.length ? `${ev.schedule.length} ${ev.schedule.length === 1 ? "item" : "items"}` : "Add one"} <ChevronRight size={14} color={T.ashFaint} /></span>
          </button>
        )}
        {onOpenBookingEmail && ev.isMajor && !ev.deleted && !ev.canceled && (
          <button onClick={() => onOpenBookingEmail(ev)} className="w-full mt-2 p-3 flex items-center justify-between text-left transition-transform duration-100 active:scale-[0.99]" style={{ background: T.panel, borderRadius: T.rCard, border: `1px solid ${T.line}` }}>
            <span className="flex items-center gap-2 text-[13px] font-semibold" style={{ ...body, color: T.ash }}><Mail size={15} color={T.ashDim} /> Booking Email</span>
            <span className="flex items-center gap-1 text-[12px]" style={{ ...body, color: T.ashDim }}>{(() => { const n = Array.isArray(ev.bookingEmail?.docs) ? ev.bookingEmail.docs.length : 0; const m = !!ev.bookingEmail?.message; return n || m ? [m ? "Message" : null, n ? `${n} ${n === 1 ? "PDF" : "PDFs"}` : null].filter(Boolean).join(" · ") : "Message, orders PDFs"; })()} <ChevronRight size={14} color={T.ashFaint} /></span>
          </button>
        )}
        {ev.isMajor && ev.guestCheckout && !ev.deleted && !ev.canceled && <TicketButtonCard ev={ev} />}
        <p className="text-[11px] mt-2 px-1" style={{ ...body, color: T.ashFaint }}>
          Collected is your share of payments Stripe has confirmed. Unpaid holds aren't counted.
        </p>
        {cap && (
          <div className="mt-3 px-1">
            <CapacityBar booked={ev.bookedCount} cap={cap} />
            <div className="flex justify-between mt-2 text-[12px]" style={{ ...body, color: T.ashDim }}>
              <span>{ev.bookedCount || 0} of {cap} booked{(ev.bookedCount || 0) > cap ? ` · ${(ev.bookedCount || 0) - cap} over` : ""}</span>
              <span>{ev.interestCount || 0} interested</span>
            </div>
          </div>
        )}

        <SectionHead title="Pricing" />
        <div style={{ ...card, padding: "2px 14px" }}>
          <div className="flex items-center justify-between gap-3" style={{ minHeight: 48 }}>
            <span className="text-[14px] font-medium" style={{ ...body, color: T.ash }}>{ev.dayOfPrice ? "Prepay" : "Price"}</span>
            <span className="text-[20px] font-bold" style={{ ...cond, color: T.ash }}>{displayPrice(ev.price)}</span>
          </div>
          {ev.dayOfPrice && (
            <div className="flex items-center justify-between gap-3" style={{ minHeight: 48, borderTop: `1px solid ${T.line}` }}>
              <span className="text-[14px] font-medium" style={{ ...body, color: T.ash }}>Day of</span>
              <span className="text-[20px] font-bold" style={{ ...cond, color: T.ash }}>{displayPrice(ev.dayOfPrice)}</span>
            </div>
          )}
          {ev.priceOptions?.choices?.length > 0 && (
            <div style={{ borderTop: `1px solid ${T.line}`, padding: "10px 0" }}>
              <div className="text-[10px] font-semibold uppercase mb-2" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.08em" }}>
                {ev.priceOptions.label || "Price options"}{ev.priceOptions.required ? "" : " (optional)"}
              </div>
              {ev.priceOptions.choices.map((ch) => (
                <div key={ch.id} className="flex items-center justify-between text-[13px] py-1" style={{ ...body, color: T.ashDim }}>
                  <span>{ch.label}</span>
                  <span style={{ ...mono, color: T.ash, fontWeight: 600 }}>{ch.priceCents ? `+$${(ch.priceCents / 100).toFixed(2)}` : "Free"}</span>
                </div>
              ))}
            </div>
          )}
          {projected && (
            <div className="flex items-center justify-between gap-3" style={{ minHeight: 48, borderTop: `1px solid ${T.line}` }}>
              <span className="text-[13px]" style={{ ...body, color: T.ashDim }}>Projected at capacity (gross)</span>
              <span className="text-[16px] font-bold" style={{ ...cond, color: T.ashDim }}>{projected}</span>
            </div>
          )}
        </div>

        {!isPast && Object.keys(rentalsLive).length > 0 && (
          <>
            <SectionHead title="Rentals to prep" />
            <div className="flex flex-wrap gap-2">
              {Object.entries(rentalsLive).map(([name, count]) => (
                <span key={name} className="inline-flex items-center gap-2 px-3.5 text-[13px]" style={{ ...card, ...body, minHeight: 44, borderRadius: 12, color: T.ash }}>
                  <b className="text-[20px]" style={cond}>{count}</b>{name}
                </span>
              ))}
            </div>
          </>
        )}

        <div style={{ height: 16 }} />
        {ev.description && (
          <>
            <Eyebrow>Description</Eyebrow>
            <p className="text-[13px] leading-relaxed mb-5" style={{ ...body, color: T.ashDim }}>{ev.description}</p>
          </>
        )}

        {ev.checkInPatch?.imageUrl && (
          <>
            <Eyebrow>Check-In Reward Patch</Eyebrow>
            <div className="p-3 flex items-center gap-3 mb-5" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
              <img src={ev.checkInPatch.imageUrl} alt="" className="w-10 h-10" style={{ objectFit: "contain" }} />
              <div className="text-[13px] font-medium" style={{ ...body, color: T.ash }}>{ev.checkInPatch.name}</div>
            </div>
          </>
        )}

        {eventNeedsWaivers(ev) && (
          <>
            <Eyebrow>{ev.waiver && hasVenueWaiver(ev) ? "Waivers" : "Waiver"}</Eyebrow>
            <div className="p-3 flex items-center gap-2 mb-5" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
              <FileSignature size={15} color={T.ashDim} />
              <span className="text-[13px]" style={{ ...body, color: T.ashDim }}>
                {ev.waiver && hasVenueWaiver(ev) ? `Event waiver and ${ev.venueWaiver.venueName || ev.venueName || "venue"} waiver required` : hasVenueWaiver(ev) ? `${ev.venueWaiver.venueName || ev.venueName || "Venue"} waiver required` : "Required for this event"}
              </span>
            </div>
          </>
        )}

        {isPast && aarStats && (
          <>
            <Eyebrow>After-Action Report</Eyebrow>
            <div className="grid grid-cols-3 gap-2 mb-3">
              <div className="p-3 text-center" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
                <div className="text-[18px] font-semibold" style={{ ...display, color: T.ash }}>{aarStats.reservedCount}</div>
                <div className="text-[10px]" style={{ ...body, color: T.ashFaint }}>Reserved</div>
              </div>
              <div className="p-3 text-center" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
                <div className="text-[18px] font-semibold" style={{ ...display, color: T.good }}>{aarStats.checkedInCount}</div>
                <div className="text-[10px]" style={{ ...body, color: T.ashFaint }}>Checked In</div>
              </div>
              <div className="p-3 text-center" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
                <div className="text-[18px] font-semibold" style={{ ...display, color: T.alert }}>{aarStats.noShowCount}</div>
                <div className="text-[10px]" style={{ ...body, color: T.ashFaint }}>No-Shows</div>
              </div>
            </div>

            <div className="p-4 mb-3" style={{ borderRadius: T.rHero, background: T.panel, border: `1px solid ${T.accent}` }}>
              <div className="text-[10px] font-semibold uppercase mb-1" style={{ ...mono, color: T.accent, letterSpacing: "0.08em" }}>Real Revenue (Your Share)</div>
              <div className="text-[32px] font-bold leading-none mt-1" style={{ ...cond, color: T.ash }}>${(aarStats.revenueCents / 100).toFixed(2)}</div>
              {aarStats.checkInRate != null && (
                <div className="text-[11px] mt-1" style={{ ...body, color: T.ashDim }}>{aarStats.checkInRate.toFixed(0)}% check-in rate</div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 mb-3">
              <div className="p-3" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
                <div className="text-[16px] font-semibold" style={{ ...display, color: T.ash }}>{aarStats.waiverCount}</div>
                <div className="text-[10px]" style={{ ...body, color: T.ashFaint }}>Waiver Signatures{aarStats.venueWaiverCount ? ` · ${aarStats.venueWaiverCount} venue` : ""}</div>
              </div>
              <div className="p-3" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
                <div className="text-[16px] font-semibold" style={{ ...display, color: T.ash }}>
                  {aarStats.interestedCount}{aarStats.interestedCount > 0 ? ` → ${aarStats.reservedCount}` : ""}
                </div>
                <div className="text-[10px]" style={{ ...body, color: T.ashFaint }}>Interested → Reserved</div>
              </div>
            </div>

            {aarStats.classifiedCount > 0 && (
              <div className="p-3 mb-3" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
                <div className="text-[10px] font-semibold uppercase mb-2" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.04em" }}>New vs. Returning</div>
                <div className="flex items-center justify-between text-[12px]" style={{ ...body, color: T.ashDim }}>
                  <span>{aarStats.newCount} new</span>
                  <span>{aarStats.returningCount} returning</span>
                </div>
              </div>
            )}

 {Array.isArray(ev.selectionGroups) && ev.selectionGroups.length > 0 && (
              <SelectionTally event={ev} bookings={aarBookings} />
            )}

            {!(Array.isArray(ev.selectionGroups) && ev.selectionGroups.length > 0) && Object.keys(aarStats.choiceCounts).length > 0 && (
              <div className="p-3 mb-3" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
                <div className="text-[10px] font-semibold uppercase mb-2" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.04em" }}>Price Options Chosen</div>
                <div className="flex flex-col gap-1.5">
                  {Object.entries(aarStats.choiceCounts).map(([label, count]) => (
                    <div key={label} className="flex items-center justify-between text-[12px]" style={{ ...body, color: T.ashDim }}>
                      <span>{label}</span>
                      <span style={{ ...mono, color: T.accent, fontWeight: 600 }}>{count}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {Object.keys(aarStats.rentalCounts).length > 0 && (
              <div className="p-3 mb-5" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
                <div className="text-[10px] font-semibold uppercase mb-2" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.04em" }}>Rentals Selected</div>
                <div className="flex flex-col gap-1.5">
                  {Object.entries(aarStats.rentalCounts).map(([name, count]) => (
                    <div key={name} className="flex items-center justify-between text-[12px]" style={{ ...body, color: T.ashDim }}>
                      <span>{name}</span>
                      <span style={{ ...mono, color: T.accent, fontWeight: 600 }}>{count}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
        </DeskSections>
      </div>
    </div>
    {/* No bottom bar while a venue's suggestion waits on the organizer:
        the status card's Accept & publish / Edit & resend are the actions. */}
    {!ev.deleted && !(ev.draft && ev.venueRequest?.status === "countered") && (
      <div className="absolute left-3 right-3 flex gap-2" style={{ bottom: "calc(12px + env(safe-area-inset-bottom, 0px))", padding: 8, borderRadius: T.rFloat, background: T.glassFill, backdropFilter: T.glassBlur, WebkitBackdropFilter: T.glassBlur, border: T.glassBorder, boxShadow: T.shadowFloat, zIndex: 50 }}>
        {!ev.draft && (
          <button onClick={() => onOpenRoster(ev)} className="px-5 text-[14px] font-semibold transition-transform duration-100 active:scale-[0.98]" style={{ ...body, minHeight: 52, borderRadius: 14, border: `1px solid ${T.line}`, color: T.ash }}>
            Roster
          </button>
        )}
        {ev.draft ? (
          <button onClick={onEdit} className="flex-1 text-[14px] font-semibold transition-transform duration-100 active:scale-[0.98]" style={{ ...body, minHeight: 52, borderRadius: 14, background: T.accent, color: T.onAccent }}>
            Finish editing
          </button>
        ) : !isPast && !ev.canceled && ev.isMajor && ev.checkInBy === "venue" ? (
          <div className="flex-1 flex items-center justify-center text-[13px] text-center px-2" style={{ ...body, minHeight: 52, color: T.ashDim }}>
            {ev.venueRequest?.fieldName || "The venue"} checks players in
          </div>
        ) : !isPast && !ev.canceled ? (
          <button onClick={() => onOpenCheckIn(ev)} className="flex-1 flex items-center justify-center gap-2 text-[14px] font-semibold transition-transform duration-100 active:scale-[0.98]" style={{ ...body, minHeight: 52, borderRadius: 14, background: T.accent, color: T.onAccent }}>
            <ScanLine size={20} /> Start check-in
          </button>
        ) : (
          <button onClick={onEdit} className="flex-1 text-[14px] font-semibold transition-transform duration-100 active:scale-[0.98]" style={{ ...body, minHeight: 52, borderRadius: 14, border: `1px solid ${T.line}`, color: T.ash }}>
            Edit event
          </button>
        )}
      </div>
    )}
    </div>
  );
}

// Two modes. Field mode (venueMode false) is the original editor, tied to a
// claimed field. Venue mode is the organizer form: no field, the venue is
// typed in (or copied from an Atlas field) and lives on the event itself.
// The mode is fixed for an event's life — isMajor/fieldId/hostOwnerId are
// immutable in the Firestore rules.
// Chrono limits list helpers (Major events, 2026-12-13). Reads the current
// list shape and the old fixed { aeg, sniper, dmr } shape a field may still
// carry, and drops rows with nothing typed in them.
function toChronoRows(ch) {
  if (Array.isArray(ch)) return ch.map((item) => ({ label: item?.label || "", value: item?.value || "" }));
  if (ch && typeof ch === "object") {
    return [["AEG", ch.aeg], ["Sniper", ch.sniper], ["DMR", ch.dmr]]
      .filter(([, v]) => v)
      .map(([label, value]) => ({ label, value }));
  }
  return [];
}
function cleanChronoRows(rows) {
  const clean = (rows || [])
    .map((ch) => ({ label: (ch.label || "").trim().slice(0, 40), value: (ch.value || "").trim().slice(0, 80) }))
    .filter((ch) => ch.value)
    .slice(0, 20);
  return clean.length > 0 ? clean : null;
}

function EventEditScreen({ field, venueMode = false, ownerUid, defaultHostName = "", hostLinks = null, payoutsEnabled, savedPackingLists = [], existing, onBack, createEvent, createMajorEvent, updateEvent, newEventId, allFields , onPublished, organizerVerified = false, organizerLogoUrl = null }) {
  const isDesktop = useIsDesktop();
  // Guest checkout (Phase C): sell from the organizer's own website.
  // Verified organizers only; the server checks too.
  const [guestCheckoutOn, setGuestCheckoutOn] = useState(existing?.guestCheckout === true);
  const [guestButtonStyle, setGuestButtonStyle] = useState(existing?.guestButtonStyle && GUEST_BUTTON_STYLES[existing.guestButtonStyle] ? existing.guestButtonStyle : "navy");
  const [guestButtonText, setGuestButtonText] = useState(existing?.guestButtonText || GUEST_BUTTON_DEFAULT_TEXT);
  // Step-by-step layout (2026-11 redesign). Every field still lives in this
  // one component's state, so moving between steps never loses anything.
  // Majors get a Packing List step (2026-11-28) before Review.
  // Majors get their own Teams step (teams, roles, other questions,
  // add-ons — moved off Tickets 2026-11-28) and a Packing List step.
  const EDIT_STEPS = venueMode ? ["Basics", "Tickets", "Teams", "Form", "Details", "Packing", "Review"] : ["Basics", "Tickets", "Details", "Review"];
  const [step, setStep] = useState(0);
  const editorScrollRef = useRef(null);
  useEffect(() => { if (editorScrollRef.current) editorScrollRef.current.scrollTop = 0; }, [step]);
  const [eventId] = useState(existing?.id || newEventId());
  const [title, setTitle] = useState(existing?.title || "");
  // Venue-mode fields (unused in field mode). lat/lng are only ever set by
  // copying an Atlas field's details; typing the address by hand has no
  // coordinates (geocoding is deferred), so those events just don't take part
  // in distance sorting.
  // Who is running the event (e.g. "Screaming Wombats"), shown to players
  // as the Organizer. Prefilled from the owner's last organizer event, else
  // their account name; free text per event, like the venue.
  const [hostName, setHostName] = useState(existing?.hostName ?? defaultHostName);
  const [venueName, setVenueName] = useState(existing?.venueName || "");
  const [address, setAddress] = useState(existing?.address || "");
  const [venueCity, setVenueCity] = useState(existing?.venueCity || "");
  const [venueState, setVenueState] = useState(existing?.venueState || "");
  const [minimumAge, setMinimumAge] = useState(existing?.minimumAge != null ? String(existing.minimumAge) : "");
  // Youth rules (2026-11-28): optional "with a legal guardian" age band and
  // full-face age. Enforced server-side (functions/youthRules.js).
  const [minAgeWithGuardian, setMinAgeWithGuardian] = useState(existing?.minAgeWithGuardian != null ? String(existing.minAgeWithGuardian) : "");
  const [fullFaceUnderAge, setFullFaceUnderAge] = useState(existing?.fullFaceUnderAge != null ? String(existing.fullFaceUnderAge) : "");
  const [venueLat, setVenueLat] = useState(typeof existing?.lat === "number" ? existing.lat : null);
  const [venueLng, setVenueLng] = useState(typeof existing?.lng === "number" ? existing.lng : null);
  const [prefillFrom, setPrefillFrom] = useState(null);
  // Venue approval (2026-11-28): the Atlas field this Major runs at, when
  // picked from the search. A claimed field owned by someone else has to
  // approve the event before it goes live (publishMajorEvent).
  const [venueFieldId, setVenueFieldId] = useState(existing?.venueFieldId || null);
  const venueField = venueFieldId ? (allFields || []).find((f) => f.id === venueFieldId) || null : null;
  const venueNeedsApproval = !!venueField?.ownerId && venueField.ownerId !== ownerUid;
  const venueLocked = !!existing && !existing.draft && existing.venueRequest?.status === "approved";
  // Who checks players in (2026-11-28): only a choice when the venue is an
  // Atlas field run by someone else; negotiated with the venue like the dates.
  const [checkInBy, setCheckInBy] = useState(["organizer", "venue", "both"].includes(existing?.checkInBy) ? existing.checkInBy : "organizer");
  const effectiveCheckInBy = venueNeedsApproval ? checkInBy : "organizer";
  const [venueSearch, setVenueSearch] = useState("");
  const venueSearchQ = venueSearch.trim().toLowerCase();
  const prefillMatches = venueMode && venueSearchQ.length >= 2
    ? (allFields || []).filter((f) => (f.name || "").toLowerCase().includes(venueSearchQ) || (f.city || "").toLowerCase().includes(venueSearchQ)).slice(0, 6)
    : [];
  // A hand-edited address no longer matches the copied pin, so drop it.
  const clearCoords = () => { setVenueLat(null); setVenueLng(null); };
  const applyPrefill = (f) => {
    const v = venueFromField(f);
    setVenueName(v.venueName);
    setAddress(v.address);
    setVenueCity(v.venueCity);
    setVenueState(v.venueState);
    setVenueLat(v.lat);
    setVenueLng(v.lng);
    setPrefillFrom(f.name || "that field");
    setVenueFieldId(f.id);
    setVenueSearch("");
  };
  const bannerStoragePath = () => (venueMode ? `hostEventBanners/${ownerUid}/${eventId}/banner.jpg` : `eventBanners/${field.id}/${eventId}/banner.jpg`);
  const patchStoragePath = () => (venueMode ? `hostEventPatches/${ownerUid}/${eventId}/patch.jpg` : `eventPatches/${field.id}/${eventId}/patch.jpg`);
  // AO maps (2026-12-08): same ownership split as banners — organizer uid
  // for Majors, field id for field events (one rule lookup).
  const mapStorageFolder = (venueMode ? `hostEventMaps/${ownerUid}/${eventId}` : `eventMaps/${field?.id}/${eventId}`);
  const [maps, setMaps] = useState(Array.isArray(existing?.maps) ? existing.maps : []);
  const [date, setDate] = useState(existing?.date || "");
  const [endDate, setEndDate] = useState(existing?.endDate || "");
  const [startTime, setStartTime] = useState(existing?.startTime || "");
  const [endTime, setEndTime] = useState(existing?.endTime || "");
  const [briefingTime, setBriefingTime] = useState(existing?.briefingTime || "");
  const [price, setPrice] = useState(existing?.price || "");
  // Optional day-of price (2026-10-30). When set, `price` is the prepay
  // price and this one is charged from midnight on game day (field's time
  // zone) — enforced server-side in resolveEntryPrice. Base ticket only;
  // Price Options add-ons don't change.
  const [dayOfPrice, setDayOfPrice] = useState(existing?.dayOfPrice || "");
  const hasDayOfPrice = !isBlankPriceText(dayOfPrice) && parsePrice(dayOfPrice) !== null;
  // Checkbox is the deliberate signal for "this event doesn't charge" —
  // reusing the existing blank-price-means-free behavior underneath
  // rather than adding a new persisted field. Defaults checked when
  // editing an event whose saved price is already blank-ish (covers
  // events saved with the old "$" default too), unchecked for a brand
  // new event so an owner has to consciously opt into free rather than
  // silently getting it by leaving a field untouched.
  const [isFreeEvent, setIsFreeEvent] = useState(!!existing && isBlankPriceText(existing?.price));
  // Organizer fee model, chosen per event (2026-11-23). New events start on
  // pass-to-player; an existing event with nothing saved has always absorbed.
  // firestore.rules locks it once the event has a booking.
  const [feeModel, setFeeModel] = useState(existing ? (["pass_to_player", "split_processing"].includes(existing.feeModel) ? existing.feeModel : "absorb") : "pass_to_player");
  const feeLocked = (existing?.bookedCount || 0) > 0;
  const priceBeforeFreeToggle = React.useRef(price);
  const toggleFreeEvent = (checked) => {
    setIsFreeEvent(checked);
    if (checked) {
      priceBeforeFreeToggle.current = price;
      setPrice("");
    } else {
      setPrice(priceBeforeFreeToggle.current || "");
    }
  };
  const [maxCapacity, setMaxCapacity] = useState(existing?.maxCapacity || "");
  // Ticket sales cutoff (2026-11-28): optional date + time, the event's own
  // wall clock (same as date/startTime). Empty = sell until the event ends.
  // Hide attendance (2026-12-28): off = players don't see how many people are
  // going (the player app's lib/attendance.js). Missing on an event = shown.
  const [hideAttendance, setHideAttendance] = useState(existing?.hideAttendance === true);
  const [salesCloseDate, setSalesCloseDate] = useState(existing?.salesCloseDate || "");
  const [salesCloseTime, setSalesCloseTime] = useState(existing?.salesCloseTime || "23:59");
  // Rough editor-side check (no time zone math needed: both are the event's
  // wall clock). The real rule is salesCutoffMs in the player app/functions.
  const salesLastDay = endDate || date;
  // "Sat, Nov 28, 2026" — parsed as a local date (no UTC shift).
  const salesCloseDateLabel = /^\d{4}-\d{2}-\d{2}$/.test(salesCloseDate)
    ? new Date(`${salesCloseDate}T00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" })
    : salesCloseDate;
  const salesCutoffIgnored = !!salesCloseDate && !!salesLastDay && (
    salesCloseDate > salesLastDay
    || (salesCloseDate === salesLastDay && /^\d{2}:\d{2}$/.test(endTime || "") && (salesCloseTime || "23:59") >= endTime)
  );
  const [type, setType] = useState(existing?.type || "OUTDOOR");
  const [description, setDescription] = useState(existing?.description || "");
  // Event rules + event-only links (Majors, 2026-12-07).
  const [rulesText, setRulesText] = useState((existing?.rules || []).join("\n"));
  // Chrono limits for this Major (2026-12-13): same { label, value } list a
  // field keeps on its own profile, set per event because a Major has no home
  // field. Players see this list in place of the venue field's limits.
  const [chronoLimits, setChronoLimits] = useState(toChronoRows(existing?.chrono));
  const addChronoLimit = () => setChronoLimits([...chronoLimits, { label: "", value: "" }]);
  const updateChronoLimit = (i, key, value) => setChronoLimits(chronoLimits.map((ch, idx) => (idx === i ? { ...ch, [key]: value } : ch)));
  const removeChronoLimit = (i) => setChronoLimits(chronoLimits.filter((_, idx) => idx !== i));
  const [eventLinks, setEventLinks] = useState(() => linksToForm(existing?.links));
  const [scheduleRows, setScheduleRows] = useState(() => scheduleToForm(existing?.schedule));
  // Registration questions (Form step). See RegistrationEditor.
  const [regForm, setRegForm] = useState(() => registrationToForm(existing?.registration));
  const [imageUrl, setImageUrl] = useState(existing?.imageUrl || null);
  const [waiverText, setWaiverText] = useState(existing?.waiver?.text || "");
  // Packing List (Majors, 2026-11-28). Edited as sections of rows; saved
  // through normalizePackingList, so blank rows just disappear.
  const [packingSections, setPackingSections] = useState(() => (existing?.packingList?.sections || []).map((s) => ({
    id: s.id, title: s.title || "", items: (s.items || []).map((i) => ({ id: i.id, label: i.label || "", required: !!i.required, qty: i.qty || "", note: i.note || "" })),
  })));
  const packingNormalized = normalizePackingList({ sections: packingSections });
  const packingChanged = packingSignature(packingNormalized) !== packingSignature(existing?.packingList);
  // Venue waiver (Majors, 2026-11-28): optional second waiver from the venue.
  const [venueWaiverText, setVenueWaiverText] = useState(existing?.venueWaiver?.text || "");
  const [venueWaiverName, setVenueWaiverName] = useState(existing?.venueWaiver?.venueName || "");
  const [patchName, setPatchName] = useState(existing?.checkInPatch?.name || "");
  const [patchImageUrl, setPatchImageUrl] = useState(existing?.checkInPatch?.imageUrl || null);
  const [patchUploading, setPatchUploading] = useState(false);
  // Price Options — for events where the real cost depends on what the
  // player picks (weapon class, BB weight, etc.) rather than one flat
  // number. Empty by default; a normal flat-price or free event never
  // touches this. Each choice's price is kept as a raw string here, same
  // as Rental Gear's price field below, and only converted to cents at
  // save time.
  const [priceOptionsLabel, setPriceOptionsLabel] = useState(existing?.priceOptions?.label || "");
  const [priceOptionsRequired, setPriceOptionsRequired] = useState(existing?.priceOptions?.required ?? true);
  const [priceOptionsChoices, setPriceOptionsChoices] = useState(
    (existing?.priceOptions?.choices || []).map((c) => ({ id: c.id, label: c.label, price: c.priceCents != null ? String(c.priceCents / 100) : "" }))
  );
  // Add-ons (organizer events only) — optional extras a player can tick at
  // booking, e.g. a "10 grenades" pack for $190. Stored on the event as
  // `rentals`, the same shape as a field's rental catalog, so the booking
  // and refund math treat them identically. Since 2026-11-28 they carry the
  // same stock fields as a field rental: quantity (stock per event, blank =
  // unlimited) and maxPerPerson (default 1). Checkout already enforces both
  // (rental holds + assertRentalStock). Price is kept as a raw string here
  // and only converted to cents at save time.
  const toAddonRows = (list) => (list || []).map((r) => ({
    id: r.id, name: r.name || "", price: r.priceCents != null ? String(r.priceCents / 100) : "",
    includes: r.includes || "", availability: r.availability || "",
    quantity: r.quantity != null ? String(r.quantity) : "", maxPerPerson: r.maxPerPerson != null && r.maxPerPerson !== 1 ? String(r.maxPerPerson) : "",
    allowedRoleKeys: Array.isArray(r.allowedRoleKeys) ? r.allowedRoleKeys : [],
  }));
  const [addons, setAddons] = useState(toAddonRows(existing?.rentals));
  const addAddon = () => setAddons([...addons, { id: `rental_${Date.now()}_${addons.length}`, name: "", price: "", includes: "", availability: "", quantity: "", maxPerPerson: "", allowedRoleKeys: [] }]);
  const updateAddon = (i, key, value) => {
    const next = [...addons];
    next[i] = { ...next[i], [key]: value };
    setAddons(next);
  };
  const removeAddon = (i) => setAddons(addons.filter((_, idx) => idx !== i));
  // How many of each add-on are already booked, so the editor can show
  // "3 booked · 2 left" under its quantity.
  const { bookings: editorBookings } = useEventBookings(existing?.id || null);
  const addonSold = useMemo(() => {
    const used = {};
    for (const b of editorBookings || []) {
      for (const r of b?.selectedRentals || []) {
        if (!r?.id) continue;
        const q = Number(r.qty);
        used[r.id] = (used[r.id] || 0) + (Number.isInteger(q) && q >= 1 ? q : 1);
      }
    }
    return used;
  }, [editorBookings]);

  // Team / Role / Options groups (organizer events only). Each group is one
  // question asked at booking ("Which team?", "Which role?"), one answer per
  // booking for the whole party; each choice may carry an extra price and a
  // hard seat cap (counts every head). Prices/caps are raw strings here and
  // only converted at save time.
  const toGroupRows = (list) => (list || []).map((g) => ({
    id: g.id, label: g.label || "", required: g.required !== false,
    choices: (g.choices || []).map((c) => ({
      id: c.id, label: c.label || "",
      price: c.priceCents ? String(c.priceCents / 100) : "",
      capacity: typeof c.capacity === "number" ? String(c.capacity) : "",
    })),
  }));
  const [initialTr] = useState(() => splitSelectionGroups(existing?.selectionGroups));
  const [teamsRoles, setTeamsRoles] = useState(initialTr);
  // "Other questions": every group that isn't a team or role (including
  // anything saved by the old Team / Role / Options editor).
  const [groups, setGroups] = useState(toGroupRows(initialTr.questions));
  // Once an event has bookings, existing groups/choices can't be removed:
  // capacity counts are keyed on their ids. Renaming, repricing and
  // changing a cap stay allowed; new groups/choices can always be added.
  const lockedIds = new Set();
  if ((existing?.bookedCount || 0) > 0) {
    (existing?.selectionGroups || []).forEach((g) => { lockedIds.add(g.id); (g.choices || []).forEach((c) => lockedIds.add(c.id)); });
  }
  const addGroup = () => setGroups([...groups, { id: `group_${Date.now()}_${groups.length}`, label: "", required: false, choices: [] }]);
  const updateGroup = (gi, patch) => setGroups(groups.map((g, i) => (i === gi ? { ...g, ...patch } : g)));
  const removeGroup = (gi) => setGroups(groups.filter((_, i) => i !== gi));
  const addGroupChoice = (gi) => updateGroup(gi, { choices: [...groups[gi].choices, { id: `choice_${Date.now()}_${groups[gi].choices.length}`, label: "", price: "", capacity: "" }] });
  const updateGroupChoice = (gi, ci, key, value) => updateGroup(gi, { choices: groups[gi].choices.map((c, i) => (i === ci ? { ...c, [key]: value } : c)) });
  const removeGroupChoice = (gi, ci) => updateGroup(gi, { choices: groups[gi].choices.filter((_, i) => i !== ci) });
  const patchInputRef = React.useRef(null);
  const [bannerUploading, setBannerUploading] = useState(false);
  const bannerInputRef = React.useRef(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Only meaningful when editing an existing event — a brand new one has
  // nothing to compare against, so it's always considered "changed."
  const [snapshot, setSnapshot] = useState({
    title: existing?.title || "", date: existing?.date || "", endDate: existing?.endDate || "",
    startTime: existing?.startTime || "", endTime: existing?.endTime || "", briefingTime: existing?.briefingTime || "", price: existing?.price || "", maxCapacity: existing?.maxCapacity || "",
    type: existing?.type || "OUTDOOR", description: existing?.description || "", imageUrl: existing?.imageUrl || null,
  });
  // Roles and add-ons a registration follow-up can point at.
  const regRoles = teamsRoles.roles.filter((r) => r.label.trim()).map((r) => ({ key: r.key, label: r.label.trim() }));
  const regAddons = addons.filter((a) => a.name.trim()).map((a) => ({ id: a.id, name: a.name.trim() }));
  const regCtx = { roleKeys: new Set(regRoles.map((r) => r.key)), addonIds: new Set(regAddons.map((a) => a.id)) };
  const registrationNormalized = normalizeRegistration(regForm, regCtx);
  const hasChanges = !existing ||
    JSON.stringify(maps) !== JSON.stringify(Array.isArray(existing?.maps) ? existing.maps : []) ||
    title !== snapshot.title || date !== snapshot.date || endDate !== snapshot.endDate ||
    startTime !== snapshot.startTime || endTime !== snapshot.endTime || briefingTime !== snapshot.briefingTime || price !== snapshot.price || maxCapacity !== snapshot.maxCapacity ||
    dayOfPrice !== (existing?.dayOfPrice || "") ||
    hideAttendance !== (existing?.hideAttendance === true) ||
    salesCloseDate !== (existing?.salesCloseDate || "") ||
    (!!salesCloseDate && salesCloseTime !== (existing?.salesCloseTime || "23:59")) ||
    type !== snapshot.type || description !== snapshot.description || imageUrl !== snapshot.imageUrl ||
    (venueMode && (
      hostName !== (existing?.hostName ?? defaultHostName) ||
      venueName !== (existing?.venueName || "") || address !== (existing?.address || "") ||
      venueCity !== (existing?.venueCity || "") || venueState !== (existing?.venueState || "") ||
      minimumAge !== (existing?.minimumAge != null ? String(existing.minimumAge) : "") ||
      minAgeWithGuardian !== (existing?.minAgeWithGuardian != null ? String(existing.minAgeWithGuardian) : "") ||
      fullFaceUnderAge !== (existing?.fullFaceUnderAge != null ? String(existing.fullFaceUnderAge) : "") ||
      venueLat !== (typeof existing?.lat === "number" ? existing.lat : null) ||
      venueLng !== (typeof existing?.lng === "number" ? existing.lng : null) ||
      JSON.stringify(addons) !== JSON.stringify(toAddonRows(existing?.rentals)) ||
      JSON.stringify(groups) !== JSON.stringify(toGroupRows(initialTr.questions)) ||
      JSON.stringify(teamsRoles) !== JSON.stringify(initialTr) ||
      rulesText !== (existing?.rules || []).join("\n") ||
      JSON.stringify(chronoLimits) !== JSON.stringify(toChronoRows(existing?.chrono)) ||
      JSON.stringify(eventLinks) !== JSON.stringify(linksToForm(existing?.links)) ||
      JSON.stringify(scheduleRows) !== JSON.stringify(scheduleToForm(existing?.schedule)) ||
      JSON.stringify(registrationNormalized) !== JSON.stringify(normalizeRegistration(registrationToForm(existing?.registration), regCtx))
    )) ||
    waiverText !== (existing?.waiver?.text || "") ||
    (venueMode && packingChanged) ||
    (venueMode && (venueFieldId || null) !== (existing?.venueFieldId || null)) ||
    (venueMode && effectiveCheckInBy !== (existing?.checkInBy || "organizer")) ||
    (venueMode && (
      venueWaiverText !== (existing?.venueWaiver?.text || "") ||
      venueWaiverName !== (existing?.venueWaiver?.venueName || "")
    )) ||
    patchName !== (existing?.checkInPatch?.name || "") || patchImageUrl !== (existing?.checkInPatch?.imageUrl || null) ||
    priceOptionsLabel !== (existing?.priceOptions?.label || "") ||
    priceOptionsRequired !== (existing?.priceOptions?.required ?? true) ||
    JSON.stringify(priceOptionsChoices) !== JSON.stringify((existing?.priceOptions?.choices || []).map((c) => ({ id: c.id, label: c.label, price: c.priceCents != null ? String(c.priceCents / 100) : "" })));
  // Publishing a currently-unchanged draft is still a real, meaningful
  // action (draft → published) even with zero content edits — Save as
  // Draft has no such case, since re-saving identical draft content really
  // is a no-op.
  const canPublish = hasChanges || existing?.draft;

  const addPriceChoice = () => setPriceOptionsChoices([...priceOptionsChoices, { id: `choice_${Date.now()}_${priceOptionsChoices.length}`, label: "", price: "" }]);
  const updatePriceChoice = (i, key, value) => {
    const next = [...priceOptionsChoices];
    next[i] = { ...next[i], [key]: value };
    setPriceOptionsChoices(next);
  };
  const removePriceChoice = (i) => setPriceOptionsChoices(priceOptionsChoices.filter((_, idx) => idx !== i));

  // A lightweight, one-time heads-up (not a live listener — this is just
  // advisory, not something that needs to stay in sync while editing) —
  // shows other fields' events landing on the same date, so an owner isn't
  // accidentally scheduling head-to-head against a nearby field's big game.
  // Geofenced to 100 miles so this stays useful once there are thousands of
  // events nationally — a field in another state landing on the same date
  // is irrelevant noise, not a real conflict. Purely informational; never
  // blocks saving or publishing. If either field is missing coordinates,
  // that candidate is left out rather than guessed at — an unverifiable
  // distance is exactly the kind of noise this is meant to avoid.
  const [competingEvents, setCompetingEvents] = useState([]);
  useEffect(() => {
    // Venue mode has no field to measure from, so no nearby-conflict check.
    if (!date || venueMode) {
      setCompetingEvents([]);
      return;
    }
    let cancelled = false;
    getDocs(query(collection(db, "events"), where("date", "==", date)))
      .then((snap) => {
        if (cancelled) return;
        const others = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((e) => e.fieldId !== field.id && !e.draft && !e.deleted && e.id !== eventId)
          .filter((e) => {
            if (typeof field.lat !== "number" || typeof field.lng !== "number") return false;
            const otherField = allFields.find((f) => f.id === e.fieldId);
            if (!otherField || typeof otherField.lat !== "number" || typeof otherField.lng !== "number") return false;
            return distanceMiles(field.lat, field.lng, otherField.lat, otherField.lng) <= 100;
          });
        setCompetingEvents(others);
      })
      .catch((err) => console.error("competing events check failed:", err));
    return () => { cancelled = true; };
  }, [date]);

  const projectedRevenue = (() => {
    const p = parsePrice(price);
    const cap = parseInt(maxCapacity, 10);
    if (!p || !cap) return null;
    return (p * cap).toFixed(2);
  })();

  const handleBannerPick = () => bannerInputRef.current?.click();
  const handleBannerSelected = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBannerUploading(true);
    setError("");
    try {
      const resized = await resizeImageFile(file, 1200, 0.85);
      const storageRef = ref(storage, bannerStoragePath());
      await uploadBytes(storageRef, resized, { contentType: "image/jpeg" });
      const url = await getDownloadURL(storageRef);
      setImageUrl(url);
    } catch (err) {
      setError("Couldn't upload that image — try again.");
    } finally {
      setBannerUploading(false);
    }
  };

  const handlePatchPick = () => patchInputRef.current?.click();
  const handlePatchSelected = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setPatchUploading(true);
    setError("");
    try {
      const resized = await resizeImageFile(file, 500, 0.9);
      const storageRef = ref(storage, patchStoragePath());
      await uploadBytes(storageRef, resized, { contentType: "image/jpeg" });
      const url = await getDownloadURL(storageRef);
      setPatchImageUrl(url);
    } catch (err) {
      setError("Couldn't upload that patch — try again.");
    } finally {
      setPatchUploading(false);
    }
  };
  // Clears both the name and image so Save writes checkInPatch: null (see
  // the ternary in handleSave's payload below) — an owner previously had
  // no way to remove a patch once attached, short of the non-obvious
  // "clear just the name text" side effect. Also tries to delete the
  // uploaded file itself, same "best-effort, not worth failing the UI
  // over" pattern as FieldManageScreen's removeGalleryPhoto — the upload
  // path is deterministic (one file per event), so a re-attach later just
  // overwrites it either way even if this delete silently no-ops.
  const removePatch = async () => {
    setPatchName("");
    setPatchImageUrl(null);
    try {
      await deleteObject(ref(storage, patchStoragePath()));
    } catch {
      // file may already be gone — not worth failing the UI over
    }
  };

  const buildData = (draft) => ({
    title: title.trim(),
    maps,
    // Organizer events carry their venue on the event itself. fieldName
    // mirrors venueName: the player app and many display sites already render
    // ev.fieldName as "where", so a Major shows up right everywhere without
    // touching them. Kept in sync on every save. lat/lng only when copied
    // from an Atlas field.
    ...(venueMode ? {
      hostName: hostName.trim(),
      // Event rules (one per line, same list shape as a field's rules) and
      // links. hostLinks = the organizer's links from Settings, copied here
      // because players can't read owners docs.
      rules: rulesText.split("\n").map((s) => s.trim()).filter(Boolean).slice(0, 60),
      // null = none set, so the player app falls back to the venue field's.
      chrono: cleanChronoRows(chronoLimits),
      links: linksFromForm(eventLinks).links || null,
      ...(() => {
        const s = scheduleFromForm(scheduleRows, { date, endDate }).schedule || [];
        const changed = JSON.stringify(s) !== JSON.stringify(existing?.schedule || []);
        return { schedule: s, ...(changed && existing ? { scheduleUpdatedAt: new Date() } : {}) };
      })(),
      registration: registrationNormalized,
      guestCheckout: organizerVerified && guestCheckoutOn,
      guestButtonStyle,
      guestButtonText: cleanButtonText(guestButtonText),
      // The organizer's logo (Settings), copied like hostName/hostLinks
      // because players can't read owners docs.
      hostLogoUrl: organizerLogoUrl || existing?.hostLogoUrl || null,
      hostLinks: hostLinks && Object.keys(hostLinks).length ? hostLinks : null,
      // Once booked, the fee model is locked (firestore.rules rejects any
      // change). Events made before per-event fees (2026-11-23) have no
      // feeModel stored, and writing the "absorb" default onto them counts
      // as a change, so every save failed (Operation Ruskin Retake,
      // 2026-12-08). Locked = don't send it; the stored value stays as is.
      ...(feeLocked ? {} : { feeModel }),
      fieldName: venueName.trim(),
      venueName: venueName.trim(),
      venueFieldId: venueFieldId || null,
      checkInBy: effectiveCheckInBy,
      address: address.trim(),
      venueCity: venueCity.trim(),
      venueState,
      minimumAge: minimumAge.trim() && Number.isFinite(parseInt(minimumAge, 10)) ? parseInt(minimumAge, 10) : null,
      minAgeWithGuardian: (() => {
        const min = parseInt(minimumAge, 10);
        const g = parseInt(minAgeWithGuardian, 10);
        return Number.isInteger(min) && min > 0 && Number.isInteger(g) && g > 0 && g < min ? g : null;
      })(),
      fullFaceUnderAge: (() => {
        const f = parseInt(fullFaceUnderAge, 10);
        return Number.isInteger(f) && f > 0 && f <= 18 ? f : null;
      })(),
      lat: venueLat,
      lng: venueLng,
      // Packing List: the version only moves on a real content change, which
      // is what triggers the "Packing List updated" email to booked players.
      packingList: packingNormalized
        ? { version: !packingChanged && existing?.packingList?.version ? existing.packingList.version : new Date().toISOString(), sections: packingNormalized.sections }
        : null,
      // Venue waiver: players sign it as its own step, before the event
      // waiver. Version only moves when the text changes, so an unrelated
      // edit doesn't mark everyone's signature as signed-on-an-old-version.
      venueWaiver: venueWaiverText.trim() ? {
        text: venueWaiverText.trim(),
        venueName: (venueWaiverName.trim() || venueName.trim()) || null,
        version: existing?.venueWaiver?.text === venueWaiverText.trim() && existing?.venueWaiver?.version ? existing.venueWaiver.version : localDateStr(),
        isDemo: false,
      } : null,
      // Only items with a name and a real price are kept — a half-filled
      // row is dropped rather than saved broken (a $0 add-on can't be
      // selected at booking anyway).
      // Team/Role/Options groups. A group needs a label and at least one
      // labelled choice to be kept; a half-filled row is dropped rather
      // than saved broken. capacity is a hard seat cap (null = unlimited).
      selectionGroups: [...buildTeamRoleGroups(teamsRoles), ...groups
        .map((g) => ({
          id: g.id, kind: "question", label: g.label.trim(), required: g.required,
          choices: g.choices.filter((c) => c.label.trim()).map((c) => {
            const cap = parseInt(c.capacity, 10);
            return {
              id: c.id, label: c.label.trim(),
              priceCents: Math.round((parsePrice(c.price) || 0) * 100),
              capacity: Number.isFinite(cap) && cap > 0 ? cap : null,
            };
          }),
        }))
        .filter((g) => g.label && g.choices.length > 0)],
      // Free add-ons (2026-12-08, Blank Fire) are kept only when the price
      // says so ("0", "$0" or "Free"), so a row with the price left blank is
      // still dropped. Players can't pick a free add-on until checkout
      // supports it (Phase B); the player app and server skip them until then.
      // allowedRoleKeys: only players on those roles can add it (empty =
      // everyone); enforced at checkout in Phase B.
      rentals: addons
        .filter((r) => r.name.trim() && ((parsePrice(r.price) || 0) > 0 || isFreeAddonPrice(r.price)))
        .map((r) => {
          const priceCents = Math.round((parsePrice(r.price) || 0) * 100);
          const roleKeys = (r.allowedRoleKeys || []).filter((k) => regCtx.roleKeys.has(k));
          // `price` is the display text the player app shows next to the
          // item (same as a field rental's); priceCents is what's charged.
          const stock = parseInt(r.quantity, 10);
          const perPerson = parseInt(r.maxPerPerson, 10);
          return {
            id: r.id, name: r.name.trim(), price: priceCents === 0 ? "Free" : `$${priceCents % 100 === 0 ? priceCents / 100 : (priceCents / 100).toFixed(2)}`, priceCents,
            includes: r.includes.trim(), availability: r.availability.trim(),
            // Same rule as a field's rentals: blank stock = unlimited.
            quantity: Number.isInteger(stock) && stock >= 0 ? stock : null,
            maxPerPerson: Number.isInteger(perPerson) && perPerson >= 1 ? Math.min(perPerson, 50) : 1,
            allowedRoleKeys: roleKeys.length ? roleKeys : null,
          };
        }),
    } : {}),
    date,
    endDate: endDate || null,
    startTime: startTime || null,
    endTime: endTime || null,
    briefingTime: briefingTime || null,
    price: isFreeEvent ? null : (price || null),
    // Only kept alongside a real numeric prepay price — a free event or a
    // "Price varies" text price has no prepay/day-of split to make.
    dayOfPrice: !isFreeEvent && parsePrice(price) !== null && hasDayOfPrice ? dayOfPrice.trim() : null,
    // One optional group of player-picked, differently-priced choices
    // (weapon class, BB weight, etc.) — null for a normal flat-price or
    // free event. Only choices with both a label and a price are kept;
    // a half-filled row just gets dropped rather than saved broken.
    priceOptions: venueMode ? null : (() => {
      const validChoices = priceOptionsChoices
        .filter((c) => c.label.trim() && c.price.trim())
        .map((c) => ({ id: c.id, label: c.label.trim(), priceCents: Math.round((parsePrice(c.price) || 0) * 100) }));
      return validChoices.length > 0
        ? { label: priceOptionsLabel.trim() || "Choose an option", required: priceOptionsRequired, choices: validChoices }
        : null;
    })(),
    maxCapacity: maxCapacity ? parseInt(maxCapacity, 10) : null,
    hideAttendance,
    salesCloseDate: salesCloseDate || null,
    salesCloseTime: salesCloseDate ? (salesCloseTime || "23:59") : null,
    type: venueMode ? "MAJOR" : type,
    description: description.trim(),
    imageUrl: imageUrl || null,
    // Same shape the player app's waiver-signing flow already reads
    // (version/text/isDemo). isDemo: false since this is a real waiver an
    // owner actually wrote, not the app's placeholder showcase text.
    waiver: waiverText.trim() ? { text: waiverText.trim(), version: localDateStr(), isDemo: false } : null,
    // Attach a patch here and it's granted automatically the moment a
    // player is scanned in.
    checkInPatch: patchName.trim() && patchImageUrl ? { name: patchName.trim(), imageUrl: patchImageUrl } : null,
    // Explicitly cleared, not just omitted — removed as an owner-configurable
    // reward entirely; the equivalent (5+ registered teammates checking into
    // the same event) is now the app-wide "Squad Catalyst" achievement
    // instead, not something tied to any one field. Setting this to null on
    // save actively clears any leftover value from earlier testing, rather
    // than just leaving stale data sitting on the document untouched.
    teamCheckInReward: null,
    // Deliberately no sourceUrl here — an event created directly in the app
    // has no "original listing" elsewhere to link to. The player app only
    // shows that link when sourceUrl is genuinely set (scraped events).
    // Defaulting this to the field's homepage would be misleading — it'd
    // look like a specific event page exists when it doesn't.
    draft,
  });

  const handleSave = async (draft) => {
    const linkCheck = venueMode ? linksFromForm(eventLinks) : {};
    if (linkCheck.error) {
      setError(linkCheck.error);
      return;
    }
    const scheduleCheck = venueMode ? scheduleFromForm(scheduleRows, { date, endDate }) : {};
    if (scheduleCheck.error) {
      setError(scheduleCheck.error);
      return;
    }
    if (!title.trim() || (!draft && !date)) {
      setError(draft ? "Give it a title before saving." : "Title and date are required to publish.");
      return;
    }
    if (venueMode && !draft && !hostName.trim()) {
      setError("Organizer name is required to publish — players see who is running the event.");
      return;
    }
    if (venueMode && !draft && (!venueName.trim() || !address.trim() || !venueCity.trim() || !venueState)) {
      setError("Venue name, address, city and state are required to publish — players need to know where to go.");
      return;
    }
    // Every Major needs payouts set up to publish, free or paid (Michael,
    // 2026-12-13): Atlas Major is for real event organizers, not casual
    // weekend games. publishMajorEvent enforces the same rule on the server.
    // Drafts are still fine.
    if (venueMode && !draft && !payoutsEnabled) {
      setError("Set up payouts to publish (Dashboard → Set up payouts). Every Atlas Major event needs payouts set up before it goes live, including free events. You can still save it as a draft.");
      return;
    }
    if (!isFreeEvent && hasDayOfPrice) {
      if (parsePrice(price) === null) {
        setError("Set a prepay price (a plain number, e.g. 20) before adding a day-of price.");
        return;
      }
      if (parsePrice(dayOfPrice) < parsePrice(price)) {
        setError("The day-of price is lower than the prepay price — players would pay less by waiting. Double-check the two prices.");
        return;
      }
    }
    // A venue-approved Major keeps its approved dates, times and capacity
    // while it's live (firestore.rules enforces the same).
    if (venueLocked && (
      date !== (existing.date || "") || (endDate || "") !== (existing.endDate || "") ||
      (startTime || "") !== (existing.startTime || "") || (endTime || "") !== (existing.endTime || "") ||
      String(maxCapacity || "") !== String(existing.maxCapacity || "") || (venueFieldId || null) !== (existing.venueFieldId || null) ||
      effectiveCheckInBy !== (existing.checkInBy || "organizer")
    )) {
      setError(`${existing.venueRequest?.fieldName || "The venue"} approved this event's dates, times, capacity, venue and check-in. To change them, unpublish it first (only possible before anyone books); publishing again sends it back to them.`);
      return;
    }
    // Majors publish through the server (publishMajorEvent): saved as a
    // draft first, then published — or sent to the venue for approval.
    const publishing = venueMode && !draft && (!existing || !!existing.draft);
    setSaving(true);
    setError("");
    try {
      const data = buildData(publishing ? true : draft);
      if (existing) {
        await updateEvent(eventId, data);
        // Phase B3: new required questions on an event people have already
        // booked. Ask before emailing anyone (Michael, 2026-12-08). Players
        // also get an in-app pop-up either way.
        const addedRequired = venueMode && !data.draft && !existing.draft && (existing.bookedCount || 0) > 0
          && requiredQuestionIds(registrationNormalized).some((id) => !requiredQuestionIds(existing.registration).includes(id));
        if (addedRequired) {
          try {
            const res = await httpsCallable(functions, "emailMissingAnswers")({ eventId, send: false });
            if (res.data?.accounts > 0) { setAnswersEmail({ count: res.data.accounts, busy: false, done: "" }); return; }
          } catch (err) {
            console.error("emailMissingAnswers preview failed:", err);
          }
        }
      } else if (venueMode) {
        await createMajorEvent(ownerUid, data, eventId);
      } else {
        await createEvent(field.id, field.name, data, eventId);
      }
      if (publishing) {
        const res = await httpsCallable(functions, "publishMajorEvent")({ eventId });
        if (res.data?.status === "pending") {
          setPublishNotice(`Sent to ${res.data.fieldName || "the venue"} for approval. It goes live as soon as they approve, and you'll get an email when they answer. It's saved as a draft until then.`);
          return;
        }
        // Staff controls (2026-11-29): offer "Add your crew" once it's live.
        if (onPublished) { onPublished({ id: eventId, ...data, draft: false }); return; }
      }
      onBack();
    } catch (err) {
      setError(err?.message && String(err.code || "").startsWith("functions/") ? err.message : "Couldn't save — try again.");
    } finally {
      setSaving(false);
    }
  };
  const [publishNotice, setPublishNotice] = useState("");
  // "Email the N ticket holders?" after adding required questions (B3).
  const [answersEmail, setAnswersEmail] = useState(null); // { count, busy, done, error }
  const sendAnswersEmail = async () => {
    setAnswersEmail((s) => ({ ...s, busy: true, error: "" }));
    try {
      const res = await httpsCallable(functions, "emailMissingAnswers")({ eventId, send: true });
      const { sent = 0, failed = 0 } = res.data || {};
      setAnswersEmail((s) => ({ ...s, busy: false, done: `Emailed ${sent} ${sent === 1 ? "ticket holder" : "ticket holders"}${failed ? ` (${failed} couldn't be sent)` : ""}.` }));
    } catch (err) {
      setAnswersEmail((s) => ({ ...s, busy: false, error: err?.message || "Couldn't send — try again." }));
    }
  };

  const stepTitles = venueMode
    ? ["The basics", "Tickets & capacity", "Teams, roles & add-ons", "Registration questions", "Details & waiver", "Packing list", "Review & publish"]
    : ["The basics", "Tickets & capacity", "Details & waiver", "Review & publish"];
  const summaryRows = [
    ["Name", title || "—"],
    ["When", [date || "No date", endDate ? `– ${endDate}` : null, startTime ? `· ${formatTimeStr(startTime)}` : null].filter(Boolean).join(" ")],
    ["Where", venueMode ? ([venueName, venueCity, venueState].filter(Boolean).join(", ") || "—") : (field?.name || "—")],
    ["Price", isFreeEvent ? "Free" : (displayPrice(price) || "—")],
    ["Capacity", String(maxCapacity || "").trim() ? String(maxCapacity) : "No limit"],
    ["Ticket sales close", salesCloseDate && !salesCutoffIgnored ? `${salesCloseDateLabel} · ${formatTimeStr(salesCloseTime || "23:59")}` : "When the event ends"],
    ["Who's going", hideAttendance ? "Hidden from players" : "Shown to players"],
    ["Waiver", String(waiverText || "").trim() ? "Yes" : "None"],
    ...(venueMode && venueNeedsApproval ? [["Check-in", effectiveCheckInBy === "venue" ? venueField.name : effectiveCheckInBy === "both" ? `You and ${venueField.name}` : "You"]] : []),
    ...(venueMode ? [["Registration", registrationNormalized ? [registrationNormalized.emergencyContact ? "Emergency contact" : null, registrationNormalized.teamAffiliation ? "Pair-up" : null, (() => { const n = registrationNormalized.sections.reduce((k, s) => k + s.questions.length, 0); return n ? `${n} question${n === 1 ? "" : "s"}` : null; })()].filter(Boolean).join(" · ") : "None"]] : []),
    ...(venueMode ? [["Packing list", packingNormalized ? (() => { const n = packingCounts(packingNormalized); return `${n.required} required · ${n.optional} optional`; })() : "None"]] : []),
    ...(venueMode ? [["Venue waiver", venueWaiverText.trim() ? (venueWaiverName.trim() || venueName.trim() || "Yes") : "None"]] : []),
    ["Check-in patch", patchImageUrl ? "Yes" : "None"],
  ];
  const editorView = (
    <div className="h-full relative">
    <div ref={editorScrollRef} className="h-full overflow-y-auto overflow-x-hidden" style={{ ...flatBg, paddingBottom: 120 }}>
      <div className="flex items-center gap-2 px-3 pt-3">
        <button onClick={onBack} aria-label="Close" className="flex items-center justify-center flex-shrink-0 transition-transform duration-100 active:scale-90" style={{ width: 44, height: 44, borderRadius: 12, background: T.panel, border: `1px solid ${T.line}` }}>
          <X size={18} color={T.ash} />
        </button>
        <div className="flex-1 text-center text-[15px] font-semibold" style={{ ...body, color: T.ash }}>{existing ? "Edit event" : "New event"}</div>
        <button
          onClick={() => handleSave(true)}
          disabled={saving || !hasChanges}
          className="px-3 text-[13px] font-semibold flex-shrink-0 transition-transform duration-100 active:scale-95"
          style={{ ...body, minHeight: 44, borderRadius: 12, color: T.accent, opacity: saving || !hasChanges ? 0.4 : 1 }}
        >
          Save draft
        </button>
      </div>

      {/* More than 6 steps don't fit as labels on a 390px phone (each cell is
          ~45px), so the long editor shows numbers under the bars and names
          only the current step on the line below. */}
      <div className={`grid px-5 pt-4 lg:hidden ${EDIT_STEPS.length > 6 ? "gap-1" : "gap-1.5"}`} style={{ gridTemplateColumns: `repeat(${EDIT_STEPS.length}, minmax(0, 1fr))` }}>
        {EDIT_STEPS.map((label, i) => (
          <button key={label} onClick={() => setStep(i)} className="text-left" style={{ minHeight: EDIT_STEPS.length > 6 ? 40 : 36 }} aria-current={step === i ? "step" : undefined} aria-label={`Step ${i + 1}: ${label}`}>
            <div style={{ height: 4, borderRadius: 2, background: i <= step ? T.accent : T.line }} />
            <div className="text-[10px] font-semibold uppercase mt-1.5" style={{ ...mono, letterSpacing: "0.08em", color: i === step ? (EDIT_STEPS.length > 6 ? T.accent : T.ash) : i < step ? T.ashDim : T.ashFaint }}>{EDIT_STEPS.length > 6 ? String(i + 1) : label}</div>
          </button>
        ))}
      </div>
      {EDIT_STEPS.length > 6 && (
        <div className="px-5 text-[10px] font-semibold uppercase lg:hidden" style={{ ...mono, letterSpacing: "0.08em", color: T.ashDim }}>
          Step {step + 1} of {EDIT_STEPS.length} · {EDIT_STEPS[step]}
        </div>
      )}

      <div className="px-5 pt-4" style={{ maxWidth: "100%" }}>
        <div className="text-[32px] font-bold uppercase leading-none mb-5" style={{ ...cond, color: T.ash }}>{stepTitles[step]}</div>
        <DeskSections desktop={isDesktop} heads={DESK_HEADS}>

        {EDIT_STEPS[step] === "Basics" && (<>
        <Eyebrow>Event Banner</Eyebrow>
        <input ref={bannerInputRef} type="file" accept="image/*" onChange={handleBannerSelected} className="hidden" />
        <button
          onClick={handleBannerPick}
          disabled={bannerUploading}
          className="w-full h-32 mb-4 flex flex-col items-center justify-center gap-1 overflow-hidden transition-transform duration-100 active:scale-[0.98]"
          style={{ background: T.panelAlt, border: `1px dashed ${T.line}`, borderRadius: 6 }}
        >
          {imageUrl ? (
            <img src={imageUrl} alt="" className="w-full h-full" style={{ objectFit: "cover" }} />
          ) : (
            <>
              <ImageIcon size={20} color={T.ashDim} />
              <span className="text-[12px] font-medium" style={{ ...body, color: T.accent }}>{bannerUploading ? "Uploading…" : "Upload event poster or photo"}</span>
              <span className="text-[10px]" style={{ ...body, color: T.ashFaint }}>Recommended: 16:9, high resolution</span>
            </>
          )}
        </button>

        <Eyebrow>Event Details</Eyebrow>
        <TextField label="Event Name" value={title} onChange={setTitle} placeholder="e.g. Saturday Woods CQB Classic" />
        <div className="flex flex-col gap-2 mb-3">
          <TextField label="Date" value={date} onChange={setDate} type="date" />
          <div className="min-w-0">
            <TextField label="End Date (optional)" value={endDate} onChange={setEndDate} type="date" />
            <p className="text-[10px] -mt-2" style={{ ...body, color: T.ashFaint }}>Leave blank for a single-day event.</p>
          </div>
        </div>

        {competingEvents.length > 0 && (
          <div className="mb-3 p-3" style={{ background: "rgba(21,84,184,0.08)", border: `1px solid ${T.accent}`, borderRadius: 6 }}>
            <div className="text-[12px] font-semibold mb-1" style={{ ...display, color: T.ash }}>
              {competingEvents.length === 1 ? "A nearby field has an event this same day" : `${competingEvents.length} nearby events land on this same day`}
            </div>
            {competingEvents.map((ev) => (
              <div key={ev.id} className="text-[11px]" style={{ ...body, color: T.ashDim }}>{ev.title} — {ev.fieldName}</div>
            ))}
            <p className="text-[10px] mt-1" style={{ ...body, color: T.ashFaint }}>Within 100 miles — players can only be at one event at a time. Just a heads-up, not a blocker.</p>
          </div>
        )}

        {/* min-w-0 on both flex children is load-bearing: a flex item's
            default min-width is "auto", which for a native time/date
            control resolves to its own intrinsic rendered width (iOS's
            time widget needs room for hour:minute + AM/PM). Without
            min-w-0, neither box will actually shrink to its 50% share —
            they hold their intrinsic width instead, eating the gap and
            touching (or overlapping) each other. */}
        <div className="flex gap-2">
          <div className="flex-1 min-w-0">
            <TextField label="Start Time" value={startTime} onChange={setStartTime} type="time" />
          </div>
          <div className="flex-1 min-w-0">
            <TextField label="End Time (optional)" value={endTime} onChange={setEndTime} type="time" />
          </div>
        </div>

        <div className="mb-3">
          <label className="text-[10px] font-semibold uppercase block mb-1" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.04em" }}>Safety Briefing Time (optional)</label>
          <input
            type="time"
            value={briefingTime}
            onChange={(e) => setBriefingTime(e.target.value)}
            className="w-full px-2 py-2.5 text-[13px] bg-transparent outline-none"
            style={{
              ...body,
              background: T.panelAlt,
              border: `1px solid ${T.line}`,
              borderRadius: 4,
              color: T.ash,
              colorScheme: T.scheme,
              // Same fix as TextField's date/time handling — this
              // input was built separately and never got it: iOS Safari
              // lays out a native time control's segments using its own
              // intrinsic sizing that can beat a plain width:100%, so
              // appearance:none is needed to make it respect the box.
              // That same native appearance is also what enforces a
              // touch-friendly minimum height, so an explicit height
              // compensates for losing it (a plain <input> centers its
              // text within a set height on its own).
              boxSizing: "border-box",
              minWidth: 0,
              maxWidth: "100%",
              display: "block",
              WebkitAppearance: "none",
              appearance: "none",
              height: "48px",
            }}
          />
          <p className="text-[10px] mt-1" style={{ ...body, color: T.ashFaint }}>
            A real time, separate from the text above — powers the "Early Bird" patch (checking in 30+ minutes early). Leave blank if not applicable.
          </p>
        </div>

        {!venueMode && (
        <div className="mb-3">
          <label className="text-[10px] font-semibold uppercase block mb-1" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.04em" }}>Game Type</label>
          <div className="flex gap-2 flex-wrap">
            {GAME_TYPES.map((t) => (
              <button
                key={t.key}
                onClick={() => setType(t.key)}
                className="px-3 py-1.5 text-[12px] font-medium transition-transform duration-100 active:scale-95"
                style={{ ...body, border: `1px solid ${type === t.key ? T.accent : T.line}`, background: type === t.key ? T.accent : "transparent", color: type === t.key ? T.onAccent : T.ashDim, borderRadius: T.rPill }}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
        )}

        {venueMode && (
          <>
            <TextField label="Organizer (shown to players)" value={hostName} onChange={setHostName} placeholder="e.g. Screaming Wombats" />
            <Eyebrow>Venue</Eyebrow>
            <p className="text-[11px] mb-2 -mt-1" style={{ ...body, color: T.ashFaint }}>
              Where the event is happening. Players see this on the event page and use it to get directions.
            </p>
            <div className="mb-3">
              <label className="text-[10px] font-semibold uppercase block mb-1" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.04em" }}>Copy from an Atlas field (optional)</label>
              <input
                value={venueSearch}
                onChange={(e) => setVenueSearch(e.target.value)}
                placeholder="Search by field name or city"
                className="w-full px-3 py-2.5 text-[14px] bg-transparent outline-none"
                style={{ ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: T.rTight, color: T.ash, boxSizing: "border-box" }}
              />
              {prefillMatches.length > 0 && (
                <div className="mt-1 flex flex-col" style={{ background: T.panel, borderRadius: T.rTight, boxShadow: T.shadowMd }}>
                  {prefillMatches.map((f) => (
                    <button key={f.id} onClick={() => applyPrefill(f)} className="px-3 py-2 text-left" style={{ borderBottom: `1px solid ${T.line}` }}>
                      <div className="text-[13px] font-semibold" style={{ ...display, color: T.ash }}>{f.name}</div>
                      <div className="text-[11px]" style={{ ...body, color: T.ashFaint }}>{f.city}</div>
                    </button>
                  ))}
                </div>
              )}
              {venueField ? (
                <div className="mt-2 p-2.5 flex items-start gap-2" style={{ background: T.panelAlt, borderRadius: T.rTight }}>
                  <MapPin size={14} color={T.accent} className="flex-shrink-0 mt-0.5" />
                  <p className="flex-1 text-[11px]" style={{ ...body, color: T.ashDim }}>
                    <b style={{ color: T.ash }}>Running at {venueField.name}</b>, on Atlas.{" "}
                    {venueNeedsApproval
                      ? `When you publish, ${venueField.name} gets the request and the event goes live once they approve. It also shows on their page in the player app.`
                      : "Once published, it also shows on this field's page in the player app."}
                  </p>
                  {!venueLocked && (
                    <button onClick={() => { setVenueFieldId(null); setPrefillFrom(null); }} className="text-[11px] font-semibold flex-shrink-0" style={{ ...body, color: T.accent }}>Unlink</button>
                  )}
                </div>
              ) : prefillFrom ? (
                <p className="text-[10px] mt-1" style={{ ...body, color: T.ashFaint }}>
                  Copied from {prefillFrom} — check it's right.
                </p>
              ) : null}
              {venueNeedsApproval && (
                <div className="mt-3">
                  <label className="text-[10px] font-semibold uppercase block mb-1" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.04em" }}>Who checks players in?</label>
                  <div className="flex gap-2">
                    {[["organizer", "You"], ["venue", "The venue"], ["both", "Both"]].map(([k, label]) => {
                      const on = checkInBy === k;
                      return (
                        <button
                          key={k}
                          type="button"
                          onClick={venueLocked ? undefined : () => setCheckInBy(k)}
                          className="flex-1 text-[13px] font-semibold"
                          style={{ ...body, minHeight: 40, borderRadius: T.rTight, border: `1px solid ${on ? T.accent : T.line}`, background: on ? T.tint : "transparent", color: on ? T.ash : T.ashDim, opacity: venueLocked && !on ? 0.5 : 1 }}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] mt-1.5" style={{ ...body, color: T.ashFaint }}>
                    {checkInBy === "organizer" && "You own the roster and check players in."}
                    {checkInBy === "venue" && `${venueField.name} owns the roster and checks players in, with their field staff. You keep a read-only roster.`}
                    {checkInBy === "both" && `You and ${venueField.name} (and their field staff) can both check players in.`}
                    {" "}It's part of the request, so they can suggest a different option.
                  </p>
                </div>
              )}
            </div>
            <TextField label="Venue Name" value={venueName} onChange={setVenueName} placeholder="e.g. Camp Ripley Training Site" />
            <TextField label="Street Address" value={address} onChange={(v) => { setAddress(v); clearCoords(); }} placeholder="123 County Rd 4" />
            <div className="flex gap-2">
              <div className="flex-1 min-w-0">
                <TextField label="City" value={venueCity} onChange={(v) => { setVenueCity(v); clearCoords(); }} placeholder="Little Falls" />
              </div>
              <div className="flex-1 min-w-0 mb-3">
                <label className="text-[10px] font-semibold uppercase block mb-1" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.04em" }}>State</label>
                <select
                  value={venueState}
                  onChange={(e) => { setVenueState(e.target.value); clearCoords(); }}
                  className="w-full px-2 py-2.5 text-[14px] outline-none"
                  style={{ ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: T.rTight, color: venueState ? T.ash : T.ashFaint, height: 48, boxSizing: "border-box" }}
                >
                  <option value="">Select…</option>
                  {Object.entries(US_STATES).map(([code, name]) => (
                    <option key={code} value={code}>{name}</option>
                  ))}
                </select>
              </div>
            </div>
            <TextField label="Minimum Age (optional)" value={minimumAge} onChange={setMinimumAge} placeholder="e.g. 18" type="number" />
            <TextField label="Younger players with a legal guardian, from age (optional)" value={minAgeWithGuardian} onChange={setMinAgeWithGuardian} placeholder="e.g. 12" type="number" />
            <p className="text-[11px] -mt-2 mb-4" style={{ ...body, color: parseInt(minAgeWithGuardian, 10) > 0 && !(parseInt(minAgeWithGuardian, 10) < parseInt(minimumAge, 10)) ? T.alert : T.ashFaint }}>
              {parseInt(minAgeWithGuardian, 10) > 0 && !(parseInt(minAgeWithGuardian, 10) < parseInt(minimumAge, 10))
                ? "Set a minimum age above this one first, or this won't apply."
                : "Players from this age up to your minimum age can play only with their legal guardian on site. Your roster flags them."}
            </p>
            <label className="flex items-center gap-2 mb-2 text-[13px] font-medium" style={{ ...body, color: T.ash }}>
              <input type="checkbox" checked={fullFaceUnderAge !== ""} onChange={(e) => setFullFaceUnderAge(e.target.checked ? "18" : "")} />
              Full face protection required for younger players
            </label>
            {fullFaceUnderAge !== "" && (
              <TextField label="Required under age" value={fullFaceUnderAge} onChange={setFullFaceUnderAge} placeholder="18" type="number" />
            )}
          </>
        )}

        </>)}

        {EDIT_STEPS[step] === "Tickets" && (<>
        <Eyebrow>Pricing & Capacity</Eyebrow>
        <label className="flex items-center gap-2 mb-3 text-[12px]" style={{ ...body, color: T.ashDim }}>
          <input type="checkbox" checked={isFreeEvent} onChange={(e) => toggleFreeEvent(e.target.checked)} />
          This is a free event (no entry fee)
        </label>
        <div className="flex gap-2">
          <div className="flex-1">
            {isFreeEvent ? (
              <div className="mb-3">
                <label className="text-[10px] font-semibold uppercase block mb-1" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.04em" }}>Entry Cost</label>
                <div className="w-full px-3 py-2.5 text-[14px]" style={{ ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: T.rTight, color: T.ashFaint, opacity: 0.7 }}>
                  Free — players won't be charged an entry fee
                </div>
              </div>
            ) : (
              <TextField label={hasDayOfPrice ? "Prepay Price" : "Entry Cost"} value={price} onChange={setPrice} placeholder="25 (or clear and type 'Price varies')" />
            )}
          </div>
          <div className="flex-1">
            <TextField label="Max Capacity" value={maxCapacity} onChange={setMaxCapacity} placeholder="120" type="number" />
          </div>
        </div>
        {!isFreeEvent && (
          <>
            <TextField label="Day-of Price (optional)" value={dayOfPrice} onChange={setDayOfPrice} placeholder="e.g. 25 — leave blank for one flat price" />
            <p className="text-[11px] mb-3 -mt-2" style={{ ...body, color: T.ashDim }}>
              {hasDayOfPrice
                ? `Players pay ${displayPrice(price)} if they book before game day, ${displayPrice(dayOfPrice)} from midnight on game day. Price Options add-ons stay the same.`
                : "Charge more on game day: the price above becomes the prepay price, and this one applies from midnight on the event date."}
            </p>
          </>
        )}
        {/* One short heading, then a Date/Time pair like the event's own
            date and start time — a long field label wrapped to two lines
            and knocked the two boxes out of line on phones. */}
        <div className="flex items-baseline justify-between">
          <div className="text-[10px] font-semibold uppercase mb-2" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.04em" }}>Stop selling tickets (optional)</div>
          {salesCloseDate && (
            <button onClick={() => setSalesCloseDate("")} className="text-[11px] font-semibold mb-2" style={{ ...body, color: T.accent }}>Clear</button>
          )}
        </div>
        <div className="flex gap-3">
          <div className="flex-1 min-w-0">
            <TextField label="Date" value={salesCloseDate} onChange={setSalesCloseDate} type="date" />
          </div>
          <div className="flex-1 min-w-0">
            <TextField label="Time" value={salesCloseTime} onChange={setSalesCloseTime} type="time" />
          </div>
        </div>
        <p className="text-[11px] mb-3 -mt-2" style={{ ...body, color: salesCutoffIgnored ? T.alert : T.ashDim }}>
          {!salesCloseDate
            ? "Leave the date blank to sell tickets until the event ends. The time defaults to 11:59 PM."
            : salesCutoffIgnored
              ? "That's after the event ends, so it won't change anything — tickets sell until the event ends."
              : `Sales stop ${salesCloseDateLabel} at ${formatTimeStr(salesCloseTime || "23:59")}, local time. After that nobody can book, including walk-ups at the gate. Team tickets already bought can still be claimed.`}
        </p>
        {salesCloseDate && !salesCutoffIgnored && !isFreeEvent && hasDayOfPrice && date && salesCloseDate < date && (
          <p className="text-[11px] mb-3 -mt-1" style={{ ...body, color: T.alert }}>
            Sales close before game day, so the day-of price will never apply.
          </p>
        )}
        <label className="flex items-start gap-2 text-[13px] mb-4 p-3" style={{ ...body, color: T.ash, background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
          <input type="checkbox" className="mt-0.5" checked={!hideAttendance} onChange={(e) => setHideAttendance(!e.target.checked)} />
          <span>
            <span className="font-semibold">Show players who's going</span>
            <span className="block text-[12px] mt-0.5" style={{ color: T.ashDim }}>
              {hideAttendance
                ? "Players won't see how many people are going or interested, or how many spots are left. They'll still see their own friends who are going, and when something is full or sold out."
                : "Players see how many people are going and interested, and who they are. Turn this off to hide it."}
            </span>
          </span>
        </label>
        {!isFreeEvent && projectedRevenue && (
          <p className="text-[12px] mb-3 -mt-1" style={{ ...body, color: T.ashDim }}>
            Projected Revenue (Gross): <span style={{ fontWeight: 600, color: T.accent }}>${projectedRevenue}</span> — entry cost × capacity, not a real payment yet
          </p>
        )}
        {!venueMode && !isFreeEvent && price.trim() && parsePrice(price) === null && priceOptionsChoices.filter((c) => c.label.trim() && c.price.trim()).length === 0 && (
          <p className="text-[11px] mb-3 -mt-1" style={{ ...body, color: T.alert }}>
            Heads up — since "{price.trim()}" isn't a plain number, this event won't collect any payment in the app right now. Use Price Options below if the real cost varies by player, or enter a plain number (e.g. 25) for a flat price.
          </p>
        )}

        {venueMode && !isFreeEvent && price.trim() && parsePrice(price) === null && (
          <p className="text-[11px] mb-3 -mt-1" style={{ ...body, color: T.alert }}>
            Heads up — since "{price.trim()}" isn't a plain number, this event won't collect any payment in the app. Enter a plain number (e.g. 25) for a flat ticket price.
          </p>
        )}
        {venueMode && !isFreeEvent && (() => {
          // Same math as the server: 3.5% + $1.30 per ticket, no cap.
          const ticketCents = Math.round((parsePrice(price) || 0) * 100);
          const feeCents = ticketCents > 0 ? Math.round(ticketCents * 0.035) + 130 : 0;
          // Card processing estimate (same as functions/fees.js): 2.9% + $0.30.
          const processingCents = ticketCents > 0 ? Math.min(Math.round(ticketCents * 0.029) + 30, feeCents) : 0;
          const usd = (cents) => `$${(cents / 100).toFixed(2)}`;
          const options = [
            { key: "pass_to_player", title: "Pass to player", body: "Atlas's fee is added at checkout. You keep your full ticket price.", pays: ticketCents + feeCents, keeps: ticketCents },
            { key: "split_processing", title: "Absorb Atlas fee, pass card processing", body: "Players pay card payment processing (2.9% + $0.30) at checkout. Atlas's platform fee comes out of your payout.", pays: ticketCents + processingCents, keeps: ticketCents - (feeCents - processingCents) },
            { key: "absorb", title: "Absorb the fee", body: "Players pay exactly your ticket price. Atlas's fee comes out of your payout.", pays: ticketCents, keeps: ticketCents - feeCents },
          ];
          return (
            <div className="mb-3 -mt-1">
              <p className="text-[10px] font-semibold uppercase mb-1" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.04em" }}>Atlas fee (3.5% + $1.30 per ticket, no cap)</p>
              <div className="flex flex-col gap-2">
                {options.map((o) => {
                  const on = feeModel === o.key;
                  return (
                    <button
                      key={o.key}
                      type="button"
                      disabled={feeLocked}
                      onClick={() => setFeeModel(o.key)}
                      className="w-full p-3 flex items-start gap-3 text-left"
                      style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd, outline: on ? `2px solid ${T.accent}` : "2px solid transparent", outlineOffset: -2, opacity: feeLocked && !on ? 0.5 : 1 }}
                    >
                      <div className="w-4 h-4 mt-0.5 flex-shrink-0 rounded-full" style={{ border: `1.5px solid ${on ? T.accent : T.line}`, background: on ? T.accent : "transparent" }} />
                      <div>
                        <div className="text-[13px] font-semibold" style={{ ...display, color: T.ash }}>{o.title}</div>
                        <div className="text-[11px]" style={{ ...body, color: T.ashDim }}>{o.body}</div>
                        {ticketCents > 0 && (
                          <div className="text-[11px] mt-1" style={{ ...mono, color: T.ashFaint }}>Player pays {usd(o.pays)} · You keep {usd(o.keeps)}</div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] mt-2" style={{ ...body, color: T.ashFaint }}>
                {feeLocked ? "Locked because this event already has bookings." : "One flat price per ticket. You can change this until the first booking."}
                {!payoutsEnabled && <span style={{ color: T.alert }}> Payouts aren't set up yet, so you can save this event as a draft but not publish it.</span>}
              </p>
            </div>
          );
        })()}

        {!venueMode && (
        <>
        <div className="mb-2 flex items-center justify-between">
          <label className="text-[10px] font-semibold uppercase" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.04em" }}>Price Options</label>
          <button onClick={addPriceChoice} className="text-[12px] font-semibold transition-transform duration-100 active:scale-95" style={{ ...body, color: T.accent }}>+ Add Choice</button>
        </div>
        <p className="text-[11px] mb-2 -mt-1" style={{ ...body, color: T.ashFaint }}>
          For events where the real price depends on what a player picks — weapon class, BB weight, that kind of thing. Leave empty for a normal flat-price (or free) event.
        </p>
        {priceOptionsChoices.length > 0 && (
          <>
            <TextField label="What are players choosing?" value={priceOptionsLabel} onChange={setPriceOptionsLabel} placeholder="e.g. Choose your class, BB Weight" />
            <label className="flex items-center gap-2 mb-3 text-[12px]" style={{ ...body, color: T.ashDim }}>
              <input type="checkbox" checked={priceOptionsRequired} onChange={(e) => setPriceOptionsRequired(e.target.checked)} />
              Players must choose one to book (uncheck for an optional add-on instead)
            </label>
          </>
        )}
        {priceOptionsChoices.map((c, i) => (
          <div key={c.id} className="mb-3 p-3" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
            <div className="flex gap-2">
              <input value={c.label} onChange={(e) => updatePriceChoice(i, "label", e.target.value)} placeholder="e.g. AR, LMG, .25g BBs"
                className="flex-1 px-2.5 py-2 text-[13px] bg-transparent outline-none" style={{ ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash }} />
              <input value={c.price} onChange={(e) => updatePriceChoice(i, "price", e.target.value)} placeholder="$20"
                className="w-20 px-2.5 py-2 text-[13px] bg-transparent outline-none" style={{ ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash }} />
              <button onClick={() => removePriceChoice(i)} className="w-9 h-9 flex-shrink-0 flex items-center justify-center transition-transform duration-100 active:scale-90" style={{ background: T.panelAlt, borderRadius: T.rPill }}>
                <Trash2 size={14} color={T.alert} />
              </button>
            </div>
          </div>
        ))}
        </>
        )}

        {venueMode && (
          <>
            <Eyebrow>Sell on your own website</Eyebrow>
            <div className="mb-4 p-3" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd, opacity: organizerVerified ? 1 : 0.7 }}>
              <label className="flex items-start gap-2 text-[13px]" style={{ ...body, color: T.ash }}>
                <input type="checkbox" className="mt-0.5" checked={organizerVerified && guestCheckoutOn} disabled={!organizerVerified} onChange={(e) => setGuestCheckoutOn(e.target.checked)} />
                <span>
                  <span className="font-semibold">Allow guest checkout</span>
                  <span className="block text-[12px] mt-0.5" style={{ color: T.ashDim }}>
                    {organizerVerified
                      ? "Players can buy from a button on your website, without the app. Atlas builds the page from this event and emails you the button once the event is live."
                      : "Available to verified organizers."}
                  </span>
                </span>
              </label>
              {organizerVerified && guestCheckoutOn && (
                <div className="mt-3">
                  <div className="text-[10px] font-semibold uppercase mb-2" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.04em" }}>Button style</div>
                  <div className="flex flex-wrap gap-2 mb-3">
                    {Object.entries(GUEST_BUTTON_STYLES).map(([k, s]) => (
                      <button key={k} onClick={() => setGuestButtonStyle(k)} className="px-3 py-2 text-[12px] font-semibold"
                        style={{ ...body, background: s.background, color: s.color, border: s.border, borderRadius: 8, outline: guestButtonStyle === k ? `2px solid ${T.accent}` : "none", outlineOffset: 2 }}>
                        {s.label}
                      </button>
                    ))}
                  </div>
                  <TextField label={`Button text (up to ${GUEST_BUTTON_MAX})`} value={guestButtonText} onChange={(v) => setGuestButtonText(v.slice(0, GUEST_BUTTON_MAX))} placeholder={GUEST_BUTTON_DEFAULT_TEXT} />
                  <div className="text-[10px] font-semibold uppercase mb-2" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.04em" }}>Preview</div>
                  <div className="p-4 mb-1" style={{ background: "#FFFFFF", borderRadius: 8, border: `1px solid ${T.line}` }}
                    dangerouslySetInnerHTML={{ __html: guestButtonHtml({ eventId: existing?.id || newEventId || "preview", style: guestButtonStyle, text: guestButtonText }) }} />
                  <p className="text-[11px] mt-1" style={{ ...body, color: T.ashDim }}>Copy the button from the event page after saving. Changing the style or text later means pasting it again.</p>
                </div>
              )}
            </div>
          </>
        )}

        </>)}

        {EDIT_STEPS[step] === "Teams" && (<>
        {venueMode && (
        <>
        <TeamsRolesEditor tr={teamsRoles} setTr={setTeamsRoles} lockedIds={lockedIds} />
        <div className="mb-2 flex items-center justify-between">
          <label className="text-[10px] font-semibold uppercase" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.04em" }}>Pick-one questions</label>
          <button onClick={addGroup} className="text-[12px] font-semibold transition-transform duration-100 active:scale-95" style={{ ...body, color: T.accent }}>+ Add question</button>
        </div>
        <p className="text-[12px] mb-2 -mt-1" style={{ ...body, color: T.ashDim }}>
          A question where the player picks one answer from your list when they book. An answer can cost extra or have limited spots, and Atlas stops offering it once it&apos;s full.
        </p>
        <div className="mb-3 px-3 py-2.5" style={{ background: T.panelAlt, borderRadius: 10 }}>
          <div className="text-[9px] font-semibold uppercase mb-1" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.06em" }}>For example</div>
          <ul className="text-[12px] flex flex-col gap-0.5" style={{ ...body, color: T.ashDim, listStyle: "none", margin: 0, padding: 0 }}>
            <li><b style={{ color: T.ash }}>Attendee type:</b> Player · Media (4 spots)</li>
            <li><b style={{ color: T.ash }}>Camping:</b> Tent site +$10 (20 spots) · No camping</li>
            <li><b style={{ color: T.ash }}>Weapon class:</b> AEG · HPA · Bolt-action sniper (6 spots)</li>
          </ul>
        </div>
        <p className="text-[11px] mb-3" style={{ ...body, color: T.ashFaint }}>
          Typed answers, like an emergency contact or a sniper&apos;s loadout, go in the Form step. Things players buy on top of their ticket go in Add-ons below.
        </p>
        {groups.map((g, gi) => {
          const groupLocked = lockedIds.has(g.id);
          return (
            <div key={g.id} className="mb-3 p-3" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
              <div className="flex gap-2 mb-2">
                <input value={g.label} onChange={(e) => updateGroup(gi, { label: e.target.value })} placeholder="Question, e.g. Camping"
                  className="flex-1 px-2.5 py-2 text-[13px] bg-transparent outline-none" style={{ ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash }} />
                {!groupLocked && (
                  <button onClick={() => removeGroup(gi)} className="w-9 h-9 flex-shrink-0 flex items-center justify-center transition-transform duration-100 active:scale-90" style={{ background: T.panelAlt, borderRadius: T.rPill }}>
                    <Trash2 size={14} color={T.alert} />
                  </button>
                )}
              </div>
              <label className="flex items-center gap-2 mb-2 text-[12px]" style={{ ...body, color: T.ashDim }}>
                <input type="checkbox" checked={g.required} onChange={(e) => updateGroup(gi, { required: e.target.checked })} />
                Every player must answer
              </label>
              {g.choices.length > 0 && (
                <div className="flex gap-2 mb-1 text-[10px] font-semibold uppercase" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.04em" }}>
                  <span className="flex-1">Answer</span><span className="w-16">Extra cost</span><span className="w-16">Spots</span><span className="w-9" />
                </div>
              )}
              {g.choices.map((c, ci) => (
                <div key={c.id} className="flex gap-2 mb-2">
                  <input value={c.label} onChange={(e) => updateGroupChoice(gi, ci, "label", e.target.value)} placeholder="Answer, e.g. Tent site"
                    className="flex-1 min-w-0 px-2.5 py-2 text-[13px] bg-transparent outline-none" style={{ ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash }} />
                  <input value={c.price} onChange={(e) => updateGroupChoice(gi, ci, "price", e.target.value)} placeholder="$0"
                    className="w-16 px-2.5 py-2 text-[13px] bg-transparent outline-none" style={{ ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash }} />
                  <input value={c.capacity} onChange={(e) => updateGroupChoice(gi, ci, "capacity", e.target.value.replace(/[^0-9]/g, ""))} placeholder="No limit" inputMode="numeric"
                    className="w-16 px-2.5 py-2 text-[13px] bg-transparent outline-none" style={{ ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash }} />
                  {!lockedIds.has(c.id) && (
                    <button onClick={() => removeGroupChoice(gi, ci)} className="w-9 h-9 flex-shrink-0 flex items-center justify-center transition-transform duration-100 active:scale-90" style={{ background: T.panelAlt, borderRadius: T.rPill }}>
                      <Trash2 size={14} color={T.alert} />
                    </button>
                  )}
                </div>
              ))}
              <button onClick={() => addGroupChoice(gi)} className="text-[12px] font-semibold transition-transform duration-100 active:scale-95" style={{ ...body, color: T.accent }}>+ Add Answer</button>
              {groupLocked && (
                <p className="text-[11px] mt-2" style={{ ...body, color: T.ashFaint }}>Players have already booked, so existing answers can be renamed or re-spotted but not removed.</p>
              )}
            </div>
          );
        })}
        </>
        )}

        {venueMode && (
        <>
        <div className="mb-2 flex items-center justify-between">
          <label className="text-[10px] font-semibold uppercase" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.04em" }}>Add-ons</label>
          <button onClick={addAddon} className="text-[12px] font-semibold transition-transform duration-100 active:scale-95" style={{ ...body, color: T.accent }}>+ Add add-on</button>
        </div>
        <p className="text-[12px] mb-2 -mt-1" style={{ ...body, color: T.ashDim }}>
          Optional things players can buy with their ticket. Unlike a pick-one question, players can skip them or take more than one.
        </p>
        <div className="mb-3 px-3 py-2.5" style={{ background: T.panelAlt, borderRadius: 10 }}>
          <div className="text-[9px] font-semibold uppercase mb-1" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.06em" }}>For example</div>
          <ul className="text-[12px] flex flex-col gap-0.5" style={{ ...body, color: T.ashDim, listStyle: "none", margin: 0, padding: 0 }}>
            <li><b style={{ color: T.ash }}>Rental rifle package</b> · $35 · 15 available</li>
            <li><b style={{ color: T.ash }}>Event patch</b> · $8 · up to 3 per person</li>
            <li><b style={{ color: T.ash }}>Saturday dinner plate</b> · $12</li>
            <li><b style={{ color: T.ash }}>Ghillie suit rental</b> · $15 · Snipers only</li>
          </ul>
        </div>
        <p className="text-[11px] mb-3" style={{ ...body, color: T.ashFaint }}>
          Quantity available: Atlas stops selling at zero (blank = unlimited). Max per person: how many one player can take. Atlas&apos;s fee applies to the whole total and comes out of your payout.
        </p>
        {addons.map((r, i) => (
          <div key={r.id} className="mb-3 p-3" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
            <div className="flex gap-2 mb-2">
              <input value={r.name} onChange={(e) => updateAddon(i, "name", e.target.value)} placeholder="Name, e.g. Rental rifle package"
                className="flex-1 px-2.5 py-2 text-[13px] bg-transparent outline-none" style={{ ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash }} />
              <input value={r.price} onChange={(e) => updateAddon(i, "price", e.target.value)} placeholder="$30 / Free"
                className="w-20 px-2.5 py-2 text-[13px] bg-transparent outline-none" style={{ ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash }} />
              <button onClick={() => removeAddon(i)} className="w-9 h-9 flex-shrink-0 flex items-center justify-center transition-transform duration-100 active:scale-90" style={{ background: T.panelAlt, borderRadius: T.rPill }}>
                <Trash2 size={14} color={T.alert} />
              </button>
            </div>
            <input value={r.includes} onChange={(e) => updateAddon(i, "includes", e.target.value)} placeholder="What's included, e.g. rifle, mask, 2 mags"
              className="w-full mb-2 px-2.5 py-2 text-[12px] bg-transparent outline-none" style={{ ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash }} />
            <input value={r.availability} onChange={(e) => updateAddon(i, "availability", e.target.value)} placeholder="Note, e.g. Pick up at the check-in desk"
              className="w-full px-2.5 py-2 text-[12px] bg-transparent outline-none" style={{ ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash }} />
            <div className="flex gap-2 mt-2">
              <label className="flex-1 min-w-0">
                <span className="text-[9px] font-semibold uppercase block mb-1" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.04em" }}>Quantity available</span>
                <input value={r.quantity ?? ""} onChange={(e) => updateAddon(i, "quantity", e.target.value.replace(/[^0-9]/g, ""))} placeholder="Unlimited" inputMode="numeric"
                  className="w-full px-2.5 py-2 text-[12px] bg-transparent outline-none" style={{ ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash }} />
              </label>
              <label className="flex-1 min-w-0">
                <span className="text-[9px] font-semibold uppercase block mb-1" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.04em" }}>Max per person</span>
                <input value={r.maxPerPerson ?? ""} onChange={(e) => updateAddon(i, "maxPerPerson", e.target.value.replace(/[^0-9]/g, ""))} placeholder="1" inputMode="numeric"
                  className="w-full px-2.5 py-2 text-[12px] bg-transparent outline-none" style={{ ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash }} />
              </label>
            </div>
            {regRoles.length > 0 && (
              <div className="mt-2">
                <span className="text-[9px] font-semibold uppercase block mb-1" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.04em" }}>
                  Only for these roles {(r.allowedRoleKeys || []).length === 0 ? "· none ticked = everyone" : ""}
                </span>
                <div className="flex flex-wrap gap-x-4 gap-y-0.5">
                  {regRoles.map((role) => (
                    <label key={role.key} className="flex items-center gap-1.5 text-[12px]" style={{ ...body, color: T.ashDim, minHeight: 32 }}>
                      <input type="checkbox" checked={(r.allowedRoleKeys || []).includes(role.key)} onChange={(e) => {
                        const keys = new Set(r.allowedRoleKeys || []);
                        if (e.target.checked) keys.add(role.key); else keys.delete(role.key);
                        updateAddon(i, "allowedRoleKeys", regRoles.map((x) => x.key).filter((k) => keys.has(k)));
                      }} />
                      {role.label}
                    </label>
                  ))}
                </div>
              </div>
            )}
            {isFreeAddonPrice(r.price) && (
              <p className="text-[11px] mt-1.5" style={{ ...body, color: T.ashFaint }}>Free add-ons show to players once free picks are supported at checkout.</p>
            )}
            {(() => {
              const stock = parseInt(r.quantity, 10);
              const sold = addonSold[r.id] || 0;
              return Number.isInteger(stock) && existing ? (
                <p className="text-[11px] mt-1.5" style={{ ...body, color: sold > stock ? T.alert : T.ashFaint }}>
                  {sold} booked · {Math.max(0, stock - sold)} left{sold > stock ? " — already more booked than this, so it's sold out" : ""}
                </p>
              ) : null;
            })()}
          </div>
        ))}
        </>
        )}
        </>)}

        {EDIT_STEPS[step] === "Form" && (
          <RegistrationEditor form={regForm} onChange={setRegForm} roles={regRoles} addons={regAddons} />
        )}

        {EDIT_STEPS[step] === "Details" && (<>
        <TextField label="Event Description" value={description} onChange={setDescription} rows={4} placeholder="Describe your event schedule, briefing instructions, game modes, and parking locations." />

        {venueMode && (<>
        <Eyebrow>Event Rules (one per line)</Eyebrow>
        <p className="text-[11px] mb-2 -mt-1" style={{ ...body, color: T.ashFaint }}>
          Shown on the event page. If the venue is a claimed Atlas field, players also see the field&rsquo;s own rules, with a note that your event rules take priority where they differ.
        </p>
        <TextField value={rulesText} onChange={setRulesText} rows={6} placeholder="Eye protection on at all times outside the safe zone…" />

        <div className="mb-2 flex items-center justify-between">
          <label className="text-[10px] font-semibold uppercase" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.04em" }}>Chrono Limits</label>
          <button onClick={addChronoLimit} className="text-[12px] font-semibold transition-transform duration-100 active:scale-95" style={{ ...body, color: T.accent }}>+ Add Item</button>
        </div>
        <p className="text-[11px] mb-2" style={{ ...body, color: T.ashFaint }}>
          Shown on the event page. If you leave this empty and the venue is a claimed Atlas field, players see that field&rsquo;s chrono limits instead.
        </p>
        <div className="mb-3">
          {chronoLimits.map((ch, i) => (
            <div key={i} className="flex gap-2 mb-2">
              <input value={ch.label} onChange={(e) => updateChronoLimit(i, "label", e.target.value)} placeholder="e.g. AEG, Sniper, Pistol"
                className="w-28 flex-shrink-0 px-2.5 py-2 text-[13px] bg-transparent outline-none" style={{ ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash }} />
              <input value={ch.value} onChange={(e) => updateChronoLimit(i, "value", e.target.value)} placeholder="e.g. 400 FPS max (0.20g)"
                className="flex-1 min-w-0 px-2.5 py-2 text-[13px] bg-transparent outline-none" style={{ ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash }} />
              <button onClick={() => removeChronoLimit(i)} aria-label="Remove chrono limit" className="w-9 h-9 flex-shrink-0 flex items-center justify-center transition-transform duration-100 active:scale-90" style={{ background: T.panelAlt, borderRadius: T.rPill }}>
                <Trash2 size={14} color={T.alert} />
              </button>
            </div>
          ))}
          {chronoLimits.length === 0 && (
            venueField?.ownerId && toChronoRows(venueField.chrono).length > 0 ? (
              <button onClick={() => setChronoLimits(toChronoRows(venueField.chrono))} className="text-[12px] font-semibold transition-transform duration-100 active:scale-95" style={{ ...body, color: T.accent }}>
                Copy {venueField.name || "the venue field"}&rsquo;s chrono limits
              </button>
            ) : (
              <p className="text-[11px]" style={{ ...body, color: T.ashFaint }}>No chrono limits added yet.</p>
            )
          )}
        </div>

        <Eyebrow>Event Links</Eyebrow>
        <p className="text-[11px] mb-2 -mt-1" style={{ ...body, color: T.ashFaint }}>
          Optional, for this event only (e.g. an event Discord channel or gear guide). Your organizer links from Settings show on every event automatically.
        </p>
        <LinksForm value={eventLinks} onChange={setEventLinks} />

        <Eyebrow>Schedule of Events</Eyebrow>
        <ScheduleEditor value={scheduleRows} onChange={setScheduleRows} date={date} endDate={endDate} />
        <p className="text-[11px] mb-3" style={{ ...body, color: T.ashFaint }}>Your message and PDFs for booking emails (like team orders) are set up from the event's overview, under Booking Email.</p>
        </>)}

        <MapsEditor
          label="AO Map"
          folder={mapStorageFolder}
          maps={maps}
          onChange={setMaps}
          disabled={false}
          hint={venueMode
            ? "Optional. Anyone can see AO maps on the event page, so leave secret objectives and spawn points off. With no AO map, players see the venue's field map if the venue is a linked Atlas field."
            : "Optional, for this event (part of the field, or the event's objectives). Anyone can see it, so leave secret objectives off. With no AO map, players see your Field Map."}
        />

        <Eyebrow>Waiver</Eyebrow>
        <p className="text-[11px] mb-2 -mt-1" style={{ ...body, color: T.ashFaint }}>
          Players will read and e-sign this text before the event. Leave blank if this event doesn't need one.
          Document upload isn't available yet — a real, complete document would need to be embedded and made
          signable in-app to actually work, which is a bigger piece; entering the text directly here works today.
        </p>
        {!venueMode && field.savedWaivers?.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-2">
            {field.savedWaivers.map((w, i) => (
              <button
                key={i}
                onClick={() => setWaiverText(w.text)}
                className="px-3 py-1.5 text-[12px] font-medium transition-transform duration-100 active:scale-95"
                style={{ ...body, border: `1px solid ${T.line}`, color: T.ashDim, borderRadius: 999 }}
              >
                {w.name}
              </button>
            ))}
          </div>
        )}
        <TextField value={waiverText} onChange={setWaiverText} rows={6} placeholder={venueMode ? "Paste or write your event's waiver text here…" : "Paste or write your field's waiver text here…"} />

        {venueMode && (
          <>
            <Eyebrow>Venue Waiver (optional)</Eyebrow>
            <p className="text-[11px] mb-2 -mt-1" style={{ ...body, color: T.ashFaint }}>
              If the venue you're running at has its own waiver, paste it here. Players sign it as a separate step,
              titled Venue Waiver, before your event waiver. You can export its signatures from the roster to send to the venue.
            </p>
            <TextField label="Venue name on the waiver" value={venueWaiverName} onChange={setVenueWaiverName} placeholder={venueName.trim() || "e.g. Ruskin Airsoft"} />
            <TextField value={venueWaiverText} onChange={setVenueWaiverText} rows={6} placeholder="Paste or write the venue's waiver text here…" />
          </>
        )}

        <Eyebrow>Check-In Reward Patch</Eyebrow>
        <p className="text-[11px] mb-2 -mt-1" style={{ ...body, color: T.ashFaint }}>
          Attach a patch here and it's granted automatically the moment a player is scanned in. This is for
          attending THIS specific event — not a multi-event achievement like "attend 3 events at a field," which
          lives in the separate achievement system instead. Name it like an achievement: "[patch name]: [what earns
          it]" — e.g. "Across the Atlas: Awarded for attending the Across the Atlas {new Date().getFullYear()} event at Atlas Airsoft Arena."
        </p>
        <input ref={patchInputRef} type="file" accept="image/*" onChange={handlePatchSelected} className="hidden" />
        <div className="flex items-center gap-3 mb-4">
          <button
            onClick={handlePatchPick}
            disabled={patchUploading}
            className="w-16 h-16 flex-shrink-0 flex items-center justify-center transition-transform duration-100 active:scale-95"
            style={{ background: T.panelAlt, border: `1px dashed ${T.line}`, borderRadius: 4 }}
          >
            {patchImageUrl ? (
              <img src={patchImageUrl} alt="" className="w-full h-full" style={{ objectFit: "contain" }} />
            ) : (
              <ImageIcon size={16} color={patchUploading ? T.ashFaint : T.ashDim} />
            )}
          </button>
          <input
            value={patchName}
            onChange={(e) => setPatchName(e.target.value)}
            placeholder={`e.g. Across the Atlas: Awarded for attending the Across the Atlas ${new Date().getFullYear()} event at Atlas Airsoft Arena`}
            className="flex-1 px-3 py-2.5 text-[14px] bg-transparent outline-none"
            style={{ ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash }}
          />
          {patchImageUrl && (
            <button
              onClick={removePatch}
              className="w-9 h-9 flex-shrink-0 flex items-center justify-center transition-transform duration-100 active:scale-90"
              style={{ background: T.panelAlt, borderRadius: T.rPill }}
            >
              <Trash2 size={14} color={T.alert} />
            </button>
          )}
        </div>

        </>)}

        {EDIT_STEPS[step] === "Packing" && (
          <PackingListEditor sections={packingSections} onChange={setPackingSections} ownerUid={ownerUid} savedLists={savedPackingLists} />
        )}

        {EDIT_STEPS[step] === "Review" && venueMode && (
          <div className="p-3 mb-3 text-[12px]" style={{ ...body, color: T.ashDim, background: T.panelAlt, borderRadius: T.rCard }}>
            {venueLocked
              ? `${existing.venueRequest?.fieldName || "The venue"} approved this event. Its dates, times, capacity, venue and check-in are locked while it's live.`
              : venueNeedsApproval
                ? `Publishing sends this to ${venueField.name} for approval. Players can't see it until they approve, and you'll get an email when they answer.`
                : venueField
                  ? `Make sure ${venueField.name} has agreed to host this before you publish. Nobody runs that field on Atlas yet, so Atlas can't ask them for you.`
                  : "Make sure you have the venue's permission before you publish. Atlas doesn't contact venues that aren't on Atlas."}
          </div>
        )}
        {EDIT_STEPS[step] === "Review" && (
          <div className="mb-4" style={{ background: T.panel, border: `1px solid ${T.line}`, borderRadius: T.rCard, padding: "2px 14px" }}>
            {summaryRows.map(([k, v], i) => (
              <div key={k} className="flex items-center justify-between gap-3" style={{ minHeight: 48, borderTop: i ? `1px solid ${T.line}` : "none" }}>
                <span className="text-[13px]" style={{ ...body, color: T.ashDim }}>{k}</span>
                <span className="text-[14px] font-semibold text-right truncate" style={{ ...body, color: T.ash, maxWidth: "65%" }}>{v}</span>
              </div>
            ))}
          </div>
        )}
        {publishNotice && <p className="text-[13px] mb-2" style={{ ...body, color: T.good }}>{publishNotice}</p>}
        {error && <p className="text-[13px] mb-2" style={{ ...body, color: T.alert }}>{error}</p>}
        </DeskSections>
      </div>
    </div>
    {answersEmail && (
      <div className="fixed inset-0 flex items-center justify-center px-6" style={{ background: "rgba(0,0,0,0.5)", zIndex: 2000 }}>
        <div className="w-full p-5" style={{ background: T.panel, borderRadius: 14, maxWidth: 380 }}>
          <div className="text-[16px] font-bold mb-2" style={{ ...body, color: T.ash }}>
            {answersEmail.done ? "Email sent" : `Email the ${answersEmail.count} ${answersEmail.count === 1 ? "ticket holder" : "ticket holders"}?`}
          </div>
          {answersEmail.done ? (
            <p className="text-[13px] mb-4" style={{ ...body, color: T.ashDim }}>{answersEmail.done}</p>
          ) : (
            <p className="text-[13px] mb-4" style={{ ...body, color: T.ashDim }}>
              You added required questions. {answersEmail.count} {answersEmail.count === 1 ? "account has" : "accounts have"} tickets missing an answer.
              Atlas can email them to open the app and answer (a parent answers for their child). They'll also see a pop-up next time they open Atlas, whether or not you email.
            </p>
          )}
          {answersEmail.error && <p className="text-[12px] mb-3" style={{ ...body, color: T.alert }}>{answersEmail.error}</p>}
          <div className="flex gap-2">
            {answersEmail.done ? (
              <button onClick={() => { setAnswersEmail(null); onBack(); }} className="flex-1 text-[14px] font-semibold" style={{ ...body, minHeight: 48, borderRadius: 12, background: T.accent, color: T.onAccent }}>Done</button>
            ) : (
              <>
                <button onClick={() => { setAnswersEmail(null); onBack(); }} disabled={answersEmail.busy} className="flex-1 text-[14px] font-semibold" style={{ ...body, minHeight: 48, borderRadius: 12, border: `1px solid ${T.line}`, color: T.ash }}>Not now</button>
                <button onClick={sendAnswersEmail} disabled={answersEmail.busy} className="flex-1 text-[14px] font-semibold" style={{ ...body, minHeight: 48, borderRadius: 12, background: T.accent, color: T.onAccent, opacity: answersEmail.busy ? 0.6 : 1 }}>{answersEmail.busy ? "Sending…" : "Send email"}</button>
              </>
            )}
          </div>
        </div>
      </div>
    )}
    <div className="absolute left-3 right-3 flex gap-2" style={{ bottom: "calc(12px + env(safe-area-inset-bottom, 0px))", padding: 8, borderRadius: T.rFloat, background: T.glassFill, backdropFilter: T.glassBlur, WebkitBackdropFilter: T.glassBlur, border: T.glassBorder, boxShadow: T.shadowFloat, zIndex: 50 }}>
      {step > 0 && (
        <button onClick={() => setStep(step - 1)} className="px-5 text-[14px] font-semibold transition-transform duration-100 active:scale-[0.98]" style={{ ...body, minHeight: 52, borderRadius: 14, border: `1px solid ${T.line}`, color: T.ash }}>
          Back
        </button>
      )}
      {step < EDIT_STEPS.length - 1 ? (
        <button onClick={() => setStep(step + 1)} className="flex-1 text-[14px] font-semibold transition-transform duration-100 active:scale-[0.98]" style={{ ...body, minHeight: 52, borderRadius: 14, background: T.accent, color: T.onAccent }}>
          Next: {EDIT_STEPS[step + 1]}
        </button>
      ) : publishNotice ? (
        <button onClick={onBack} className="flex-1 text-[14px] font-semibold transition-transform duration-100 active:scale-[0.98]" style={{ ...body, minHeight: 52, borderRadius: 14, background: T.accent, color: T.onAccent }}>
          Done
        </button>
      ) : (
        <button onClick={() => handleSave(false)} disabled={saving || !canPublish} className="flex-1 text-[14px] font-semibold transition-transform duration-100 active:scale-[0.98]" style={{ ...body, minHeight: 52, borderRadius: 14, background: T.accent, color: T.onAccent, opacity: saving || !canPublish ? 0.5 : 1 }}>
          {saving ? "Saving…" : existing && !existing.draft ? "Save changes" : venueMode && venueNeedsApproval ? `Send to ${venueField.name}` : "Publish event"}
        </button>
      )}
    </div>
    </div>
  );
  // Desktop (2026-12-16): steps in a list on the left, the step in the
  // middle, and on Teams a live preview of the player's picker on the right.
  if (!isDesktop) return editorView;
  return (
    <div className="h-full flex">
      <nav aria-label="Editor steps" className="h-full overflow-y-auto flex-shrink-0" style={{ width: 250, borderRight: `1px solid ${T.line}`, padding: "28px 16px" }}>
        <div className="text-[10px] font-semibold uppercase" style={{ ...mono, letterSpacing: "0.12em", color: T.accent }}>{existing ? "Edit event" : "New event"}</div>
        <div className="text-[24px] font-bold leading-tight mt-1 mb-5 break-words" style={{ ...cond, color: T.ash }}>{title || "Untitled event"}</div>
        <ol className="flex flex-col gap-1" style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {EDIT_STEPS.map((label, i) => (
            <li key={label}>
              <button onClick={() => setStep(i)} aria-current={step === i ? "step" : undefined} className="w-full flex items-center gap-3 text-left text-[14px]" style={{ ...body, minHeight: 44, padding: "0 10px", borderRadius: 10, background: step === i ? T.tint : "transparent", color: step === i ? T.accent : i < step ? T.ash : T.ashDim, fontWeight: step === i ? 600 : 400 }}>
                <span className="flex items-center justify-center flex-shrink-0 text-[12px] font-semibold" style={{ ...mono, width: 24, height: 24, borderRadius: 999, background: i < step ? T.good : i === step ? T.accent : T.panelAlt, color: i <= step ? T.onAccent : T.ashDim }}>{i < step ? "\u2713" : i + 1}</span>
                {label}
              </button>
            </li>
          ))}
        </ol>
      </nav>
      <div className="h-full flex-1 min-w-0 relative">{editorView}</div>
      {EDIT_STEPS[step] === "Teams" && (
        <aside aria-label="Player preview" className="h-full overflow-y-auto flex-shrink-0" style={{ width: "clamp(220px, 22vw, 340px)", borderLeft: `1px solid ${T.line}`, padding: "28px 22px" }}>
          <div className="text-[10px] font-semibold uppercase" style={{ ...mono, letterSpacing: "0.12em", color: T.ashFaint }}>What players see</div>
          <TeamsRolesPreview tr={teamsRoles} />
          <div className="text-[12px] mt-3" style={{ ...body, color: T.ashFaint }}>Updates as you type, so you can check the picker before you publish.</div>
        </aside>
      )}
    </div>
  );
}

/* ---------- Packing List editor (Majors, 2026-11-28) ---------- */
// Sections of items, each Required/Optional with an optional quantity and
// note. Paste import (one item per line, "Section:" headers, trailing * =
// required). Saved lists live on the organizer's own owners/{uid} doc
// (savedPackingLists, max 20), so a series can reuse last event's list.
const MAX_SAVED_PACKING_LISTS = 20;
// ── Registration questions (the "Form" step) ─────────────────────────
// Saved on the event as `registration`. Players answer it once per ticket
// at checkout (Phase B). Shape:
//   { emergencyContact: bool, teamAffiliation: bool,
//     sections: [{ id, title, questions: [{ id, type, label, help, required,
//       options?: [{ id, label }],
//       tickLabel?: "I Understand",   (must-tick only: the checkbox's text)
//       guestOnly?: true,             (skipped in the app, which already
//                                      knows it, e.g. name or email; asked
//                                      on guest checkout only)
//       showIf?: { kind: "answer", questionId, optionId }
//              | { kind: "role", roleKeys: [...] }
//              | { kind: "addon", addonId } }] }] }
// null when nothing is set up. Answers will be deleted 6 months after the
// event (Luke, 2026-12-08); that cleanup job is Phase B.
const REG_TYPES = [
  ["short", "Short answer"], ["long", "Paragraph"], ["email", "Email"], ["phone", "Phone"],
  ["date", "Date"], ["dropdown", "Dropdown"], ["single", "Pick one"], ["multi", "Pick any"],
  ["agree", "Must tick to agree"],
];
const REG_CHOICE_TYPES = new Set(["dropdown", "single", "multi"]);
const REG_MAX_SECTIONS = 12;
const REG_MAX_QUESTIONS = 60;
const REG_MAX_OPTIONS = 30;
const newRegId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const blankRegQuestion = () => ({ id: newRegId(), type: "short", label: "", help: "", required: true, options: [], tickLabel: "", guestOnly: false, showIf: null });

function registrationToForm(reg) {
  const r = reg && typeof reg === "object" ? reg : {};
  return {
    emergencyContact: !!r.emergencyContact,
    teamAffiliation: !!r.teamAffiliation,
    sections: (Array.isArray(r.sections) ? r.sections : []).map((s) => ({
      id: s.id || newRegId(),
      title: s.title || "",
      questions: (Array.isArray(s.questions) ? s.questions : []).map((q) => ({
        id: q.id || newRegId(),
        type: REG_TYPES.some(([t]) => t === q.type) ? q.type : "short",
        label: q.label || "",
        help: q.help || "",
        required: q.type === "agree" ? true : !!q.required,
        options: (Array.isArray(q.options) ? q.options : []).map((o) => ({ id: o.id || newRegId(), label: o.label || "" })),
        tickLabel: q.tickLabel || "",
        guestOnly: !!q.guestOnly,
        linkLabel: q.link?.label || "",
        linkUrl: q.link?.url || "",
        showIf: q.showIf || null,
      })),
    })),
  };
}

// Form state -> what's saved. ctx = { roleKeys: Set, addonIds: Set } so a
// follow-up pointing at a role/add-on/answer that no longer exists falls
// back to "always show" instead of hiding the question for good.
function normalizeRegistration(form, ctx) {
  const roleKeys = ctx?.roleKeys || new Set();
  const addonIds = ctx?.addonIds || new Set();
  const sections = [];
  let count = 0;
  (form?.sections || []).slice(0, REG_MAX_SECTIONS).forEach((s) => {
    const questions = [];
    (s.questions || []).forEach((q) => {
      if (count >= REG_MAX_QUESTIONS) return;
      const label = (q.label || "").trim().slice(0, 500); // long acknowledgements, e.g. RealSim's muzzle rule
      if (!label) return;
      const isChoice = REG_CHOICE_TYPES.has(q.type);
      const options = isChoice
        ? (q.options || []).map((o) => ({ id: o.id, label: (o.label || "").trim().slice(0, 120) })).filter((o) => o.label).slice(0, REG_MAX_OPTIONS)
        : [];
      if (isChoice && options.length === 0) return;
      const out = { id: q.id, type: q.type, label, help: (q.help || "").trim().slice(0, 300), required: q.type === "agree" ? true : !!q.required };
      if (isChoice) out.options = options;
      if (q.type === "agree") out.tickLabel = (q.tickLabel || "").trim().slice(0, 120) || "I agree";
      if (q.guestOnly) out.guestOnly = true;
      // Optional link next to the question (e.g. "Read the ConOp").
      const linkUrl = (q.linkUrl || "").trim();
      if (/^https?:\/\/\S+$/i.test(linkUrl)) out.link = { label: (q.linkLabel || "").trim().slice(0, 40) || "Open link", url: linkUrl.slice(0, 500) };
      out.showIf = q.showIf || null;
      questions.push(out);
      count += 1;
    });
    if (questions.length) sections.push({ id: s.id, title: (s.title || "").trim().slice(0, 80), questions });
  });
  // Second pass for answer follow-ups: the question they hang off must
  // still exist, be a choice question, and still have that option.
  const byId = {};
  sections.forEach((s) => s.questions.forEach((q) => { byId[q.id] = q; }));
  sections.forEach((s) => s.questions.forEach((q) => {
    const c = q.showIf;
    let ok = false;
    if (c?.kind === "answer") {
      const src = byId[c.questionId];
      ok = !!src && src.id !== q.id && !!src.options?.some((o) => o.id === c.optionId);
    } else if (c?.kind === "role") {
      const keys = (c.roleKeys || []).filter((k) => roleKeys.has(k));
      ok = keys.length > 0;
      if (ok) q.showIf = { kind: "role", roleKeys: keys };
    } else if (c?.kind === "addon") {
      ok = addonIds.has(c.addonId);
    }
    if (!ok) q.showIf = null;
    else if (c.kind === "answer") q.showIf = { kind: "answer", questionId: c.questionId, optionId: c.optionId };
    else if (c.kind === "addon") q.showIf = { kind: "addon", addonId: c.addonId };
  }));
  if (!form?.emergencyContact && !form?.teamAffiliation && sections.length === 0) return null;
  return { emergencyContact: !!form.emergencyContact, teamAffiliation: !!form.teamAffiliation, sections };
}

function RegistrationEditor({ form, onChange, roles, addons }) {
  const inputStyle = { ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash };
  const labelStyle = { ...mono, color: T.ashFaint, letterSpacing: "0.04em" };
  const sections = form.sections;
  const total = sections.reduce((n, s) => n + s.questions.length, 0);
  const setSections = (next) => onChange({ ...form, sections: next });
  const setSection = (si, patch) => setSections(sections.map((s, i) => (i === si ? { ...s, ...patch } : s)));
  const setQ = (si, qi, patch) => setSection(si, { questions: sections[si].questions.map((q, j) => (j === qi ? { ...q, ...patch } : q)) });
  const moveIn = (list, i, d) => {
    const j = i + d;
    if (j < 0 || j >= list.length) return list;
    const next = [...list];
    [next[i], next[j]] = [next[j], next[i]];
    return next;
  };
  const addSection = () => setSections([...sections, { id: newRegId(), title: "", questions: [blankRegQuestion()] }]);
  // Choice questions anywhere on the form can drive a follow-up.
  const choiceQs = [];
  sections.forEach((s) => s.questions.forEach((q) => {
    if (REG_CHOICE_TYPES.has(q.type) && q.label.trim() && q.options.some((o) => o.label.trim())) choiceQs.push(q);
  }));

  const Switch = ({ on, onToggle, title, sub }) => (
    <button onClick={onToggle} className="w-full flex items-start gap-3 p-3 mb-2 text-left" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }} role="switch" aria-checked={on}>
      <span className="flex-shrink-0 mt-0.5" style={{ width: 36, height: 22, borderRadius: 11, background: on ? T.accent : T.line, position: "relative", transition: "background 120ms" }}>
        <span style={{ position: "absolute", top: 3, left: on ? 17 : 3, width: 16, height: 16, borderRadius: 8, background: on ? T.onAccent : T.ashDim, transition: "left 120ms" }} />
      </span>
      <span className="min-w-0">
        <span className="block text-[14px] font-semibold" style={{ ...body, color: T.ash }}>{title}</span>
        <span className="block text-[12px] mt-0.5" style={{ ...body, color: T.ashFaint }}>{sub}</span>
      </span>
    </button>
  );

  const showIfEditor = (si, qi, q) => {
    const c = q.showIf;
    const kind = c?.kind || "always";
    const srcOptions = c?.kind === "answer" ? (choiceQs.find((x) => x.id === c.questionId)?.options || []).filter((o) => o.label.trim()) : [];
    const otherChoiceQs = choiceQs.filter((x) => x.id !== q.id);
    return (
      <div className="mt-2">
        <span className="text-[9px] font-semibold uppercase block mb-1" style={labelStyle}>Show this question</span>
        <select value={kind} onChange={(e) => {
          const k = e.target.value;
          setQ(si, qi, { showIf: k === "always" ? null : k === "answer" ? { kind: "answer", questionId: otherChoiceQs[0]?.id || "", optionId: "" } : k === "role" ? { kind: "role", roleKeys: [] } : { kind: "addon", addonId: addons[0]?.id || "" } });
        }} className="w-full px-2.5 py-2 text-[12px] outline-none" style={inputStyle}>
          <option value="always">Always</option>
          {otherChoiceQs.length > 0 && <option value="answer">Only after a certain answer</option>}
          {roles.length > 0 && <option value="role">Only for certain roles</option>}
          {addons.length > 0 && <option value="addon">Only when an add-on is picked</option>}
        </select>
        {kind === "answer" && (
          <div className="flex gap-2 mt-2">
            <select value={c.questionId} onChange={(e) => setQ(si, qi, { showIf: { kind: "answer", questionId: e.target.value, optionId: "" } })} className="flex-1 min-w-0 px-2.5 py-2 text-[12px] outline-none" style={inputStyle}>
              <option value="">Pick a question…</option>
              {otherChoiceQs.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
            </select>
            <select value={c.optionId} onChange={(e) => setQ(si, qi, { showIf: { ...c, optionId: e.target.value } })} className="flex-1 min-w-0 px-2.5 py-2 text-[12px] outline-none" style={inputStyle}>
              <option value="">is answered…</option>
              {srcOptions.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
            </select>
          </div>
        )}
        {kind === "role" && (
          <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2">
            {roles.map((r) => (
              <label key={r.key} className="flex items-center gap-1.5 text-[12px]" style={{ ...body, color: T.ashDim, minHeight: 32 }}>
                <input type="checkbox" checked={(c.roleKeys || []).includes(r.key)} onChange={(e) => {
                  const keys = new Set(c.roleKeys || []);
                  if (e.target.checked) keys.add(r.key); else keys.delete(r.key);
                  setQ(si, qi, { showIf: { kind: "role", roleKeys: [...keys] } });
                }} />
                {r.label}
              </label>
            ))}
          </div>
        )}
        {kind === "addon" && (
          <select value={c.addonId} onChange={(e) => setQ(si, qi, { showIf: { kind: "addon", addonId: e.target.value } })} className="w-full mt-2 px-2.5 py-2 text-[12px] outline-none" style={inputStyle}>
            {addons.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        )}
      </div>
    );
  };

  return (
    <div>
      <p className="text-[13px] mb-4" style={{ ...body, color: T.ashDim }}>
        Questions every ticket holder answers at checkout. A parent buying 3 tickets fills this in once per player. Answers are deleted 6 months after the event. Name and email are always collected, so you don't need to ask for them.
      </p>

      <div className="text-[10px] font-semibold uppercase mb-2" style={labelStyle}>Built in</div>
      <Switch on={form.emergencyContact} onToggle={() => onChange({ ...form, emergencyContact: !form.emergencyContact })}
        title="Emergency contact" sub="Name, phone number and relationship. Required when on." />
      <Switch on={form.teamAffiliation} onToggle={() => onChange({ ...form, teamAffiliation: !form.teamAffiliation })}
        title="Team or friends to be paired with" sub="Optional free text, e.g. “WhiteHorse”. Shows on your roster so you can group people." />

      <div className="flex items-center justify-between mt-5 mb-2">
        <div className="text-[10px] font-semibold uppercase" style={labelStyle}>Your questions{total ? ` · ${total}` : ""}</div>
        {sections.length < REG_MAX_SECTIONS && (
          <button onClick={addSection} className="text-[12px] font-semibold transition-transform duration-100 active:scale-95" style={{ ...body, color: T.accent, minHeight: 36 }}>+ Add section</button>
        )}
      </div>
      {sections.length === 0 && (
        <p className="text-[12px] mb-3" style={{ ...body, color: T.ashFaint }}>
          No questions yet. Add a section, like “Player info” or “Sniper questions”.
        </p>
      )}

      {sections.map((s, si) => (
        <div key={s.id} className="mb-4 p-3" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
          <div className="flex gap-2 mb-3">
            <input value={s.title} onChange={(e) => setSection(si, { title: e.target.value })} placeholder="Section title (optional)"
              className="flex-1 min-w-0 px-2.5 py-2 text-[14px] font-semibold bg-transparent outline-none" style={inputStyle} />
            <button onClick={() => setSections(moveIn(sections, si, -1))} disabled={si === 0} aria-label="Move section up" className="w-9 h-9 flex-shrink-0 flex items-center justify-center" style={{ background: T.panelAlt, borderRadius: T.rPill, opacity: si === 0 ? 0.35 : 1, color: T.ashDim }}>↑</button>
            <button onClick={() => setSections(moveIn(sections, si, 1))} disabled={si === sections.length - 1} aria-label="Move section down" className="w-9 h-9 flex-shrink-0 flex items-center justify-center" style={{ background: T.panelAlt, borderRadius: T.rPill, opacity: si === sections.length - 1 ? 0.35 : 1, color: T.ashDim }}>↓</button>
            <button onClick={() => setSections(sections.filter((_, i) => i !== si))} aria-label="Delete section" className="w-9 h-9 flex-shrink-0 flex items-center justify-center" style={{ background: T.panelAlt, borderRadius: T.rPill }}>
              <Trash2 size={14} color={T.alert} />
            </button>
          </div>

          {s.questions.map((q, qi) => {
            const isChoice = REG_CHOICE_TYPES.has(q.type);
            return (
              <div key={q.id} className="mb-3 pt-3" style={{ borderTop: `1px solid ${T.line}` }}>
                <div className="flex gap-2 mb-2">
                  <input value={q.label} onChange={(e) => setQ(si, qi, { label: e.target.value })} placeholder={q.type === "agree" ? "e.g. I am 21 or older" : "Question"}
                    className="flex-1 min-w-0 px-2.5 py-2 text-[13px] bg-transparent outline-none" style={inputStyle} />
                  <button onClick={() => setSection(si, { questions: moveIn(s.questions, qi, -1) })} disabled={qi === 0} aria-label="Move question up" className="w-9 h-9 flex-shrink-0 flex items-center justify-center" style={{ background: T.panelAlt, borderRadius: T.rPill, opacity: qi === 0 ? 0.35 : 1, color: T.ashDim }}>↑</button>
                  <button onClick={() => setSection(si, { questions: s.questions.filter((_, j) => j !== qi) })} aria-label="Delete question" className="w-9 h-9 flex-shrink-0 flex items-center justify-center" style={{ background: T.panelAlt, borderRadius: T.rPill }}>
                    <Trash2 size={14} color={T.alert} />
                  </button>
                </div>
                <div className="flex gap-2 mb-2">
                  <select value={q.type} onChange={(e) => {
                    const type = e.target.value;
                    const patch = { type };
                    if (type === "agree") patch.required = true;
                    if (REG_CHOICE_TYPES.has(type) && q.options.length === 0) patch.options = [{ id: newRegId(), label: "" }, { id: newRegId(), label: "" }];
                    setQ(si, qi, patch);
                  }} className="flex-1 min-w-0 px-2.5 py-2 text-[12px] outline-none" style={inputStyle}>
                    {REG_TYPES.map(([t, l]) => <option key={t} value={t}>{l}</option>)}
                  </select>
                  <label className="flex items-center gap-1.5 text-[12px] flex-shrink-0" style={{ ...body, color: q.type === "agree" ? T.ashFaint : T.ashDim }}>
                    <input type="checkbox" checked={q.required} disabled={q.type === "agree"} onChange={(e) => setQ(si, qi, { required: e.target.checked })} />
                    Required
                  </label>
                </div>
                <input value={q.help} onChange={(e) => setQ(si, qi, { help: e.target.value })} placeholder="Help text (optional)"
                  className="w-full px-2.5 py-2 text-[12px] bg-transparent outline-none" style={inputStyle} />
                {q.type === "agree" && (
                  <input value={q.tickLabel} onChange={(e) => setQ(si, qi, { tickLabel: e.target.value.slice(0, 120) })} placeholder="Checkbox text, e.g. I Understand (default: I agree)"
                    className="w-full mt-2 px-2.5 py-2 text-[12px] bg-transparent outline-none" style={inputStyle} />
                )}
                <div className="flex gap-2 mt-2">
                  <input value={q.linkLabel || ""} onChange={(e) => setQ(si, qi, { linkLabel: e.target.value.slice(0, 40) })} placeholder="Link text, e.g. Read the ConOp"
                    className="w-2/5 px-2.5 py-2 text-[12px] bg-transparent outline-none" style={inputStyle} />
                  <input value={q.linkUrl || ""} onChange={(e) => setQ(si, qi, { linkUrl: e.target.value })} placeholder="Link (optional), https://…"
                    className="flex-1 min-w-0 px-2.5 py-2 text-[12px] bg-transparent outline-none" style={{ ...inputStyle, borderColor: q.linkUrl && !/^https?:\/\/\S+$/i.test(q.linkUrl.trim()) ? T.alert : T.line }} />
                </div>
                <label className="flex items-center gap-1.5 mt-2 text-[12px]" style={{ ...body, color: T.ashDim, minHeight: 32 }}>
                  <input type="checkbox" checked={q.guestOnly} onChange={(e) => setQ(si, qi, { guestOnly: e.target.checked })} />
                  Guest checkout only <span style={{ color: T.ashFaint }}>(the app already knows it, like name or email)</span>
                </label>
                {isChoice && (
                  <div className="mt-2">
                    {q.options.map((o, oi) => (
                      <div key={o.id} className="flex gap-2 mb-1.5">
                        <input value={o.label} onChange={(e) => setQ(si, qi, { options: q.options.map((x, k) => (k === oi ? { ...x, label: e.target.value } : x)) })} placeholder={`Option ${oi + 1}`}
                          className="flex-1 min-w-0 px-2.5 py-2 text-[12px] bg-transparent outline-none" style={inputStyle} />
                        <button onClick={() => setQ(si, qi, { options: q.options.filter((_, k) => k !== oi) })} aria-label="Remove option" className="w-8 h-8 flex-shrink-0 flex items-center justify-center" style={{ background: T.panelAlt, borderRadius: T.rPill }}>
                          <X size={13} color={T.ashDim} />
                        </button>
                      </div>
                    ))}
                    {q.options.length < REG_MAX_OPTIONS && (
                      <button onClick={() => setQ(si, qi, { options: [...q.options, { id: newRegId(), label: "" }] })} className="text-[12px] font-semibold" style={{ ...body, color: T.accent, minHeight: 32 }}>+ Add option</button>
                    )}
                  </div>
                )}
                {showIfEditor(si, qi, q)}
              </div>
            );
          })}
          {total < REG_MAX_QUESTIONS && (
            <button onClick={() => setSection(si, { questions: [...s.questions, blankRegQuestion()] })} className="text-[12px] font-semibold transition-transform duration-100 active:scale-95" style={{ ...body, color: T.accent, minHeight: 36 }}>+ Add question</button>
          )}
        </div>
      ))}
    </div>
  );
}

function PackingListEditor({ sections, onChange, ownerUid, savedLists }) {
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [saveName, setSaveName] = useState("");
  const [saveOpen, setSaveOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [pendingUse, setPendingUse] = useState(null); // saved list waiting on "replace?" confirm
  const [manage, setManage] = useState(false);
  const inputStyle = { ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash };
  const itemCount = sections.reduce((n, s) => n + s.items.length, 0);
  const counts = packingCounts(normalizePackingList({ sections }));

  const setSection = (si, patch) => onChange(sections.map((s, i) => (i === si ? { ...s, ...patch } : s)));
  const setItem = (si, ii, patch) => setSection(si, { items: sections[si].items.map((it, j) => (j === ii ? { ...it, ...patch } : it)) });
  const addItem = (si) => setSection(si, { items: [...sections[si].items, { id: newPackingId(), label: "", required: true, qty: "", note: "" }] });
  const removeItem = (si, ii) => setSection(si, { items: sections[si].items.filter((_, j) => j !== ii) });
  const addSection = () => onChange([...sections, { id: newPackingId(), title: "", items: [{ id: newPackingId(), label: "", required: true, qty: "", note: "" }] }]);
  const removeSection = (si) => onChange(sections.filter((_, i) => i !== si));
  const moveSection = (si, d) => {
    const j = si + d;
    if (j < 0 || j >= sections.length) return;
    const next = [...sections];
    [next[si], next[j]] = [next[j], next[si]];
    onChange(next);
  };
  const toRows = (list) => (list?.sections || []).map((s) => ({
    id: newPackingId(), title: s.title || "",
    items: (s.items || []).map((i) => ({ id: newPackingId(), label: i.label || "", required: !!i.required, qty: i.qty || "", note: i.note || "" })),
  }));

  const importPaste = () => {
    const parsed = parsePackingText(pasteText);
    if (!parsed) { setMsg("Nothing to add — put one item per line."); return; }
    onChange([...sections, ...toRows(parsed)]);
    setPasteText("");
    setPasteOpen(false);
    setMsg(`Added ${parsed.sections.reduce((n, s) => n + s.items.length, 0)} items.`);
  };
  const useSaved = (saved) => {
    // Fresh ids: a reused list is a new list for this event.
    onChange(toRows(saved));
    setPendingUse(null);
    setMsg(`Loaded "${saved.name}".`);
  };
  const writeSaved = async (next) => {
    setBusy(true);
    setMsg("");
    try {
      await updateDoc(doc(db, "owners", ownerUid), { savedPackingLists: next });
      return true;
    } catch (err) {
      console.error("save packing list failed:", err);
      setMsg("Couldn't save — try again.");
      return false;
    } finally {
      setBusy(false);
    }
  };
  const saveCurrent = async () => {
    const list = normalizePackingList({ sections });
    const name = saveName.trim().slice(0, 60);
    if (!list || !name) return;
    const others = savedLists.filter((s) => s.name !== name);
    if (others.length >= MAX_SAVED_PACKING_LISTS) { setMsg(`You can keep up to ${MAX_SAVED_PACKING_LISTS} saved lists — delete one first.`); return; }
    const ok = await writeSaved([...others, { id: newPackingId(), name, sections: list.sections, savedAt: new Date().toISOString() }]);
    if (ok) { setSaveOpen(false); setSaveName(""); setMsg(savedLists.some((s) => s.name === name) ? `Updated "${name}".` : `Saved "${name}" for your next event.`); }
  };
  const deleteSaved = async (saved) => {
    const ok = await writeSaved(savedLists.filter((s) => s !== saved));
    if (ok) setMsg(`Deleted "${saved.name}".`);
  };

  return (
    <>
      <p className="text-[12px] mb-4 -mt-2" style={{ ...body, color: T.ashDim }}>
        What every player needs to bring. It's public on the event page, emailed with each booking, and each player ticks it off in the app — one list per person,
        children included. Leave it empty if you don't need one. Edits after people book email them the update.
      </p>

      {savedLists.length > 0 && (
        <>
          <div className="flex items-center justify-between">
            <Eyebrow>Your saved lists</Eyebrow>
            <button onClick={() => setManage((v) => !v)} className="text-[11px] font-semibold mb-2" style={{ ...body, color: T.accent }}>{manage ? "Done" : "Manage"}</button>
          </div>
          <div className="flex flex-wrap gap-2 mb-3">
            {savedLists.map((s, i) => (
              <span key={s.id || i} className="inline-flex items-center gap-1">
                <button
                  onClick={() => (manage ? null : itemCount > 0 ? setPendingUse(s) : useSaved(s))}
                  disabled={busy}
                  className="px-3 py-1.5 text-[12px] font-medium transition-transform duration-100 active:scale-95"
                  style={{ ...body, border: `1px solid ${T.line}`, color: T.ashDim, borderRadius: 999 }}
                >
                  {s.name}
                </button>
                {manage && (
                  <button onClick={() => deleteSaved(s)} disabled={busy} aria-label={`Delete ${s.name}`} className="w-7 h-7 flex items-center justify-center">
                    <Trash2 size={13} color={T.alert} />
                  </button>
                )}
              </span>
            ))}
          </div>
          {pendingUse && (
            <div className="p-3 mb-3 flex items-center justify-between gap-2" style={{ background: T.panelAlt, borderRadius: 6 }}>
              <span className="text-[12px]" style={{ ...body, color: T.ash }}>Replace this event's list with "{pendingUse.name}"?</span>
              <span className="flex gap-2 flex-shrink-0">
                <button onClick={() => setPendingUse(null)} className="text-[12px] font-semibold" style={{ ...body, color: T.ashDim }}>Cancel</button>
                <button onClick={() => useSaved(pendingUse)} className="text-[12px] font-semibold" style={{ ...body, color: T.accent }}>Replace</button>
              </span>
            </div>
          )}
        </>
      )}

      {sections.map((s, si) => (
        <div key={s.id} className="mb-4 p-3" style={{ background: T.panel, border: `1px solid ${T.line}`, borderRadius: T.rCard }}>
          <div className="flex items-center gap-2 mb-2">
            <input
              value={s.title}
              onChange={(e) => setSection(si, { title: e.target.value })}
              placeholder="Section (e.g. Sleep, Hydration) — optional"
              maxLength={PACKING_LIMITS.title}
              className="flex-1 min-w-0 px-3 py-2 text-[13px] font-semibold outline-none"
              style={inputStyle}
            />
            <button onClick={() => moveSection(si, -1)} disabled={si === 0} aria-label="Move section up" className="w-8 h-8 flex items-center justify-center" style={{ opacity: si === 0 ? 0.3 : 1 }}>
              <ChevronLeft size={15} color={T.ashDim} style={{ transform: "rotate(90deg)" }} />
            </button>
            <button onClick={() => moveSection(si, 1)} disabled={si === sections.length - 1} aria-label="Move section down" className="w-8 h-8 flex items-center justify-center" style={{ opacity: si === sections.length - 1 ? 0.3 : 1 }}>
              <ChevronRight size={15} color={T.ashDim} style={{ transform: "rotate(90deg)" }} />
            </button>
            <button onClick={() => removeSection(si)} aria-label="Remove section" className="w-8 h-8 flex items-center justify-center">
              <Trash2 size={14} color={T.alert} />
            </button>
          </div>
          {s.items.map((it, ii) => (
            <div key={it.id} className="py-2" style={{ borderTop: `1px solid ${T.line}` }}>
              <div className="flex items-center gap-2">
                <input
                  value={it.label}
                  onChange={(e) => setItem(si, ii, { label: e.target.value })}
                  placeholder="Item (e.g. Spare socks)"
                  maxLength={PACKING_LIMITS.label}
                  className="flex-1 min-w-0 px-3 py-2 text-[13px] outline-none"
                  style={inputStyle}
                />
                <button
                  onClick={() => setItem(si, ii, { required: !it.required })}
                  className="px-2.5 py-1.5 text-[10px] font-semibold uppercase flex-shrink-0"
                  style={{ ...mono, letterSpacing: "0.04em", borderRadius: 999, border: `1px solid ${it.required ? T.accent : T.line}`, color: it.required ? T.accent : T.ashFaint, minWidth: 82 }}
                >
                  {it.required ? "Required" : "Optional"}
                </button>
                <button onClick={() => removeItem(si, ii)} aria-label="Remove item" className="w-8 h-8 flex items-center justify-center flex-shrink-0">
                  <X size={14} color={T.ashDim} />
                </button>
              </div>
              <div className="flex gap-2 mt-1.5">
                <input value={it.qty} onChange={(e) => setItem(si, ii, { qty: e.target.value })} placeholder="Qty (e.g. 2 pairs)" maxLength={PACKING_LIMITS.qty}
                  className="min-w-0 px-3 py-1.5 text-[12px] outline-none" style={{ ...inputStyle, width: "34%" }} />
                <input value={it.note} onChange={(e) => setItem(si, ii, { note: e.target.value })} placeholder="Note (optional)" maxLength={PACKING_LIMITS.note}
                  className="flex-1 min-w-0 px-3 py-1.5 text-[12px] outline-none" style={inputStyle} />
              </div>
            </div>
          ))}
          <button onClick={() => addItem(si)} className="mt-1 text-[12px] font-semibold flex items-center gap-1" style={{ ...body, color: T.accent }}>
            <Plus size={13} /> Add item
          </button>
        </div>
      ))}

      <div className="flex flex-wrap gap-2 mb-3">
        <button onClick={addSection} className="px-3 py-2 text-[12px] font-semibold flex items-center gap-1" style={{ ...body, border: `1px solid ${T.line}`, borderRadius: 999, color: T.ash }}>
          <Plus size={13} /> {sections.length ? "Add section" : "Start a list"}
        </button>
        <button onClick={() => setPasteOpen((v) => !v)} className="px-3 py-2 text-[12px] font-semibold" style={{ ...body, border: `1px solid ${T.line}`, borderRadius: 999, color: T.ash }}>
          Paste a list
        </button>
        {itemCount > 0 && (
          <button onClick={() => setSaveOpen((v) => !v)} className="px-3 py-2 text-[12px] font-semibold" style={{ ...body, border: `1px solid ${T.line}`, borderRadius: 999, color: T.ash }}>
            Save for reuse
          </button>
        )}
      </div>

      {pasteOpen && (
        <div className="mb-3">
          <TextField
            value={pasteText}
            onChange={setPasteText}
            rows={7}
            placeholder={"One item per line. A line ending in \":\" starts a section. End an item with * for required.\n\nSleep:\nSleeping bag *\nPillow\n\nHydration:\n3L water *"}
          />
          <button onClick={importPaste} className="px-4 py-2 text-[12px] font-semibold -mt-1" style={{ ...body, background: T.accent, color: T.onAccent, borderRadius: 999 }}>
            Add these items
          </button>
        </div>
      )}

      {saveOpen && (
        <div className="mb-3">
          <TextField label="Name this list" value={saveName} onChange={setSaveName} placeholder="e.g. 48-hour milsim kit" />
          <p className="text-[11px] -mt-2 mb-2" style={{ ...body, color: T.ashFaint }}>Saved to your organizer account. Using the same name updates that saved list.</p>
          <button onClick={saveCurrent} disabled={busy || !saveName.trim()} className="px-4 py-2 text-[12px] font-semibold" style={{ ...body, background: T.accent, color: T.onAccent, borderRadius: 999, opacity: busy || !saveName.trim() ? 0.5 : 1 }}>
            {busy ? "Saving…" : "Save list"}
          </button>
        </div>
      )}

      {msg && <p className="text-[12px] mb-3" style={{ ...body, color: T.ashDim }}>{msg}</p>}
      {itemCount > 0 && (
        <p className="text-[11px] mb-4" style={{ ...body, color: T.ashFaint }}>{counts.required} required · {counts.optional} optional</p>
      )}
    </>
  );
}

/* ---------- Venue approval status (2026-11-28) ---------- */
// On a Major's overview: where its venue approval stands. When the venue
// suggested changes, the organizer can accept them (the event takes the
// venue's dates/times/capacity and goes live) or edit and send it again.
const fmtVenueDate = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(d || "") ? new Date(`${d}T00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) : "");
function venueTermsLine(t) {
  if (!t) return "";
  const dates = t.endDate ? `${fmtVenueDate(t.date)} – ${fmtVenueDate(t.endDate)}` : fmtVenueDate(t.date);
  const times = t.startTime ? (t.endTime ? `${formatTimeStr(t.startTime)} – ${formatTimeStr(t.endTime)}` : `starts ${formatTimeStr(t.startTime)}`) : "";
  const checkIn = { venue: "venue checks in", both: "both check in" }[t.checkInBy] || "you check in";
  return [dates, times, t.maxCapacity ? `up to ${t.maxCapacity} players` : "no player cap", checkIn].filter(Boolean).join(" · ");
}
function VenueStatusCard({ ev, onEdit }) {
  const vr = ev.venueRequest;
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  if (!vr || !ev.isMajor) return null;
  const venue = vr.fieldName || "The venue";
  const lastVenueNote = [...(vr.history || [])].reverse().find((h) => h.by === "venue" && h.note)?.note || "";
  const accept = async () => {
    setBusy(true);
    setMsg("");
    try {
      await httpsCallable(functions, "acceptVenueCounter")({ eventId: ev.id });
      setMsg("Accepted. The event is live with their dates, times and capacity.");
    } catch (err) {
      setMsg(err?.message || "Couldn't accept — try again.");
    } finally {
      setBusy(false);
    }
  };
  const tone = vr.status === "declined" ? T.alert : vr.status === "approved" ? T.good : T.accent;
  return (
    <div className="p-3 mt-1 mb-2" style={{ background: T.panel, border: `1px solid ${tone}`, borderRadius: T.rCard }}>
      <div className="text-[13px] font-semibold" style={{ ...body, color: T.ash }}>
        {vr.status === "pending" && `Waiting on ${venue} to approve`}
        {vr.status === "countered" && `${venue} suggested changes`}
        {vr.status === "declined" && `${venue} declined`}
        {vr.status === "approved" && `Approved by ${venue}`}
      </div>
      <div className="text-[12px] mt-1" style={{ ...body, color: T.ashDim }}>
        {vr.status === "pending" && `Players can't see it yet. You proposed ${venueTermsLine(vr.terms)}.`}
        {vr.status === "countered" && <>You proposed {venueTermsLine(vr.terms)}. They suggest <b style={{ color: T.ash }}>{venueTermsLine(vr.counter)}</b>.</>}
        {vr.status === "declined" && "It stays unpublished. Change it and publish again to send a new request, or pick a different venue."}
        {vr.status === "approved" && `Its dates, times, capacity, venue and check-in are locked while it's live.${ev.checkInBy === "venue" ? ` ${venue} checks players in; your roster is read-only.` : ev.checkInBy === "both" ? ` You and ${venue} can both check players in.` : ""}`}
      </div>
      {lastVenueNote && vr.status !== "approved" && (
        <div className="text-[12px] mt-2 p-2" style={{ ...body, color: T.ash, background: T.panelAlt, borderRadius: T.rTight, whiteSpace: "pre-wrap" }}>
          <b>{venue}:</b> {lastVenueNote}
        </div>
      )}
      {vr.status === "countered" && !msg && (
        <div className="flex gap-2 mt-3">
          <button onClick={accept} disabled={busy} className="flex-1 text-[13px] font-semibold" style={{ ...body, minHeight: 44, borderRadius: 12, background: T.accent, color: T.onAccent, opacity: busy ? 0.5 : 1 }}>{busy ? "…" : "Accept & publish"}</button>
          <button onClick={onEdit} disabled={busy} className="flex-1 text-[13px] font-semibold" style={{ ...body, minHeight: 44, borderRadius: 12, border: `1px solid ${T.line}`, color: T.ash }}>Edit & resend</button>
        </div>
      )}
      {msg && <p className="text-[12px] mt-2" style={{ ...body, color: msg.startsWith("Accepted") ? T.good : T.alert }}>{msg}</p>}
    </div>
  );
}

/* ---------- Roster (real waiver signatures) ---------- */
/* ---------- Check-in scanner ---------- */
const LOADING_KEYFRAMES = `
@keyframes atlasLoaderLegs {
  0% { stroke-dashoffset: 66; animation-timing-function: cubic-bezier(.55,0,1,1); }
  36% { stroke-dashoffset: 0; }
  74% { stroke-dashoffset: 0; animation-timing-function: cubic-bezier(.55,0,1,1); }
  90%, 100% { stroke-dashoffset: -66; }
}
@keyframes atlasLoaderSwoop {
  0%, 36% { stroke-dashoffset: 34; animation-timing-function: cubic-bezier(0,0,.45,1); }
  55%, 90% { stroke-dashoffset: 0; animation-timing-function: cubic-bezier(0,0,.45,1); }
  100% { stroke-dashoffset: -34; }
}
.atlasLoaderLegs { stroke-dasharray: 66 200; animation: atlasLoaderLegs 2.2s infinite; }
.atlasLoaderSwoop { stroke-dasharray: 34 200; animation: atlasLoaderSwoop 2.2s infinite; }
@media (prefers-reduced-motion: reduce) {
  .atlasLoaderLegs, .atlasLoaderSwoop { animation: none; stroke-dashoffset: 0; }
}
`;

// Loader mark: the Atlas "A" traced in stroke order -- up the right leg,
// over the apex, down the left leg, then out along the swoop -- then erased
// in the same direction, over a faint ghost of the full mark. A_MARK_D is
// the white-fill letterform traced from public/logo.jpg (1024px space).
// The swoop crosses the right leg, so it gets its own mask: the legs pass
// blacks out a band around the swoop, and the swoop pass is confined to
// that band, so the swoop never lights up early during the legs pass.
// pathLength 66/34 are proportional to the real lengths of the two strokes
// so the draw speed stays even across the hand-off.
const A_MARK_D = "M783.3 782.6C813.5 782.4 813.9 782.4 814.0 778.1C814.0 776.0 801.6 750.0 796.9 742.3C794.7 738.7 791.1 731.9 789.0 727.3C786.8 722.6 782.8 714.9 780.1 710.1C777.3 705.4 773.5 697.2 771.5 692.0C769.5 686.8 765.9 679.3 763.5 675.4C761.1 671.5 757.8 665.4 756.2 661.9C754.6 658.4 751.0 651.7 748.2 647.1C745.4 642.6 741.5 634.6 739.5 629.6C737.5 624.5 732.8 615.0 729.0 608.5C725.2 601.9 720.2 592.3 717.9 587.0C704.2 555.7 697.8 550.5 683.4 559.2C679.6 561.5 670.9 565.9 664.0 569.0C657.1 572.1 647.7 577.0 643.1 579.9C638.5 582.8 629.7 587.6 623.6 590.5C607.3 598.3 606.1 600.6 611.8 613.6C613.4 617.4 616.3 624.1 618.1 628.5C619.9 632.9 623.5 640.2 626.2 644.6C628.8 649.1 634.2 659.7 638.1 668.1C642.1 676.6 647.5 687.3 650.1 692.0C652.7 696.7 656.5 705.0 658.4 710.5C660.4 715.9 663.5 722.9 665.3 726.0C667.2 729.0 672.4 739.1 676.9 748.5C694.7 785.4 693.0 784.4 736.5 783.3C746.4 783.0 767.5 782.7 783.3 782.6Z M227.5 781.8C279.4 781.7 278.9 781.7 283.6 775.4C285.2 773.2 290.4 767.5 295.2 762.7C300.1 757.9 305.8 751.5 308.0 748.5C310.2 745.6 314.6 741.1 317.9 738.6C321.2 736.1 327.2 730.1 331.2 725.3C335.2 720.5 342.0 713.9 346.3 710.6C350.5 707.2 358.8 700.7 364.6 696.0C379.0 684.5 390.0 676.7 405.4 666.8C412.6 662.3 421.6 656.0 425.5 652.9C429.4 649.8 437.3 644.9 443.2 642.0C449.0 639.2 456.8 634.4 460.4 631.4C464.0 628.4 470.9 624.0 475.7 621.7C483.7 617.8 498.8 609.6 524.0 595.5C529.2 592.5 544.1 585.1 557.0 579.0C569.9 572.8 581.0 567.4 581.7 566.8C583.7 565.2 607.1 553.9 613.4 551.6C616.8 550.3 626.9 545.6 636.0 541.0C645.0 536.5 656.3 531.3 661.0 529.5C665.7 527.7 674.5 523.8 680.5 520.7C686.6 517.7 694.6 514.1 698.5 512.7C702.4 511.3 707.7 509.2 710.3 508.1C713.0 507.0 718.7 505.1 723.2 504.0C736.5 500.7 752.6 491.4 750.6 488.2C748.8 485.3 723.4 489.0 712.5 493.8C708.6 495.5 702.6 497.4 699.0 498.0C695.4 498.6 688.4 500.5 683.5 502.1C678.5 503.7 669.7 505.9 664.0 507.0C658.3 508.2 649.7 510.7 644.8 512.6C640.0 514.5 635.5 516.0 634.9 516.0C633.1 516.0 579.0 534.1 546.5 545.5C537.7 548.6 526.0 552.6 520.5 554.4C505.3 559.4 489.2 566.6 451.0 585.3C436.4 592.4 421.7 599.2 418.3 600.5C414.9 601.7 407.8 605.5 402.6 608.9C373.7 627.6 357.1 620.5 373.6 596.5C379.1 588.4 382.3 582.1 386.6 570.7C388.5 565.7 397.0 547.6 405.4 530.5C413.9 513.5 424.4 491.2 428.9 481.0C433.4 470.8 439.6 457.4 442.7 451.2C445.7 444.9 451.1 433.9 454.6 426.7C458.1 419.4 462.8 410.4 465.0 406.5C467.2 402.6 470.2 396.4 471.6 392.5C473.1 388.6 476.5 380.5 479.1 374.3C481.8 368.2 484.0 362.5 484.0 361.8C484.0 347.2 499.4 350.6 504.6 366.3C506.0 370.8 509.2 377.7 511.6 381.6C514.0 385.4 516.3 389.8 516.9 391.2C519.5 398.2 544.6 452.4 555.5 474.5C566.5 497.0 569.0 498.4 587.0 491.9C601.5 486.7 617.0 482.1 628.5 479.4C656.8 472.8 660.8 467.8 651.4 451.5C642.4 435.9 640.1 431.4 637.5 424.6C636.1 420.7 631.8 412.4 628.0 406.1C624.2 399.7 618.1 388.0 614.4 380.0C610.7 372.0 605.8 362.6 603.5 359.0C598.2 350.8 597.2 349.0 595.0 342.6C594.1 339.8 591.5 334.6 589.3 331.0C587.1 327.4 583.6 320.4 581.4 315.5C579.2 310.5 575.5 303.7 573.1 300.2C570.8 296.7 566.7 289.1 564.1 283.2C561.5 277.3 556.9 268.8 553.9 264.3C550.9 259.8 547.3 253.9 545.8 251.1C539.8 240.1 528.3 238.2 472.5 239.5C432.7 240.4 431.2 240.8 425.3 252.5C423.9 255.2 419.8 262.4 416.2 268.3C412.7 274.2 407.6 284.1 405.0 290.3C402.4 296.5 396.3 308.9 391.5 318.0C386.8 327.1 381.5 337.6 379.9 341.5C378.2 345.4 375.2 351.4 373.1 355.0C371.0 358.6 366.9 366.7 364.1 373.0C361.3 379.3 355.6 390.7 351.5 398.2C347.4 405.8 344.0 412.2 344.0 412.5C344.0 414.3 334.2 435.3 330.4 441.5C327.9 445.7 323.6 454.1 321.0 460.1C318.3 466.1 314.3 474.5 311.9 478.7C306.7 488.2 305.2 491.3 295.6 511.0C291.4 519.5 286.1 530.1 283.7 534.5C281.4 538.9 277.5 547.0 275.1 552.5C272.6 558.0 268.0 567.1 264.8 572.7C261.6 578.2 257.8 586.2 256.4 590.3C255.0 594.4 252.3 600.4 250.3 603.7C248.3 606.9 244.5 614.4 241.9 620.4C239.2 626.4 235.3 634.0 233.1 637.4C230.9 640.7 227.7 647.1 226.0 651.5C221.9 662.1 209.0 688.7 190.6 724.5C185.5 734.4 177.9 749.2 173.7 757.4C163.1 777.9 164.3 784.7 178.0 782.4C179.4 782.1 201.7 781.9 227.5 781.8Z";
const A_LEGS_D = "M753 800 L514 250 L468 250 L216 800";
const A_SWOOP_D = "M240 800 C370 640 560 540 806 474";

function AtlasALoader({ color, size = 56 }) {
  const m = { maskUnits: "userSpaceOnUse", x: 0, y: 0, width: 1024, height: 1024 };
  return (
    <svg width={size} height={size} viewBox="140 215 700 600" role="img" aria-label="Loading">
      <defs>
        <mask id="atlasLoaderLegsMask" {...m}>
          <path d={A_LEGS_D} pathLength="66" className="atlasLoaderLegs" fill="none" stroke="#fff" strokeWidth="178" strokeLinecap="round" strokeLinejoin="round" />
          <path d={A_SWOOP_D} fill="none" stroke="#000" strokeWidth="86" strokeLinecap="round" />
        </mask>
        <mask id="atlasLoaderSwoopZone" {...m}>
          <path d={A_SWOOP_D} fill="none" stroke="#fff" strokeWidth="96" strokeLinecap="round" />
        </mask>
        <mask id="atlasLoaderSwoopMask" {...m}>
          <path d={A_SWOOP_D} pathLength="34" className="atlasLoaderSwoop" fill="none" stroke="#fff" strokeWidth="120" strokeLinecap="round" />
        </mask>
      </defs>
      <path d={A_MARK_D} fill={color} fillRule="evenodd" opacity="0.14" />
      <g fill={color}>
        <g mask="url(#atlasLoaderLegsMask)"><path d={A_MARK_D} fillRule="evenodd" /></g>
        <g mask="url(#atlasLoaderSwoopZone)"><g mask="url(#atlasLoaderSwoopMask)"><path d={A_MARK_D} fillRule="evenodd" /></g></g>
      </g>
    </svg>
  );
}

// Ported from atlas-players-app's identical LoadingScreen after a real
// 2026-09-20 report there: a player got stuck on this screen forever with
// no crash, no error, just an auth/profile subscription that apparently
// never fired on their device. Whatever the underlying cause, a silent
// infinite wait with no recovery path is the real bug — this adds the
// same timeout so a stuck owner isn't left staring at three dots with no
// way out, regardless of what caused the hang.
function LoadingScreen() {
  const [showRetry, setShowRetry] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setShowRetry(true), 8000);
    return () => clearTimeout(t);
  }, []);

  return (
    <div className="h-screen flex flex-col items-center justify-center gap-5 px-8" style={{ ...flatBg }}>
      <style>{FONTS}</style>
      <style>{LOADING_KEYFRAMES}</style>
      <AtlasALoader color={T.accent} />
      {showRetry && (
        <div className="flex flex-col items-center gap-3 text-center">
          <p className="text-[13px] leading-relaxed" style={{ ...body, color: T.ashDim }}>
            This is taking longer than expected.
          </p>
          <button
            onClick={() => window.location.reload()}
            className="px-5 py-2.5 text-[13px] font-semibold transition-transform duration-100 active:scale-95"
            style={{ ...display, background: T.panel, color: T.ash, borderRadius: T.rPill, border: `1px solid ${T.line}` }}
          >
            Retry
          </button>
        </div>
      )}
    </div>
  );
}

// `kind` picks the agreement set: "field" (field owners, the original text)
// or "organizer" (event organizers, DRAFT). App() passes a `key` per kind so
// the tab/checkbox state resets if both are ever needed back to back.
// Two modes. A new account reads the documents and ticks the box. An account
// that accepted an earlier version (updated, 2027 terms) sees a short "what
// changed" list, can open any full document, and agrees with one tap: the
// button's own words say that tapping it agrees, so there's no separate box.
function LegalAgreementScreen({ onAccept, kind = "field", staffFieldNames = [], updated = false }) {
  const isStaffKind = kind === "staff";
  const showUpdate = updated && !isStaffKind;
  const [tab, setTab] = useState(isStaffKind ? "staff" : showUpdate ? null : "terms");
  const [checked, setChecked] = useState(showUpdate);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const isOrganizerKind = kind === "organizer";
  // Field Staff Logins (2026-10-27): staff accept one short agreement about
  // player data instead of the owner's three documents.
  const TABS = isStaffKind
    ? [{ key: "staff", label: "Staff Agreement", text: staffAgreementText(staffFieldNames) }]
    : [
        { key: "terms", label: "Terms of Use", text: isOrganizerKind ? ORGANIZER_TERMS_OF_USE : TERMS_OF_USE },
        { key: "privacy", label: "Privacy Policy", text: isOrganizerKind ? ORGANIZER_PRIVACY_POLICY : PRIVACY_POLICY },
        { key: "eula", label: "EULA", text: isOrganizerKind ? ORGANIZER_EULA : EULA },
      ];
  const activeText = TABS.find((t) => t.key === tab)?.text || "";
  const changes = isOrganizerKind ? ORGANIZER_TERMS_CHANGES_2027 : TERMS_CHANGES_2027;

  const handleAccept = async () => {
    setSaving(true);
    setError("");
    try {
      await onAccept();
    } catch (err) {
      console.error("accept terms failed:", err);
      setError("We couldn't save your agreement. Check your connection and try again. If it keeps happening, contact support.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="h-screen flex flex-col" style={{ ...flatBg }}>
      <style>{FONTS}</style>
      <div className="px-6 pt-8 pb-3">
        <h1 className="text-[18px] font-semibold mb-1" style={{ ...display, color: T.ash }}>{showUpdate ? "Terms updated for 2027" : "Before you continue"}</h1>
        <p className="text-[12px]" style={{ ...body, color: T.ashDim }}>{showUpdate ? "Here's what changed. Your account, events and payouts stay as they are." : "Please read and agree to the following."}</p>
      </div>
      {(() => {
        const tabRow = (
          <div className="flex gap-1" style={{ borderBottom: `1px solid ${T.line}` }}>
            {TABS.map((t) => (
              <button
                key={t.key}
                onClick={() => setTab(showUpdate && tab === t.key ? null : t.key)}
                className="px-2 py-2 text-[12px] font-semibold transition-transform duration-100 active:scale-95"
                style={{ ...body, color: tab === t.key ? T.ash : T.ashFaint, borderBottom: tab === t.key ? `2px solid ${T.ash}` : "2px solid transparent" }}
              >
                {t.label}
              </button>
            ))}
          </div>
        );
        const docText = <p className="text-[12px] whitespace-pre-wrap" style={{ ...body, color: T.ashDim, lineHeight: 1.6 }}>{activeText}</p>;
        if (!showUpdate) {
          return (
            <>
              <div className="px-6">{tabRow}</div>
              <div className="flex-1 min-h-0 overflow-y-auto px-6 py-4">{docText}</div>
            </>
          );
        }
        // Updated: everything scrolls together, so a small phone still
        // reaches the full text under the summary.
        return (
          <div className="flex-1 min-h-0 overflow-y-auto px-6 pb-4">
            <ul className="flex flex-col gap-2">
              {changes.map((line) => (
                <li key={line} className="flex gap-2 text-[13px]" style={{ ...body, color: T.ash, lineHeight: 1.45 }}>
                  <span style={{ color: T.accent }}>•</span>
                  <span>{line}</span>
                </li>
              ))}
            </ul>
            <p className="text-[12px] mt-4 mb-1" style={{ ...body, color: T.ashFaint }}>Read the full text:</p>
            {tabRow}
            {tab && <div className="pt-3">{docText}</div>}
          </div>
        );
      })()}
      <div className="px-6 pt-3 pb-6" style={{ borderTop: `1px solid ${T.line}`, background: T.void }}>
        {showUpdate ? (
          <p className="text-[12px] mb-3 text-center" style={{ ...body, color: T.ashDim }}>By tapping Agree &amp; Continue, you agree to the updated Terms of Use, Privacy Policy and EULA.</p>
        ) : (
        <button onClick={() => setChecked(!checked)} className="w-full flex items-center gap-2 mb-3 text-left transition-transform duration-100 active:scale-[0.98]">
          <div className="w-5 h-5 flex-shrink-0 flex items-center justify-center" style={{ border: `1.5px solid ${checked ? T.accent : T.ashFaint}`, background: checked ? T.accent : "transparent", borderRadius: 4 }}>
            {checked && <Check size={13} color={T.onAccent} strokeWidth={3} />}
          </div>
          <span className="text-[12px]" style={{ ...body, color: T.ashDim }}>{isStaffKind ? "I've read and agree to the Atlas Staff Agreement." : "I've read and agree to the Terms of Use, Privacy Policy, and EULA."}</span>
        </button>
        )}
        {error && <p className="text-[12px] mb-2 text-center" style={{ ...body, color: T.alert }}>{error}</p>}
        <button
          onClick={handleAccept}
          disabled={!checked || saving}
          className="w-full py-3.5 font-semibold text-[14px] transition-transform duration-100 active:scale-[0.98]"
          style={{ ...display, background: T.ash, color: T.onAsh, borderRadius: T.rPill, boxShadow: T.shadowMd, opacity: !checked || saving ? 0.5 : 1 }}
        >
          {saving ? "Continuing…" : "Agree & Continue"}
        </button>
      </div>
    </div>
  );
}

// One-time "what do you do?" screen for accounts that haven't said yet (new
// signups, or an owner account with no field). Multi-select: a field owner
// who also runs events elsewhere picks both. Purely tailors the app — the
// server never reads this for permissions or fees — and it can be changed
// any time under Settings > Account Type.
// Stable empty list for the Atlas Major app's "no fields here" view, so hooks
// that depend on the field list don't see a new array every render.
const NO_FIELDS = [];

// Atlas Major first run: confirms the account is used as an event organizer.
// Same owners/{uid} account as the Atlas Owners app, so a field owner who
// signs in here keeps their field there and adds the organizer role.
function MajorOptInScreen({ email, onContinue, onLogout, initialCompanyName = "", alreadyOrganizer = false }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [companyName, setCompanyName] = useState(initialCompanyName);
  const handleContinue = async () => {
    if (!companyName.trim()) { setError("Enter your event company's name."); return; }
    setSaving(true);
    setError("");
    try {
      await onContinue(companyName.trim());
    } catch (err) {
      console.error("setAccountRoles failed:", err);
      setError("Couldn't save that. Try again.");
      setSaving(false);
    }
  };
  return (
    <div className="h-screen flex flex-col px-6 overflow-y-auto" style={{ ...flatBg }}>
      <style>{FONTS}</style>
      <div className="pt-10 pb-4">
        <h1 className="text-[20px] font-semibold mb-1" style={{ ...display, color: T.ash }}>{alreadyOrganizer ? "Your event company" : "Welcome to Atlas Major"}</h1>
        <p className="text-[13px] mb-3" style={{ ...body, color: T.ashDim }}>
          Atlas Major is for event organizers. Create your events, set the venue for each one, sell tickets and get paid through Stripe, then check players in on game day.
        </p>
        <p className="text-[12px]" style={{ ...body, color: T.ashFaint }}>
          Signed in as {email}. If you also run a field, it stays in the Atlas Owners app with the same login.
        </p>
      </div>
      <TextField label="Event Company Name" value={companyName} onChange={setCompanyName} placeholder="e.g. Screaming Wombats" />
      <p className="text-[10px] -mt-2 mb-4" style={{ ...body, color: T.ashFaint }}>Shown to players as the organizer of your events. You can change it per event, or later in Settings.</p>
      {error && <p className="text-[12px] mb-3" style={{ ...body, color: T.alert }}>{error}</p>}
      <PrimaryButton onClick={handleContinue} disabled={saving}>{saving ? "Saving…" : alreadyOrganizer ? "Save" : "Continue as an organizer"}</PrimaryButton>
      <button onClick={onLogout} className="text-center text-[12px] mt-4 pb-8" style={{ ...body, color: T.ashFaint }}>Sign out</button>
    </div>
  );
}

function RoleSelectionScreen({ onSave, onLogout }) {
  const [fieldOwner, setFieldOwner] = useState(false);
  const [organizer, setOrganizer] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const options = [
    {
      key: "fieldOwner",
      on: fieldOwner,
      toggle: () => setFieldOwner(!fieldOwner),
      title: "I own or manage a field",
      body: "Claim your field, manage its page, and run events there.",
    },
    {
      key: "organizer",
      on: organizer,
      toggle: () => setOrganizer(!organizer),
      title: "I organize events",
      body: "Run events at fields or sites you don't own. You add the venue details on each event.",
    },
  ];

  const handleContinue = async () => {
    setSaving(true);
    setError("");
    try {
      await onSave({ fieldOwner, organizer });
    } catch (err) {
      console.error("setAccountRoles failed:", err);
      setError("Couldn't save that — try again.");
      setSaving(false);
    }
  };

  return (
    <div className="h-screen flex flex-col px-6 overflow-y-auto" style={{ ...flatBg }}>
      <style>{FONTS}</style>
      <div className="pt-10 pb-4">
        <h1 className="text-[20px] font-semibold mb-1" style={{ ...display, color: T.ash }}>What brings you to Atlas?</h1>
        <p className="text-[13px]" style={{ ...body, color: T.ashDim }}>
          Pick everything that fits — we'll set the app up around it. You can change this later in Settings.
        </p>
      </div>
      <div className="flex flex-col gap-3 mb-4">
        {options.map((o) => (
          <button
            key={o.key}
            onClick={o.toggle}
            className="w-full p-4 flex items-start gap-3 text-left transition-transform duration-100 active:scale-[0.98]"
            style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd, outline: o.on ? `2px solid ${T.accent}` : "2px solid transparent", outlineOffset: -2 }}
          >
            <div className="w-5 h-5 mt-0.5 flex-shrink-0 flex items-center justify-center" style={{ border: `1.5px solid ${o.on ? T.accent : T.line}`, background: o.on ? T.accent : "transparent", borderRadius: 4 }}>
              {o.on && <Check size={13} color={T.onAccent} strokeWidth={3} />}
            </div>
            <div>
              <div className="text-[14px] font-semibold" style={{ ...display, color: T.ash }}>{o.title}</div>
              <div className="text-[12px]" style={{ ...body, color: T.ashDim }}>{o.body}</div>
            </div>
          </button>
        ))}
      </div>
      {error && <p className="text-[12px] mb-3" style={{ ...body, color: T.alert }}>{error}</p>}
      <PrimaryButton onClick={handleContinue} disabled={saving || (!fieldOwner && !organizer)}>{saving ? "Saving…" : "Continue"}</PrimaryButton>
      <button onClick={onLogout} className="text-center text-[12px] mt-4 pb-8" style={{ ...body, color: T.ashFaint }}>Sign out</button>
    </div>
  );
}

// Venue state picker for Atlas Major events. Stored as the 2-letter code
// (venueState); the player app maps it back to a full name for its state
// selector (eventStateName in atlas-players-app).
const US_STATES = {
  AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California",
  CO: "Colorado", CT: "Connecticut", DE: "Delaware", FL: "Florida", GA: "Georgia",
  HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa",
  KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland",
  MA: "Massachusetts", MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri",
  MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey",
  NM: "New Mexico", NY: "New York", NC: "North Carolina", ND: "North Dakota", OH: "Ohio",
  OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina",
  SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont",
  VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming",
};

// Copies an Atlas field's details into venue-form values. A field stores
// city as "City, ST" (or occasionally just a state name); older scraped
// addresses can already include city/state — that's fine, the player app
// avoids repeating them. Returns a SNAPSHOT: no link to the field is kept.
function venueFromField(f) {
  let city = "";
  let state = "";
  const raw = (f.city || "").trim();
  const m = raw.match(/^(.*?),\s*([A-Z]{2})\s*$/);
  if (m) {
    city = m[1].trim();
    state = US_STATES[m[2]] ? m[2] : "";
  } else {
    const code = Object.keys(US_STATES).find((k) => US_STATES[k] === raw);
    if (code) state = code;
    else city = raw;
  }
  return {
    venueName: f.name || "",
    address: f.address || "",
    venueCity: city,
    venueState: state,
    lat: typeof f.lat === "number" ? f.lat : null,
    lng: typeof f.lng === "number" ? f.lng : null,
  };
}

// Generated tones, not an audio file — no asset to bundle or host, and it
// works identically everywhere. Three cues (2026-10-25, owner request):
//   "success" — one clean 880 Hz tone (unchanged; owners like it)
//   "error"   — two harsh square-wave buzzes. Was two 220 Hz sine beeps,
//               which phone speakers barely reproduce — likely why owners
//               didn't notice an error sound existed.
//   "already" — a neutral "bonk" (triangle, quick pitch drop): gets
//               attention without sounding like a failure.
// Legacy booleans still work: true = success, false = error.
function playFeedbackSound(kind) {
  const cue = kind === true ? "success" : kind === false ? "error" : kind;
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const beep = (freq, startTime, duration, type = "sine", peak = 0.3, endFreq = null) => {
      const oscillator = ctx.createOscillator();
      const gainNode = ctx.createGain();
      oscillator.connect(gainNode);
      gainNode.connect(ctx.destination);
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(freq, startTime);
      if (endFreq) oscillator.frequency.exponentialRampToValueAtTime(endFreq, startTime + duration);
      gainNode.gain.setValueAtTime(0.001, startTime);
      gainNode.gain.exponentialRampToValueAtTime(peak, startTime + 0.01);
      gainNode.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
      oscillator.start(startTime);
      oscillator.stop(startTime + duration);
    };
    if (cue === "success") {
      beep(880, ctx.currentTime, 0.18);
    } else if (cue === "already") {
      beep(520, ctx.currentTime, 0.22, "triangle", 0.45, 260);
    } else {
      beep(330, ctx.currentTime, 0.14, "square", 0.16);
      beep(330, ctx.currentTime + 0.2, 0.14, "square", 0.16);
    }
  } catch (err) {
    // Audio unavailable for some reason — visual feedback still carries
    // the message, so this never blocks the actual check-in.
  }
}

// Check-in responsibility (2026-11-28): when the venue checks players in, the
// organizer's scanner explains that instead of opening the camera.
function CheckInScreen({ event, onBack }) {
  if (event?.isMajor && event.checkInBy === "venue") {
    return (
      <div className="h-full p-5" style={flatBg}>
        <button onClick={onBack} className="flex items-center gap-1 text-[13px] font-semibold mb-6" style={{ ...body, color: T.accent }}>
          <ChevronLeft size={16} /> Back
        </button>
        <div className="text-[26px] font-bold uppercase leading-tight mb-2" style={{ ...cond, color: T.ash }}>The venue checks players in</div>
        <p className="text-[14px]" style={{ ...body, color: T.ashDim }}>
          You agreed that {event.venueRequest?.fieldName || "the venue"} checks players in at {event.title || "this event"}. Your roster is read-only.
        </p>
      </div>
    );
  }
  return <CheckInScannerScreen event={event} onBack={onBack} />;
}

function CheckInScannerScreen({ event, onBack }) {
  const containerRef = useRef(null);
  const scannerRef = useRef(null);
  const [status, setStatus] = useState(null); // { ok, message, lines? } — lines = the party's children, shown under the message
  const [flash, setFlash] = useState(null); // "good" | "alert" — brief full-screen color pulse over the still-live camera
  const busyRef = useRef(false); // guards against handling the same frame twice while a scan is being processed

  useEffect(() => {
    let cancelled = false;
    import("html5-qrcode").then(({ Html5Qrcode }) => {
      if (cancelled || !containerRef.current) return;
      const scanner = new Html5Qrcode(containerRef.current.id);
      scannerRef.current = scanner;
      scanner
        .start(
          { facingMode: "environment" },
          {
            fps: 10,
            // A function, not a fixed size — this is the library's own
            // recommended pattern specifically because a fixed pixel box
            // can get unevenly constrained on devices with a different
            // camera aspect ratio than expected (this is exactly what was
            // happening on tablets — a real, different-shaped viewfinder
            // than a phone's, not something a bigger fixed number fixes).
            // Computing it from the real viewfinder size at runtime
            // guarantees a true square everywhere, every device shape.
            qrbox: (viewfinderWidth, viewfinderHeight) => {
              const minEdge = Math.min(viewfinderWidth, viewfinderHeight);
              const size = Math.floor(minEdge * 0.7);
              return { width: size, height: size };
            },
          },
          async (decodedText) => {
            if (busyRef.current) return;
            busyRef.current = true;
            // A refused or failed write (offline, or a staff member whose
            // access was removed mid-event) used to throw here and leave
            // busyRef stuck — the scanner silently stopped reading codes.
            let result;
            try {
              result = await checkInFromScan(decodedText, event.id);
            } catch (err) {
              console.error("scan check-in failed:", err);
              result = { ok: false, reason: "write-failed" };
            }
            const partyLines = (result.attendees || []).map((a) => ({
              name: `${a.fullName} · ${a.callsign}`,
              sub: guardianLine(a),
            }));
            const cue = result.ok ? "success" : result.reason === "already-checked-in" ? "already" : "error";
            if (result.ok) {
              setStatus({ ok: true, message: checkInMessage(result, "checked in"), lines: partyLines });
            } else if (result.reason === "already-checked-in") {
              setStatus({ ok: false, neutral: true, message: alreadyCheckedInMessage(result), lines: partyLines });
            } else if (result.reason === "referral-code") {
              setStatus({ ok: false, message: "That's a referral code. Ask for their check-in QR." });
            } else if (result.reason === "wrong-event") {
              setStatus({ ok: false, message: "That code is for a different event" });
            } else if (result.reason === "not-booked") {
              setStatus({ ok: false, message: "No booking found for that code" });
            } else if (result.reason === "write-failed") {
              setStatus({ ok: false, message: "Couldn't check in. Check your signal, or your access to this event." });
            } else {
              setStatus({ ok: false, message: "Not a valid Atlas check-in code" });
            }
            // The real, reliable confirmation — works identically on every
            // device. navigator.vibrate() is a free bonus layered on top:
            // it does nothing at all on iPhone (iOS Safari has never
            // implemented the Vibration API), but it's a real, distinct
            // buzz on Android. Sound and the flash below are what this
            // actually depends on.
            playFeedbackSound(cue);
            setFlash(cue === "success" ? "good" : cue === "already" ? "neutral" : "alert");
            if (navigator.vibrate) navigator.vibrate(cue === "success" ? 120 : cue === "already" ? 250 : [80, 80, 80]);
            // Camera stays open the whole time — no need to close it just to
            // show this. Brief pause before the next scan can register, so
            // the same code held in frame doesn't fire repeatedly.
            setTimeout(() => {
              setStatus(null);
              setFlash(null);
              busyRef.current = false;
            }, partyLines.length ? 5000 : 2200); // a party gets longer on screen so the gate can read each child's line
          },
          () => {} // fires continuously while no code is in frame — nothing to do here
        )
        .catch((err) => {
          console.error("scanner start failed:", err);
          setStatus({ ok: false, message: "Couldn't access the camera — check permissions and try again." });
        });
    });
    return () => {
      cancelled = true;
      if (scannerRef.current) {
        scannerRef.current.stop().catch(() => {}).finally(() => scannerRef.current?.clear());
      }
    };
  }, [event.id]);

  return (
    <div className="h-full flex flex-col relative" style={{ background: "#000" }}>
      {flash && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ background: flash === "good" ? "rgba(15,122,82,0.35)" : flash === "neutral" ? "rgba(214,160,30,0.35)" : "rgba(188,51,39,0.35)", zIndex: 50, transition: "opacity 0.5s ease-out" }}
        />
      )}
      <div className="px-6 pt-2 pb-4 flex items-center" style={{ background: T.panel, borderBottom: `1px solid ${T.line}` }}>
        <button onClick={onBack} className="w-9 h-9 -ml-2 flex items-center justify-center transition-transform duration-100 active:scale-90">
          <ChevronLeft size={20} color={T.ash} />
        </button>
        <h1 className="flex-1 text-center text-[16px] font-semibold mr-9" style={{ ...display, color: T.ash }}>{event.title}</h1>
      </div>

      <div id="atlas-qr-reader" ref={containerRef} className="flex-1 min-h-0" />

      <div className="px-6 py-4" style={{ background: T.panel, borderTop: `1px solid ${T.line}` }}>
        {status ? (
          <div className="py-3 text-center">
            <div className="font-semibold text-[14px]" style={{ ...display, color: status.ok ? T.good : status.neutral ? T.ash : T.alert }}>{status.message}</div>
            {status.lines?.map((l, i) => (
              <div key={i} className="mt-2">
                <div className="text-[13px] font-medium" style={{ ...body, color: T.ash }}>{l.name}</div>
                <div className="text-[11px]" style={{ ...body, color: T.ashFaint }}>{l.sub}</div>
              </div>
            ))}
          </div>
        ) : (
          <div className="py-3 text-center text-[13px]" style={{ ...body, color: T.ashFaint }}>
            Point the camera at a player's check-in QR code
          </div>
        )}
      </div>
    </div>
  );
}

// Check-in result line. A parent's child-only booking (guardianPlaying
// false) names the kids, with the parent as "booked by".
function checkInMessage(result, verb) {
  const kids = (result.attendees || []).map((a) => a.callsign || a.fullName || "Child");
  if (result.guardianPlaying === false && kids.length) {
    const names = kids.length === 1 ? kids[0] : `${kids.slice(0, -1).join(", ")} and ${kids[kids.length - 1]}`;
    return `${names} ${verb} (booked by ${result.callsign}, not playing)`;
  }
  return kids.length ? `${result.callsign} + ${kids.length} ${kids.length === 1 ? "child" : "children"} ${verb}` : `${result.callsign} ${verb}`;
}

// "Player already checked in: Ghost" / "Party already checked in: Ghost +
// 2 children" (2026-10-25). Party = more than one person on the booking.
function alreadyCheckedInMessage(result) {
  const kids = (result.attendees || []).map((a) => a.callsign || a.fullName || "Child");
  const headcount = kids.length + (result.guardianPlaying === false ? 0 : 1);
  let who;
  if (result.guardianPlaying === false && kids.length) {
    who = `${kids.length === 1 ? kids[0] : `${kids.slice(0, -1).join(", ")} and ${kids[kids.length - 1]}`} (booked by ${result.callsign})`;
  } else {
    who = kids.length ? `${result.callsign} + ${kids.length} ${kids.length === 1 ? "child" : "children"}` : result.callsign;
  }
  return `${headcount > 1 ? "Party" : "Player"} already checked in${who ? `: ${who}` : ""}`;
}

const guardianLine = (a) =>
  `${a.waiverSignatureId ? "Guardian has signed waiver" : "Minor"}${a.venueWaiverSignatureId || a.venueWaiverSigned ? " · venue waiver signed" : ""}${a.guardianPlaying === false ? " · parent not playing" : ""}${a.guardianName ? ` — ${a.guardianName}` : ""}${a.guardianPhone ? ` · ${a.guardianPhone}` : ""}${a.needsGuardianOnSite ? " · GUARDIAN MUST BE ON SITE" : ""}${a.fullFaceRequired ? " · FULL FACE REQUIRED" : ""}`;

// Youth rules (2026-11-28): pills from the public booking's attendee list
// (booleans only). GUARDIAN ON SITE = a child in the event's guardian age
// band; FULL FACE = a child under the event's full-face age.
function youthPillFlags(booking) {
  const kids = Array.isArray(booking?.attendees) ? booking.attendees.filter((a) => a?.kind === "minor") : [];
  return { guardian: kids.some((a) => a.guardianOnSite), fullFace: kids.some((a) => a.fullFace) };
}

/* ---------- Roster ---------- */
// staffMode (Field Staff Logins, 2026-10-27): the same roster for field
// staff, minus everything that isn't check-in — no CSV exports, vouchers,
// bans or dollar amounts. The server enforces the same limits.
// Team Bookings (2026-11-05): tickets a player bought for others. Claimed
// ones are already on the roster as normal bookings ("BOUGHT BY …"); this
// shows the paid-for spots that don't have a name yet. Owner only — the
// teamTickets read rule needs the field's owner (staff can't read it).
function TeamTicketSummary({ event }) {
  const [tickets, setTickets] = useState([]);
  useEffect(() => {
    if (!event?.id || !event?.fieldId) return undefined;
    const unsub = onSnapshot(
      query(collection(db, "teamTickets"), where("fieldId", "==", event.fieldId), where("eventId", "==", event.id)),
      (snap) => setTickets(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => console.error("TeamTicketSummary error:", err)
    );
    return unsub;
  }, [event?.id, event?.fieldId]);
  const open = tickets.filter((t) => t.status === "unassigned" || t.status === "pending");
  if (open.length === 0) return null;
  const byBuyer = {};
  for (const t of open) {
    const k = t.buyerCallsign || "A player";
    byBuyer[k] = byBuyer[k] || { waiting: [], unassigned: 0 };
    if (t.status === "pending") byBuyer[k].waiting.push(t.assigneeCallsign || "?");
    else byBuyer[k].unassigned += 1;
  }
  return (
    <div className="p-3 mb-4" style={{ background: T.panel, borderRadius: 6, border: `1px solid ${T.line}` }}>
      <div className="text-[10px] font-semibold uppercase mb-1" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.06em" }}>
        Paid, not yet claimed ({open.length})
      </div>
      {Object.entries(byBuyer).map(([buyer, info]) => (
        <p key={buyer} className="text-[12px] mb-1" style={{ ...body, color: T.ashDim }}>
          <strong style={{ color: T.ash }}>{buyer}</strong> bought tickets for others:{" "}
          {info.waiting.length > 0 && `${info.waiting.join(", ")} still ${info.waiting.length === 1 ? "has" : "have"} to sign the waiver`}
          {info.waiting.length > 0 && info.unassigned > 0 && "; "}
          {info.unassigned > 0 && `${info.unassigned} not handed out yet`}.
        </p>
      ))}
      <p className="text-[11px]" style={{ ...body, color: T.ashFaint }}>
        These spots are paid for. A walk-up can still use one on game day: the buyer sends it to them in Atlas and they sign the waiver on their phone.
      </p>
    </div>
  );
}

// Organizer ticket moves (2026-12-08): verified organizers move a ticket on
// their own event to another email. Same server path as the admin portal
// (adminMoveBooking): preview first, then confirm. The server re-checks
// everything (verified, own event, no children, not checked in, daily limit).
function MoveTicketModal({ event, booking, name, onClose }) {
  const [toEmail, setToEmail] = useState("");
  const [newName, setNewName] = useState("");
  const [reason, setReason] = useState("");
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(null);
  const call = (confirm) => httpsCallable(functions, "adminMoveBooking")({
    eventId: event.id, fromUid: booking.uid, toEmail: toEmail.trim(), name: newName.trim(), reason: reason.trim(), confirm,
  }).then((r) => r.data);
  const runPreview = async () => {
    setError(""); setPreview(null);
    if (!toEmail.trim()) { setError("Enter the email to move the ticket to."); return; }
    if (!reason.trim()) { setError("Add a reason, like \"Sold to a friend\"."); return; }
    setBusy(true);
    try { setPreview((await call(false)).preview); }
    catch (err) { console.error("move preview failed:", err); setError(err?.message || "Couldn't check that email."); }
    finally { setBusy(false); }
  };
  const runMove = async () => {
    setBusy(true); setError("");
    try { setDone(await call(true)); }
    catch (err) { console.error("move failed:", err); setError(err?.message || "The move didn't go through. Nothing was changed."); }
    finally { setBusy(false); }
  };
  const inputStyle = { ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 10, color: T.ash };
  const blockers = preview?.blockers || [];
  return (
    <div className="fixed inset-0 flex items-end sm:items-center justify-center" style={{ background: "rgba(0,0,0,0.5)", zIndex: 2000 }} onClick={() => !busy && onClose(!!done)}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-h-[90vh] overflow-y-auto p-5" style={{ background: T.panel, borderTopLeftRadius: 16, borderTopRightRadius: 16, maxWidth: 480 }}>
        <div className="flex items-center justify-between mb-1">
          <div className="text-[17px] font-semibold" style={{ ...display, color: T.ash }}>Move {name}'s ticket</div>
          <button onClick={() => onClose(!!done)} disabled={busy} aria-label="Close" className="w-10 h-10 flex items-center justify-center"><X size={18} color={T.ashDim} /></button>
        </div>
        <p className="text-[12px] mb-4" style={{ ...body, color: T.ashFaint }}>{event.title}. The team, role and add-ons stay the same. The old check-in code stops working.</p>

        {done ? (
          <div>
            <p className="text-[14px] mb-2" style={{ ...body, color: T.good }}>
              Moved to {toEmail.trim()}.{done.createdAccount ? " A new Atlas account was made for them." : ""}
            </p>
            <p className="text-[12px] mb-4" style={{ ...body, color: T.ashDim }}>
              {done.emails?.to === "sent" ? "They've been emailed their ticket" : "Their email didn't send, so let them know"}
              {done.createdAccount ? (done.passwordLinkSent ? " with a link to set their password." : ".") : "."}
              {done.emails?.from === "sent" ? ` ${name} was told the ticket moved.` : ""}
            </p>
            <button onClick={() => onClose(true)} className="w-full py-3 text-[14px] font-semibold" style={{ ...body, background: T.accent, color: T.onAccent, borderRadius: T.rPill }}>Done</button>
          </div>
        ) : (
          <>
            <label className="block mb-3">
              <span className="text-[10px] font-semibold uppercase block mb-1" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.04em" }}>Move to email</span>
              <input value={toEmail} onChange={(e) => { setToEmail(e.target.value); setPreview(null); }} type="email" inputMode="email" autoCapitalize="none" placeholder="new.player@example.com" className="w-full px-3 py-2.5 text-[14px] outline-none" style={inputStyle} />
            </label>
            {preview && !preview.to?.exists && (
              <label className="block mb-3">
                <span className="text-[10px] font-semibold uppercase block mb-1" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.04em" }}>Their name (for the new account)</span>
                <input value={newName} onChange={(e) => setNewName(e.target.value.slice(0, 60))} placeholder="First and last name" className="w-full px-3 py-2.5 text-[14px] outline-none" style={inputStyle} />
              </label>
            )}
            <label className="block mb-3">
              <span className="text-[10px] font-semibold uppercase block mb-1" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.04em" }}>Reason</span>
              <input value={reason} onChange={(e) => setReason(e.target.value.slice(0, 300))} placeholder="e.g. Sold to a friend, wrong email" className="w-full px-3 py-2.5 text-[14px] outline-none" style={inputStyle} />
            </label>

            {preview && (
              <div className="p-3 mb-3 text-[13px]" style={{ ...body, background: T.panelAlt, borderRadius: 12, color: T.ash }}>
                <div><b>From:</b> {preview.from?.callsign || name}{preview.from?.email ? ` (${preview.from.email})` : ""}</div>
                <div><b>To:</b> {preview.to?.email}{preview.to?.exists ? (preview.to.callsign ? ` · ${preview.to.callsign}` : " · has an Atlas account") : " · new Atlas account"}</div>
                {preview.booking?.teamRole && <div><b>Ticket:</b> {preview.booking.teamRole}</div>}
                {!preview.to?.exists && <p className="mt-2 text-[12px]" style={{ color: T.ashDim }}>Atlas will create an account for this email and send them a link to set a password.</p>}
                {(preview.warnings || []).map((w) => <p key={w} className="mt-2 text-[12px]" style={{ color: T.ashDim }}>{w}</p>)}
                {blockers.map((b) => <p key={b} className="mt-2 text-[12px] font-semibold" style={{ color: T.alert }}>{b}</p>)}
              </div>
            )}
            {error && <p className="text-[12px] mb-3" style={{ ...body, color: T.alert }}>{error}</p>}
            <div className="flex gap-2">
              <button onClick={() => onClose(false)} disabled={busy} className="px-4 py-3 text-[14px] font-medium" style={{ ...body, border: `1px solid ${T.line}`, color: T.ashDim, borderRadius: T.rPill }}>Cancel</button>
              {!preview ? (
                <button onClick={runPreview} disabled={busy} className="flex-1 py-3 text-[14px] font-semibold" style={{ ...body, background: T.ash, color: T.onAsh, borderRadius: T.rPill, opacity: busy ? 0.6 : 1 }}>{busy ? "Checking…" : "Preview"}</button>
              ) : (
                <button onClick={runMove} disabled={busy || blockers.length > 0} className="flex-1 py-3 text-[14px] font-semibold" style={{ ...body, background: T.accent, color: T.onAccent, borderRadius: T.rPill, opacity: busy || blockers.length ? 0.5 : 1 }}>{busy ? "Moving…" : "Move ticket"}</button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function RosterScreen({ event, onBack, onOpenCheckIn, banned, bannedLoading, banPlayer, unbanPlayer, profile, staffMode = false }) {
  const { signatures: allSignatures, signaturesLoading } = useEventWaivers(event.id, event.hostOwnerId, event.fieldId);
  // The event's own waiver docs drive the list below; a Major's venue
  // waiver docs (2026-11-28) are exported on their own CSV for the venue.
  const signatures = allSignatures.filter((s) => !isVenueSig(s));
  const venueSignatures = allSignatures.filter(isVenueSig);
  const venueWaiverOn = hasVenueWaiver(event);
  // Packing List (2026-11-28): players' own ticks, read-only here. The
  // game-day check is a staff job, coming with staff logins.
  const packingOn = !!event.isMajor && hasPackingList(event);
  const [packingByUid, setPackingByUid] = useState({});
  useEffect(() => {
    // Crew can't read players' packing ticks (rules); the staff Pack List
    // check loads them through getPackCheck instead.
    if (!packingOn || staffMode) { setPackingByUid({}); return undefined; }
    return onSnapshot(
      collection(db, "events", event.id, "packing"),
      (snap) => setPackingByUid(Object.fromEntries(snap.docs.map((d) => [d.id, d.data()]))),
      (err) => console.error("packing roster read failed:", err)
    );
  }, [event.id, packingOn, staffMode]);
  // Who did each check-in: the owner sees staff names; staff see only "you".
  const { staff: fieldStaff } = useFieldStaff(!staffMode && !event.hostOwnerId ? event.fieldId : null);
  const viewerUid = auth.currentUser?.uid || null;
  // Staff controls (2026-11-29): an organizer's own crew, for their Majors.
  const { staff: organizerCrew } = useCrew(!staffMode && event.hostOwnerId && event.hostOwnerId === viewerUid ? { kind: "organizer", id: event.hostOwnerId } : null);
  const checkedInByLabel = (byUid) => {
    if (!byUid) return null;
    if (byUid === viewerUid) return "you";
    if (staffMode) return null;
    return fieldStaff.find((s) => s.uid === byUid)?.name || organizerCrew.find((s) => s.uid === byUid)?.name || "former staff";
  };
  const { bookings, bookingsLoading } = useEventBookings(event.id);
  const attendeeDetails = useAttendeeDetails(event.id, bookings);
  // Registration answers (Phase B3, 2026-12-09): one doc per ticket. The
  // organizer can always read them; crew only on the event day
  // (firestore.rules). When they can't be read, no flags are shown.
  const regOn = !!event.isMajor && !!event.registration;
  const [regsById, setRegsById] = useState({});
  const [regsReadable, setRegsReadable] = useState(false);
  useEffect(() => {
    if (!regOn) { setRegsById({}); setRegsReadable(false); return undefined; }
    return onSnapshot(
      collection(db, "events", event.id, "registrations"),
      (snap) => { setRegsById(Object.fromEntries(snap.docs.map((d) => [d.id, d.data()]))); setRegsReadable(true); },
      (err) => { console.warn("registrations read:", err.code || err.message); setRegsById({}); setRegsReadable(false); }
    );
  }, [event.id, regOn]);
  const rosterGroups = (Array.isArray(event.selectionGroups) ? event.selectionGroups : []).filter((g) => g && g.id && Array.isArray(g.choices));
  // Each ticket on a booking: who, their picks and add-ons, saved answers, what's missing.
  const ticketsFor = (b) => {
    const kids = attendeeDetails[b.uid] || [];
    return bookingTicketKeys(b, kids.map((a) => a.dependentId || a.id)).map((key) => {
      const pick = ticketPick(b, key);
      const det = kids.find((a) => (a.dependentId || a.id) === key);
      const ctx = ticketCtx(b, key, rosterGroups);
      const r = regsById[`${b.uid}_${key}`] || null;
      const answers = r?.answers || {};
      return {
        key,
        name: key === SELF_KEY ? (signatures.find((s) => s.uid === b.uid)?.signedName || b.callsign) : (det?.fullName || pick?.callsign || det?.callsign || "Child"),
        callsign: key === SELF_KEY ? b.callsign : (pick?.callsign || det?.callsign || ""),
        kind: key === SELF_KEY ? "Adult" : "Child",
        ctx, answers, reg: r,
        picksLabel: ticketSelections(b, key).map((s) => s.choiceLabel).filter(Boolean).join(" · "),
        addons: ticketAddons(b, key),
        missing: regOn && regsReadable ? missingForTicket(event.registration, ctx, answers) : [],
      };
    });
  };
  const missingCountFor = (b) => (regOn && regsReadable ? ticketsFor(b).reduce((s, t) => s + t.missing.length, 0) : 0);
  // Setup left (Phase C4, 2026-12-10): never signed in, waiver unsigned,
  // answers missing. "Never signed in" is only known on the server
  // (rosterSetupStatus); organizer only, not crew.
  const [setupRows, setSetupRows] = useState(null); // { [uid]: row } | null
  const [setupCopied, setSetupCopied] = useState(false);
  useEffect(() => {
    if (!event.isMajor || staffMode || bookingsLoading) return undefined;
    let live = true;
    httpsCallable(functions, "rosterSetupStatus")({ eventId: event.id })
      .then((res) => { if (live) setSetupRows(Object.fromEntries((res.data?.rows || []).map((r) => [r.uid, r]))); })
      .catch((err) => { console.warn("rosterSetupStatus:", err?.message || err); if (live) setSetupRows(null); });
    return () => { live = false; };
  }, [event.id, event.isMajor, staffMode, bookingsLoading, bookings.length]);
  const setupLeftFor = (b) => {
    const r = setupRows?.[b.uid];
    return !!r && (r.notActivated || r.waiverUnsigned || r.answersMissing);
  };
  const setupLabel = (b) => {
    const r = setupRows?.[b.uid];
    if (!r) return "";
    return [r.notActivated && "Not activated", r.waiverUnsigned && "Waiver unsigned", r.answersMissing && "Answers missing"].filter(Boolean).join(" · ");
  };
  const [answersTarget, setAnswersTarget] = useState(null); // booking
  // "Show only…": a role, an add-on or an answer (e.g. Leadership = Yes).
  const [rosterPick, setRosterPick] = useState("");
  const rosterPickOptions = (() => {
    const out = [];
    const roleLabels = [...new Set(rosterGroups.filter((g) => g.kind === "role").flatMap((g) => g.choices.map((ch) => ch.label)).filter(Boolean))];
    roleLabels.forEach((l) => out.push({ value: `role:${l}`, label: `Role: ${l}`, group: "Roles" }));
    (event.rentals || []).filter((r) => r?.id && r.name).forEach((r) => out.push({ value: `addon:${r.id}`, label: `Add-on: ${r.name}`, group: "Add-ons" }));
    if (regOn) {
      allQuestions(event.registration).filter((q) => ["dropdown", "single", "multi"].includes(q.type)).forEach((q) => {
        (q.options || []).forEach((o) => out.push({ value: `ans:${q.id}:${o.id}`, label: `${q.label.length > 50 ? `${q.label.slice(0, 50)}…` : q.label} = ${o.label}`, group: "Answers" }));
      });
    }
    return out;
  })();
  const matchesRosterPick = (b) => {
    if (!rosterPick) return true;
    const [kind, a, bId] = rosterPick.split(":");
    return ticketsFor(b).some((t) => {
      if (kind === "role") return ticketSelections(b, t.key).some((s) => s.choiceLabel === rosterPick.slice(5) && rosterGroups.find((g) => g.id === s.groupId)?.kind === "role");
      if (kind === "addon") return t.addons.some((x) => x?.id === a);
      if (kind === "ans") { const v = t.answers[a]; return Array.isArray(v) ? v.includes(bId) : v === bId; }
      return true;
    });
  };
  // Callsign fallback for anyone who signed the waiver but has no booking
  // (a booking stores its own callsign; a signature doesn't).
  const publicCallsigns = usePublicCallsigns(
    allSignatures.filter((s) => s.uid && !bookings.some((b) => b.uid === s.uid)).map((s) => s.uid)
  );
  const callsignFor = (uid) => bookings.find((b) => b.uid === uid)?.callsign || publicCallsigns[uid] || "";
  const bannedUids = new Set(banned.map((b) => b.uid));
  const [showManualCheckIn, setShowManualCheckIn] = useState(false);
  // Move ticket (2026-12-08): verified organizers, their own events, not crew.
  const canMoveTickets = !staffMode && !!event.hostOwnerId && event.hostOwnerId === viewerUid && profile?.organizerVerified === true;
  const [moveTarget, setMoveTarget] = useState(null); // { booking, name }
  // Check in straight from a roster row (name fallback; recorded as "name").
  const [rowBusyUid, setRowBusyUid] = useState(null);
  const [rowFeedback, setRowFeedback] = useState(null); // { uid, ok, neutral, message }
  const handleRowCheckIn = async (booking) => {
    setRowBusyUid(booking.uid);
    setRowFeedback(null);
    try {
      const result = await checkInPlayer(event.id, booking.uid, "name");
      if (result.ok) {
        playFeedbackSound(true);
        setRowFeedback({ uid: booking.uid, ok: true, message: checkInMessage(result, "checked in") });
      } else {
        playFeedbackSound(result.reason === "already-checked-in" ? "already" : "error");
        setRowFeedback({ uid: booking.uid, ok: false, neutral: result.reason === "already-checked-in", message: result.reason === "already-checked-in" ? alreadyCheckedInMessage(result) : "Couldn't check in. Try again." });
      }
    } catch (err) {
      console.error("roster check-in failed:", err);
      playFeedbackSound(false);
      setRowFeedback({ uid: booking.uid, ok: false, message: "Couldn't check in. Try again." });
    } finally {
      setRowBusyUid(null);
    }
  };
  const [rosterFilter, setRosterFilter] = useState("all"); // all | checkedIn | notYet
  const [rosterSearch, setRosterSearch] = useState("");
  const [confirmGrant, setConfirmGrant] = useState(null); // { uid, name, booking }
  const [grantBusy, setGrantBusy] = useState(false);
  const [grantError, setGrantError] = useState("");
  // Owner picks the expiry when giving a voucher (2026-10-24); pre-filled
  // from their saved default (Cancel Event's "expire after N days").
  const [grantExpiresOn, setGrantExpiresOn] = useState("");
  useEffect(() => {
    if (confirmGrant) setGrantExpiresOn(dateInputFromToday(profile?.voucherExpirationDays || 365));
  }, [confirmGrant]);
  const [selectedSignature, setSelectedSignature] = useState(null);

  // Display-only preview — the real amount is computed server-side in
  // grantVoucherToPlayer (resolveVoucherAmountCents, functions/index.js)
  // using the exact same math, so this will always match what actually
  // gets issued. Prefers the booking's own stored entryPriceCents (every
  // booking made since that field shipped) over reconstructing it from
  // amountPaidCents, the same fallback order the server uses.
  const previewGrantAmountCents = confirmGrant
    ? (typeof confirmGrant.booking.ticketsTotalCents === "number"
        // Per-ticket bookings: the tickets' own sum (prices can differ).
        ? confirmGrant.booking.ticketsTotalCents
        : typeof confirmGrant.booking.entryPriceCents === "number"
        ? confirmGrant.booking.entryPriceCents * Math.max(1, confirmGrant.booking.attendeeCount || 1)
        : Math.max(0, confirmGrant.booking.amountPaidCents
            - (confirmGrant.booking.selectedRentals || []).reduce((s, r) => s + (typeof r.priceCents === "number" ? r.priceCents * (Number.isInteger(r.qty) && r.qty > 0 ? r.qty : 1) : 0), 0)
            - ((event.isMajor ? event.feeModel === "pass_to_player" : profile?.feeModel !== "absorb") ? (confirmGrant.booking.bookingFeeCents || 0) : 0)))
    : 0;

  const handleConfirmGrant = async () => {
    if (!confirmGrant) return;
    const expiresAtMs = endOfLocalDayMs(grantExpiresOn);
    if (!expiresAtMs) { setGrantError("Pick an expiration date after today."); return; }
    setGrantBusy(true);
    setGrantError("");
    try {
      const grantVoucher = httpsCallable(functions, "grantVoucherToPlayer");
      await grantVoucher({ eventId: event.id, uid: confirmGrant.uid, expiresAtMs });
      setConfirmGrant(null);
    } catch (err) {
      console.error("grantVoucherToPlayer failed:", err);
      setGrantError("Couldn't issue that voucher — try again, or reach out on Discord if it keeps happening.");
    } finally {
      setGrantBusy(false);
    }
  };

  const renderPersonRow = (uid, name, dateValue, checkedIn, onViewWaiver, onCheckIn) => {
    const isBanned = bannedUids.has(uid);
    // Cross-references by uid so the field owner sees a real, unambiguous
    // name to call out — callsigns alone aren't unique (multiple players
    // really could both be "Ghost"), and the real legal name already
    // exists here for anyone who signed a waiver, just not previously
    // connected to the callsign visually. Shows whichever of the two
    // wasn't already passed in as the primary name, so this works the
    // same way in both the Reserved Players section (callsign primary) and
    // the Waiver Signatures section (real name primary) without needing
    // two different versions of this function.
    const matchingSignature = signatures.find((s) => s.uid === uid);
    const matchingBooking = bookings.find((b) => b.uid === uid);
    const secondaryName = [matchingSignature?.signedName, callsignFor(uid)].find((n) => n && n !== name);
    return (
      <div key={uid} className="mb-2 p-3 flex items-center justify-between gap-3" style={{ background: T.panel, borderRadius: 14, border: `1px solid ${isBanned ? T.alert : T.line}` }}>
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="text-[13px] font-medium" style={{ ...body, color: T.ash }}>{name}</div>
            {checkedIn && (
              <span className="text-[9px] font-semibold px-1.5 py-0.5 flex items-center gap-1" style={{ ...mono, color: T.good, border: `1px solid ${T.good}`, borderRadius: T.rPill }}>
                <Check size={9} /> CHECKED IN
              </span>
            )}
            {matchingBooking?.paid && (
              <span className="text-[9px] font-semibold px-1.5 py-0.5" style={{ ...mono, color: matchingBooking.freeEntry ? T.good : T.accent, border: `1px solid ${matchingBooking.freeEntry ? T.good : T.accent}`, borderRadius: T.rPill }}>
                {matchingBooking.freeEntry
                  ? "FREE ENTRY"
                  : matchingBooking.paidByTeamTicket
                    ? `BOUGHT BY ${String(matchingBooking.purchasedByCallsign || "A PLAYER").toUpperCase()}`
                  : matchingBooking.paidByVoucher
                    ? "PAID · VOUCHER"
                    : `PAID${!staffMode && typeof matchingBooking.amountPaidCents === "number" ? ` $${(matchingBooking.amountPaidCents / 100).toFixed(2)}` : ""}`}
              </span>
            )}
            {matchingBooking?.guardianPlaying === false ? (
              <>
                <span className="text-[9px] font-semibold px-1.5 py-0.5" style={{ ...mono, color: T.alert, border: `1px solid ${T.alert}`, borderRadius: T.rPill }}>
                  PARENT NOT PLAYING
                </span>
                <span className="text-[9px] font-semibold px-1.5 py-0.5" style={{ ...mono, color: T.ashDim, border: `1px solid ${T.line}`, borderRadius: T.rPill }}>
                  {matchingBooking.attendeeCount || 1} {(matchingBooking.attendeeCount || 1) === 1 ? "CHILD" : "CHILDREN"}
                </span>
              </>
            ) : (matchingBooking?.attendeeCount || 1) > 1 && (
              <span className="text-[9px] font-semibold px-1.5 py-0.5" style={{ ...mono, color: T.ashDim, border: `1px solid ${T.line}`, borderRadius: T.rPill }}>
                PARTY OF {matchingBooking.attendeeCount}
              </span>
            )}
            {matchingBooking?.source === "guest" && (
              <span className="text-[9px] font-semibold px-1.5 py-0.5" style={{ ...mono, color: T.accent, border: `1px solid ${T.accent}`, borderRadius: T.rPill }} title="Bought on your website (guest checkout)">
                {matchingBooking.purchasedBy?.name ? `GUEST · BOUGHT BY ${String(matchingBooking.purchasedBy.name).toUpperCase()}` : "GUEST"}
              </span>
            )}
            {matchingBooking?.paperWaiver && (
              <span className="text-[9px] font-semibold px-1.5 py-0.5" style={{ ...mono, color: T.good, border: `1px solid ${T.good}`, borderRadius: T.rPill }}>
                PAPER WAIVER
              </span>
            )}
            {youthPillFlags(matchingBooking).guardian && (
              <span className="text-[9px] font-semibold px-1.5 py-0.5" style={{ ...mono, color: T.alert, border: `1px solid ${T.alert}`, borderRadius: T.rPill }}>
                GUARDIAN ON SITE
              </span>
            )}
            {youthPillFlags(matchingBooking).fullFace && (
              <span className="text-[9px] font-semibold px-1.5 py-0.5" style={{ ...mono, color: T.alert, border: `1px solid ${T.alert}`, borderRadius: T.rPill }}>
                FULL FACE
              </span>
            )}
            {packingOn && matchingBooking && (() => {
              // Self-reported, summed over everyone on the booking.
              const kidIds = (attendeeDetails[uid] || []).map((a) => a.dependentId || a.id);
              const ticks = packingByUid[uid]?.attendees || {};
              let done = 0;
              let total = 0;
              for (const key of packingAttendeeKeys(matchingBooking, kidIds)) {
                const p = packingProgress(event.packingList, ticks[key]);
                done += p.reqDone;
                total += p.reqTotal;
              }
              if (!total) return null;
              const all = done === total;
              return (
                <span className="text-[9px] font-semibold px-1.5 py-0.5" style={{ ...mono, color: all ? T.good : T.ashDim, border: `1px solid ${all ? T.good : T.line}`, borderRadius: T.rPill }} title="Required items the player has ticked off">
                  {all ? "PACKED" : `PACKED ${done}/${total}`}
                </span>
              );
            })()}
            {regOn && regsReadable && matchingBooking && (() => {
              const n = missingCountFor(matchingBooking);
              const edited = ticketsFor(matchingBooking).map((t) => t.reg?.editedAt?.toDate?.()).filter(Boolean).sort((x, y) => y - x)[0];
              return (
                <>
                  <button onClick={() => setAnswersTarget(matchingBooking)} className="text-[9px] font-semibold px-1.5 py-0.5" style={{ ...mono, color: n || matchingBooking.answersMissing ? T.alert : T.good, border: `1px solid ${n || matchingBooking.answersMissing ? T.alert : T.good}`, borderRadius: T.rPill }} title="See this booking's answers">
                    {n ? `ANSWERS MISSING (${n})` : "ANSWERS ✓"}
                  </button>
                  {edited && (
                    <span className="text-[9px] font-semibold px-1.5 py-0.5" style={{ ...mono, color: T.ashDim, border: `1px solid ${T.line}`, borderRadius: T.rPill }}>
                      EDITED {edited.toLocaleDateString("en-US", { month: "short", day: "numeric" }).toUpperCase()}
                    </span>
                  )}
                </>
              );
            })()}
            {matchingBooking?.selectedChoiceLabel && (
              <span className="text-[9px] font-semibold px-1.5 py-0.5" style={{ ...mono, color: T.ashDim, border: `1px solid ${T.line}`, borderRadius: T.rPill }}>
                {matchingBooking.selectedChoiceLabel}
              </span>
            )}
            {matchingBooking?.selectedRentals?.length > 0 && (
              <span className="text-[9px] font-semibold px-1.5 py-0.5" style={{ ...mono, color: T.ashDim, border: `1px solid ${T.line}`, borderRadius: T.rPill }}>
                Rented: {matchingBooking.selectedRentals.map((r) => (r.qty > 1 ? `${r.qty}× ${r.name}` : r.name)).join(", ")}
              </span>
            )}
          </div>
          {secondaryName && (
            <div className="text-[11px]" style={{ ...body, color: T.ashFaint }}>{secondaryName}</div>
          )}
          {Array.isArray(matchingBooking?.attendeePicks) && matchingBooking.attendeePicks.length > 0 && ticketsFor(matchingBooking).map((t) => (
            <div key={t.key} className="text-[11px]" style={{ ...body, color: T.ashDim }}>
              {t.key === SELF_KEY ? "Ticket" : t.callsign || t.name}: {t.picksLabel || "No team/role"}
              {t.addons.length > 0 ? ` · ${t.addons.map((a) => (a.qty > 1 ? `${a.qty}× ${a.name}` : a.name)).join(", ")}` : ""}
              {t.answers[PAIRUP_KEY] ? ` · Pair with: ${t.answers[PAIRUP_KEY]}` : ""}
            </div>
          ))}
          {rowFeedback?.uid === uid && (
            <div className="text-[12px] font-medium mt-0.5" style={{ ...body, color: rowFeedback.ok ? T.good : rowFeedback.neutral ? T.ash : T.alert }}>{rowFeedback.message}</div>
          )}
          {checkedIn && matchingBooking?.checkedInAt?.toDate && (
            <div className="text-[11px]" style={{ ...body, color: T.good }}>
              Checked in {matchingBooking.checkedInAt.toDate().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
              {checkedInByLabel(matchingBooking.checkedInBy) ? ` · by ${checkedInByLabel(matchingBooking.checkedInBy)}` : ""}
            </div>
          )}
          {(attendeeDetails[uid] || []).map((a) => (
            <div key={a.id} className="mt-1.5 pl-2" style={{ borderLeft: `2px solid ${T.line}` }}>
              <div className="text-[12px] font-medium" style={{ ...body, color: T.ash }}>{a.avatarUrl && <img src={a.avatarUrl} alt="" className="inline-block w-6 h-6 mr-1.5 align-middle" style={{ objectFit: "cover", borderRadius: 999 }} />}{a.fullName} <span style={{ color: T.ashFaint, fontWeight: 400 }}>· {a.callsign}</span></div>
              <div className="text-[10px]" style={{ ...body, color: T.ashFaint }}>
                {guardianLine(a)}
              </div>
            </div>
          ))}
          {dateValue?.toDate && (
            <div className="text-[11px]" style={{ ...mono, color: T.ashFaint }}>{dateValue.toDate().toLocaleDateString()}</div>
          )}
        </div>
        <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
          {onCheckIn && (
            <button
              onClick={onCheckIn}
              disabled={rowBusyUid === uid}
              className="px-4 text-[13px] font-semibold transition-transform duration-100 active:scale-95"
              style={{ ...body, minHeight: 44, minWidth: 96, borderRadius: 12, background: T.ash, color: T.onAsh, opacity: rowBusyUid === uid ? 0.6 : 1 }}
            >
              {rowBusyUid === uid ? "…" : "Check in"}
            </button>
          )}
          {onViewWaiver && (
            <button
              onClick={onViewWaiver}
              className="px-2.5 py-1.5 text-[11px] font-semibold flex items-center gap-1 transition-transform duration-100 active:scale-95"
              style={{ ...body, border: `1px solid ${T.line}`, color: T.ashDim, borderRadius: T.rPill }}
            >
              <FileSignature size={12} /> View Waiver
            </button>
          )}
          {!staffMode && matchingBooking?.paid && typeof matchingBooking.amountPaidCents === "number" && matchingBooking.amountPaidCents > 0 && (
            <button
              onClick={() => setConfirmGrant({ uid, name, booking: matchingBooking })}
              className="px-2.5 py-1.5 text-[11px] font-semibold flex items-center gap-1 transition-transform duration-100 active:scale-95"
              style={{ ...body, border: `1px solid ${T.accent}`, color: T.accent, borderRadius: T.rPill }}
            >
              <Ticket size={12} /> Give Voucher
            </button>
          )}
          {canMoveTickets && matchingBooking && !checkedIn && (
            <button
              onClick={() => setMoveTarget({ booking: matchingBooking, name })}
              className="px-2.5 py-1.5 text-[11px] font-semibold flex items-center gap-1 transition-transform duration-100 active:scale-95"
              style={{ ...body, border: `1px solid ${T.line}`, color: T.ashDim, borderRadius: T.rPill }}
            >
              <ArrowRight size={12} /> Move ticket
            </button>
          )}
          {/* Bans are per field — organizer events have no field to ban from. */}
          {event.fieldId && !staffMode && (isBanned ? (
            <button onClick={() => unbanPlayer(event.fieldId, uid)} className="px-2.5 py-1.5 text-[11px] font-semibold transition-transform duration-100 active:scale-95" style={{ ...body, border: `1px solid ${T.line}`, color: T.ashDim, borderRadius: T.rPill }}>
              Unban
            </button>
          ) : (
            <button onClick={() => banPlayer(event.fieldId, uid, name)} className="px-2.5 py-1.5 text-[11px] font-semibold transition-transform duration-100 active:scale-95" style={{ ...body, border: `1px solid ${T.alert}`, color: T.alert, borderRadius: T.rPill }}>
              Ban
            </button>
          ))}
        </div>
      </div>
    );
  };

  const checkedInTotal = bookings.filter((b) => b.checkedIn).length;
  const toGo = Math.max(0, bookings.length - checkedInTotal);
  const segCount = bookings.length > 0 && bookings.length <= 60 ? bookings.length : 0;

  return (
    <div className="h-full overflow-y-auto" style={{ ...flatBg, paddingBottom: 40 }}>
      <div className="flex items-center gap-2 px-3 pt-3">
        <button onClick={onBack} aria-label="Back" className="flex items-center justify-center flex-shrink-0 transition-transform duration-100 active:scale-90" style={{ width: 44, height: 44, borderRadius: 12, border: `1.5px solid ${T.line}` }}>
          <ChevronLeft size={20} color={T.ash} />
        </button>
        <div className="flex-1 min-w-0">
          <div className="text-[10px] font-semibold uppercase leading-none" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.1em" }}>Check-in · roster</div>
          <div className="text-[16px] font-bold truncate mt-1" style={{ ...body, color: T.ash }}>{event.title}</div>
        </div>
      </div>

      <div className="px-5 pt-4">
        <div className="flex items-end gap-3">
          <div className="font-bold" style={{ ...cond, color: T.ash, fontSize: 88, lineHeight: 0.85 }}>{bookingsLoading ? "…" : checkedInTotal}</div>
          <div style={{ paddingBottom: 6 }}>
            <div className="text-[30px] font-semibold leading-none" style={{ ...cond, color: T.ashDim }}>/ {bookings.length}</div>
            <div className="text-[10px] font-semibold uppercase mt-1" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.08em" }}>checked in</div>
          </div>
          <div className="flex-1" />
          <div className="text-right" style={{ paddingBottom: 6 }}>
            <div className="text-[28px] font-bold leading-none" style={{ ...cond, color: toGo ? T.accent : T.good }}>{toGo}</div>
            <div className="text-[10px] font-semibold uppercase mt-1" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.08em" }}>to go</div>
          </div>
        </div>
        {segCount > 0 ? (
          <div className="flex mt-3" style={{ gap: 2, height: 10 }} role="img" aria-label={`${checkedInTotal} of ${bookings.length} checked in`}>
            {Array.from({ length: segCount }).map((_, i) => (
              <div key={i} className="flex-1" style={{ background: i < checkedInTotal ? T.ash : T.line }} />
            ))}
          </div>
        ) : bookings.length > 0 ? (
          <div className="mt-3" style={{ height: 10, background: T.line, overflow: "hidden" }}>
            <div style={{ height: "100%", width: `${(checkedInTotal / bookings.length) * 100}%`, background: T.ash }} />
          </div>
        ) : null}
        <div className="text-[12px] mt-2" style={{ ...body, color: T.ashDim }}>
          {typeof event.maxCapacity === "number"
            ? `${event.bookedCount || 0} of ${event.maxCapacity} spots reserved${(event.bookedCount || 0) > event.maxCapacity ? ` · ${event.bookedCount - event.maxCapacity} over` : ""}`
            : "No capacity limit set for this event."}
        </div>
      </div>

      {event.isMajor && event.checkInBy === "venue" ? (
        <p className="px-4 pt-4 text-[13px]" style={{ ...body, color: T.ashDim }}>
          {event.venueRequest?.fieldName || "The venue"} checks players in at this event. This roster is read-only for you.
        </p>
      ) : (
      <div className="flex gap-2 px-4 pt-4">
        <button onClick={onOpenCheckIn} className="flex-1 flex items-center justify-center gap-2.5 text-[17px] font-bold transition-transform duration-100 active:scale-[0.98]" style={{ ...body, minHeight: 64, borderRadius: 16, background: T.accent, color: T.onAccent }}>
          <ScanLine size={26} /> Scan ticket
        </button>
        <button onClick={() => setShowManualCheckIn(true)} className="flex flex-col items-center justify-center gap-0.5 px-4 text-[14px] font-bold transition-transform duration-100 active:scale-[0.98]" style={{ ...body, minHeight: 64, borderRadius: 16, border: `2px solid ${T.ash}`, color: T.ash }}>
          <span className="text-[11px]" style={{ ...mono, letterSpacing: "0.12em" }}>XXXX-XXXX</span>
          Enter code
        </button>
      </div>
      )}

      <div className="px-4 pt-5">
        {!bookingsLoading && <SelectionTally event={event} bookings={bookings} />}

        {!staffMode && <TeamTicketSummary event={event} />}

        <div className="flex items-center justify-between mb-1">
          <Eyebrow>Reserved Players ({bookings.length})</Eyebrow>
          {bookings.length > 0 && !staffMode && (
            <button
              onClick={() => downloadCsv(
                `${event.title} - Reserved Players.csv`,
                ["Callsign", "Selected Option", ...selectionCsvColumns(event.selectionGroups).map((col) => col.label), "Rentals", "Reserved At", "Checked In", "Checked In At", "Paper Waiver", "Paid", "Amount Paid", "Discount Code", "Discount", "Refund Status", "Stripe Checkout Session ID"],
                bookings.map((b) => [
                  b.callsign,
                  b.selectedChoiceLabel || "",
                  ...selectionCsvColumns(event.selectionGroups).map((col) => (b.selections || []).find((x) => col.ids.includes(x.groupId))?.choiceLabel || ""),
                  (b.selectedRentals || []).map((r) => (r.qty > 1 ? `${r.qty}x ${r.name}` : r.name)).join(", "),
                  b.bookedAt?.toDate ? b.bookedAt.toDate().toLocaleString() : "",
                  b.checkedIn ? "Yes" : "No",
                  b.checkedInAt?.toDate ? b.checkedInAt.toDate().toLocaleString() : "",
                  b.paperWaiver ? "Yes" : "",
                  b.paid ? "Yes" : "No",
                  typeof b.amountPaidCents === "number" ? `$${(b.amountPaidCents / 100).toFixed(2)}` : "",
                  b.discountCode || "",
                  typeof b.discountCents === "number" && b.discountCents > 0 ? `$${(b.discountCents / 100).toFixed(2)}` : "",
                  b.refundStatus || "",
                  b.stripeCheckoutSessionId || "",
                ])
              )}
              className="text-[11px] font-semibold transition-transform duration-100 active:scale-95"
              style={{ ...body, color: T.accent }}
            >
              Export CSV
            </button>
          )}
        </div>
        {regOn && regsReadable && bookings.length > 0 && !staffMode && (
          <div className="flex justify-end -mt-1 mb-2">
            <button
              // One row per ticket (each child is its own row), every question its own column.
              onClick={() => {
                const qs = allQuestions(event.registration);
                const headers = ["Booked By", "Ticket", "Adult/Child", "Callsign", "Team / Role", "Add-ons",
                  ...(event.registration.teamAffiliation ? ["Pair With"] : []),
                  ...(event.registration.emergencyContact ? ["Emergency Contact"] : []),
                  ...qs.map((q) => q.label), "Missing Answers", "Answered", "Edited"];
                const rows = bookings.flatMap((b) => ticketsFor(b).map((t) => [
                  b.callsign, t.name, t.kind, t.callsign, t.picksLabel,
                  t.addons.map((a) => (a.qty > 1 ? `${a.qty}x ${a.name}` : a.name)).join(", "),
                  ...(event.registration.teamAffiliation ? [t.answers[PAIRUP_KEY] || ""] : []),
                  ...(event.registration.emergencyContact ? [emergencyText(t.answers[EMERGENCY_KEY])] : []),
                  ...qs.map((q) => answerText(q, t.answers[q.id])),
                  t.missing.length ? t.missing.map((m) => m.label).join(" | ") : "",
                  t.reg?.answeredAt?.toDate ? t.reg.answeredAt.toDate().toLocaleString() : "",
                  t.reg?.editedAt?.toDate ? t.reg.editedAt.toDate().toLocaleString() : "",
                ]));
                downloadCsv(`${event.title} - Registration Answers.csv`, headers, rows);
              }}
              className="text-[11px] font-semibold transition-transform duration-100 active:scale-95"
              style={{ ...body, color: T.accent }}
            >
              Export Answers CSV
            </button>
          </div>
        )}
        {bookingsLoading ? (
          <div className="text-[13px] py-4 text-center" style={{ ...body, color: T.ashFaint }}>Loading…</div>
        ) : bookings.length === 0 ? (
          <p className="text-[12px] mb-5" style={{ ...body, color: T.ashFaint }}>No one's reserved yet.</p>
        ) : (
          <>
            {(() => {
              const checkedInCount = bookings.filter((b) => b.checkedIn).length;
              const notYetCount = bookings.length - checkedInCount;
              const missingBookings = regOn && regsReadable ? bookings.filter((b) => missingCountFor(b) > 0 || b.answersMissing).length : 0;
              const FILTERS = [
                { key: "all", label: `All (${bookings.length})` },
                { key: "checkedIn", label: `Checked In (${checkedInCount})` },
                { key: "notYet", label: `Not Yet (${notYetCount})` },
                ...(regOn && regsReadable ? [{ key: "missing", label: `Answers Missing (${missingBookings})` }] : []),
                ...(setupRows ? [{ key: "setup", label: `Setup Left (${bookings.filter(setupLeftFor).length})` }] : []),
              ];
              const filtered = bookings
                .filter((b) => rosterFilter === "all" || (rosterFilter === "setup" ? setupLeftFor(b) : rosterFilter === "missing" ? (missingCountFor(b) > 0 || b.answersMissing) : rosterFilter === "checkedIn" ? b.checkedIn : !b.checkedIn))
                .filter(matchesRosterPick)
                .filter((b) => {
                  const q = rosterSearch.trim().toLowerCase();
                  if (!q) return true;
                  const realName = signatures.find((s) => s.uid === b.uid)?.signedName || "";
                  return b.callsign.toLowerCase().includes(q) || realName.toLowerCase().includes(q);
                });

              return (
                <>
                  <div className="relative mb-2">
                    <Search size={14} color={T.ashFaint} className="absolute left-3 top-1/2" style={{ transform: "translateY(-50%)" }} />
                    <input
                      value={rosterSearch}
                      onChange={(e) => setRosterSearch(e.target.value)}
                      placeholder="Search reserved players"
                      className="w-full pl-9 pr-3 text-[14px] bg-transparent outline-none"
                      style={{ ...body, height: 46, background: T.panel, border: `1px solid ${T.line}`, borderRadius: 12, color: T.ash, boxSizing: "border-box" }}
                    />
                  </div>
                  <div className="flex gap-1 mb-3 overflow-x-auto">
                    {FILTERS.map((f) => (
                      <button
                        key={f.key}
                        onClick={() => setRosterFilter(f.key)}
                        className="px-3.5 text-[13px] font-semibold flex-shrink-0 transition-transform duration-100 active:scale-95"
                        style={{
                          ...body,
                          minHeight: 40,
                          color: rosterFilter === f.key ? T.onAsh : T.ashDim,
                          background: rosterFilter === f.key ? T.ash : T.panelAlt,
                          borderRadius: 999,
                        }}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                  {rosterPickOptions.length > 0 && (
                    <select value={rosterPick} onChange={(e) => setRosterPick(e.target.value)} className="w-full mb-3 px-3 text-[13px] outline-none"
                      style={{ ...body, height: 42, background: T.panel, border: `1px solid ${rosterPick ? T.accent : T.line}`, borderRadius: 12, color: T.ash }}>
                      <option value="">Show everyone</option>
                      {["Roles", "Add-ons", "Answers"].map((grp) => {
                        const opts = rosterPickOptions.filter((o) => o.group === grp);
                        return opts.length ? <optgroup key={grp} label={grp}>{opts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</optgroup> : null;
                      })}
                    </select>
                  )}
                  {rosterFilter === "setup" && filtered.length > 0 && (() => {
                    const emails = [...new Set(filtered.map((b) => setupRows?.[b.uid]?.email).filter(Boolean))];
                    return (
                      <div className="p-3 mb-3 text-[12px]" style={{ ...body, color: T.ashDim, background: T.panel, borderRadius: 12, border: `1px solid ${T.line}` }}>
                        <div className="mb-2">These players still have setup left before the event. Atlas emails guest-checkout players reminders automatically.</div>
                        {filtered.map((b) => (
                          <div key={b.uid} className="flex justify-between gap-2 py-0.5">
                            <span style={{ color: T.ash }}>{signatures.find((s) => s.uid === b.uid)?.signedName || b.callsign}</span>
                            <span className="text-right" style={{ color: T.ashFaint }}>{setupLabel(b)}</span>
                          </div>
                        ))}
                        {emails.length > 0 && (
                          <button
                            onClick={() => { navigator.clipboard?.writeText(emails.join(", ")).then(() => { setSetupCopied(true); setTimeout(() => setSetupCopied(false), 2000); }).catch(() => {}); }}
                            className="mt-2 px-3 text-[12px] font-semibold"
                            style={{ ...body, minHeight: 36, color: T.ash, background: T.panelAlt, borderRadius: 999 }}
                          >
                            {setupCopied ? "Copied" : `Copy guest emails (${emails.length})`}
                          </button>
                        )}
                      </div>
                    );
                  })()}
                  {filtered.length === 0 ? (
                    <p className="text-[12px] mb-5" style={{ ...body, color: T.ashFaint }}>No one matches.</p>
                  ) : (
                    <div className="mb-5 desk-tiles">
                      {filtered.map((b) => renderPersonRow(b.uid, signatures.find((s) => s.uid === b.uid)?.signedName || b.callsign, b.bookedAt, b.checkedIn, null, b.checkedIn ? null : () => handleRowCheckIn(b)))}
                    </div>
                  )}
                </>
              );
            })()}
          </>
        )}

        <div className="flex items-center justify-between mb-1">
          <Eyebrow>Waiver Signatures ({signatures.length})</Eyebrow>
          {allSignatures.length > 0 && !staffMode && (
            <button
              // One export for everything (scope decision D): the Waiver
              // column says which document each row is, so the organizer
              // can filter it to Venue and send that to the venue.
              onClick={() => downloadCsv(
                `${event.title} - Waiver Signatures.csv`,
                ["Signed Name", "Callsign", "Signed At", "Waiver", "Waiver Version", "Signed For"],
                allSignatures.map((s) => [
                  s.signedName,
                  callsignFor(s.uid),
                  s.signedAt?.toDate ? s.signedAt.toDate().toLocaleString() : "",
                  s.guardianAbsent ? "Not-playing acknowledgement" : isVenueSig(s) ? `Venue${s.venueName ? ` (${s.venueName})` : ""}` : "Event",
                  s.waiverVersion || "",
                  s.guardianAbsent ? `${s.dependentName || "Child"} (parent not playing acknowledgement)` : s.dependentId ? `${s.dependentName || "Child"} (guardian)` : "Self",
                ])
              )}
              className="text-[11px] font-semibold transition-transform duration-100 active:scale-95"
              style={{ ...body, color: T.accent }}
            >
              Export CSV
            </button>
          )}
        </div>
        <p className="text-[11px] mb-3" style={{ ...body, color: T.ashFaint }}>
          Everyone who's signed the waiver, including anyone who signed without booking. Every booking above already
          required a signature, so this list will always be a superset of Reserved Players.
        </p>
        {signaturesLoading ? (
          <div className="text-[13px] py-4 text-center" style={{ ...body, color: T.ashFaint }}>Loading…</div>
        ) : signatures.length === 0 ? (
          <p className="text-[12px] mb-5" style={{ ...body, color: T.ashFaint }}>No signatures yet.</p>
        ) : (
          <div className="mb-5 desk-tiles">
            {/* "Parent not playing" acknowledgements are kept in the CSV, not as extra rows here. */}
            {signatures.filter((s) => !s.guardianAbsent).map((s, i) => renderPersonRow(s.uid || `sig-${i}`, s.signedName, s.signedAt, false, () => setSelectedSignature(s)))}
          </div>
        )}

        {venueWaiverOn && (
          <>
            <Eyebrow>Venue Waiver Signatures ({venueSignatures.length})</Eyebrow>
            <p className="text-[11px] mb-5" style={{ ...body, color: T.ashFaint }}>
              Every booking also signs {event.venueWaiver.venueName || event.venueName || "the venue"}'s waiver. They're in the Export CSV above — filter
              the Waiver column to Venue to send the venue its signatures.
            </p>
          </>
        )}

        {banned.length > 0 && (
          <>
            <Eyebrow>Banned From This Field</Eyebrow>
            <p className="text-[11px] mb-3" style={{ ...body, color: T.ashFaint }}>
              There's no enforcement mechanism yet (that needs real check-in), but this list is saved and ready for when there is.
            </p>
            {banned.map((b) => (
              <div key={b.uid} className="mb-2 p-3 flex items-center justify-between" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
                <div className="text-[13px] font-medium" style={{ ...body, color: T.ash }}>{b.name}</div>
                {!staffMode && (
                  <button
                    onClick={() => unbanPlayer(event.fieldId, b.uid)}
                    className="px-2.5 py-1.5 text-[11px] font-semibold transition-transform duration-100 active:scale-95"
                    style={{ ...body, border: `1px solid ${T.line}`, color: T.ashDim, borderRadius: T.rPill }}
                  >
                    Unban
                  </button>
                )}
              </div>
            ))}
          </>
        )}
      </div>

      {showManualCheckIn && (
        <ManualCheckInModal
          event={event}
          bookings={bookings}
          signatures={allSignatures}
          onClose={() => setShowManualCheckIn(false)}
        />
      )}

      {answersTarget && (
        <div className="fixed inset-0 flex items-end sm:items-center justify-center" style={{ background: "rgba(0,0,0,0.5)", zIndex: 2000 }} onClick={() => setAnswersTarget(null)}>
          <div onClick={(e) => e.stopPropagation()} className="w-full max-h-[85vh] overflow-y-auto p-5" style={{ background: T.panel, borderRadius: 14, maxWidth: 520 }}>
            <div className="flex items-center justify-between mb-3">
              <div className="text-[16px] font-bold" style={{ ...body, color: T.ash }}>Answers · {answersTarget.callsign}</div>
              <button onClick={() => setAnswersTarget(null)} className="text-[13px] font-semibold" style={{ ...body, color: T.accent }}>Close</button>
            </div>
            {answersTarget.answersMissing && (
              <p className="text-[12px] mb-3" style={{ ...body, color: T.alert }}>This booking's checkout details didn't arrive. Atlas has been told; the player will be asked for their answers.</p>
            )}
            {ticketsFor(answersTarget).map((t) => (
              <div key={t.key} className="mb-4 pb-3" style={{ borderBottom: `1px solid ${T.line}` }}>
                <div className="text-[13px] font-semibold" style={{ ...body, color: T.ash }}>{t.name}{t.callsign && t.callsign !== t.name ? ` · ${t.callsign}` : ""} <span style={{ color: T.ashFaint, fontWeight: 400 }}>· {t.kind}</span></div>
                <div className="text-[11px] mb-2" style={{ ...body, color: T.ashDim }}>
                  {[t.picksLabel, t.addons.map((a) => a.name).join(", ")].filter(Boolean).join(" · ") || "No team/role"}
                  {t.reg?.editedAt?.toDate ? ` · edited ${t.reg.editedAt.toDate().toLocaleDateString()}` : ""}
                </div>
                {event.registration.emergencyContact && (
                  <div className="mb-1.5">
                    <div className="text-[11px]" style={{ ...body, color: T.ashFaint }}>Emergency contact</div>
                    <div className="text-[13px]" style={{ ...body, color: t.answers[EMERGENCY_KEY] ? T.ash : T.alert }}>{emergencyText(t.answers[EMERGENCY_KEY]) || "Not answered"}</div>
                  </div>
                )}
                {t.answers[PAIRUP_KEY] && (
                  <div className="mb-1.5">
                    <div className="text-[11px]" style={{ ...body, color: T.ashFaint }}>Pair with</div>
                    <div className="text-[13px]" style={{ ...body, color: T.ash }}>{t.answers[PAIRUP_KEY]}</div>
                  </div>
                )}
                {shownQuestions(event.registration, t.ctx, t.answers).map(({ question: q }) => {
                  const text = answerText(q, t.answers[q.id]);
                  const needed = t.missing.some((m) => m.id === q.id);
                  return (
                    <div key={q.id} className="mb-1.5">
                      <div className="text-[11px] whitespace-pre-line" style={{ ...body, color: T.ashFaint }}>{q.label}</div>
                      <div className="text-[13px] whitespace-pre-line" style={{ ...body, color: text ? T.ash : needed ? T.alert : T.ashFaint }}>{text || (needed ? "Not answered" : "—")}</div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      )}

      {moveTarget && (
        <MoveTicketModal event={event} booking={moveTarget.booking} name={moveTarget.name} onClose={() => setMoveTarget(null)} />
      )}

      {confirmGrant && (
        <div className="fixed inset-0 flex items-center justify-center px-6" style={{ background: "rgba(0,0,0,0.5)", zIndex: 2000 }} onClick={() => !grantBusy && (setConfirmGrant(null), setGrantError(""))}>
          <div onClick={(e) => e.stopPropagation()} className="w-full p-5" style={{ background: T.panel, borderRadius: 8, maxWidth: 340 }}>
            <div className="text-[15px] font-semibold mb-1" style={{ ...display, color: T.ash }}>Give {confirmGrant.name} a voucher?</div>
            <p className="text-[13px] mb-4" style={{ ...body, color: T.ashDim }}>
              This frees their spot on "{event.title}" and issues them a ${(previewGrantAmountCents / 100).toFixed(2)} voucher, good for a future event at this field — instead of a refund.
            </p>
            <TextField label="Voucher expires on" type="date" value={grantExpiresOn} onChange={setGrantExpiresOn} />
            {grantError && (
              <p className="text-[12px] mb-3" style={{ ...body, color: T.alert }}>{grantError}</p>
            )}
            <div className="flex gap-2">
              <button onClick={() => { setConfirmGrant(null); setGrantError(""); }} disabled={grantBusy} className="flex-1 py-2.5 text-[13px] font-medium transition-transform duration-100 active:scale-95" style={{ ...body, border: `1px solid ${T.line}`, color: T.ashDim, borderRadius: T.rPill }}>
                Never mind
              </button>
              <button onClick={handleConfirmGrant} disabled={grantBusy} className="flex-1 py-2.5 text-[13px] font-semibold transition-transform duration-100 active:scale-95" style={{ ...display, background: T.accent, color: T.onAccent, borderRadius: T.rPill, boxShadow: T.shadowSm, opacity: grantBusy ? 0.6 : 1 }}>
                {grantBusy ? "Issuing…" : "Give Voucher"}
              </button>
            </div>
          </div>
        </div>
      )}

      {selectedSignature && (
        <SignedWaiverModal
          activity={selectedSignature}
          event={event}
          onClose={() => setSelectedSignature(null)}
        />
      )}
    </div>
  );
}

// The fallback for when QR scanning isn't an option — a dead phone, no
// signal to load the code, forgot it entirely. Deliberately searches only
// within this event's own real bookings, not all of Atlas — checking
// someone in only ever makes sense for someone who already has a real
// booking here, the same constraint the scanner itself enforces.
function SignedWaiverModal({ activity, event, onClose }) {
  const signedAtStr = activity.signedAt?.toDate ? activity.signedAt.toDate().toLocaleString() : "";
  // A venue waiver signature (2026-11-28) shows the venue's text.
  const shownWaiver = isVenueSig(activity) ? event?.venueWaiver : event?.waiver;
  const versionMismatch = shownWaiver?.version && activity.waiverVersion && shownWaiver.version !== activity.waiverVersion;

  return (
    <div onClick={onClose} className="fixed inset-0 flex items-end" style={{ background: "rgba(0,0,0,0.5)", zIndex: 1600 }}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-h-[85vh] flex flex-col" style={{ background: T.void, borderTopLeftRadius: 16, borderTopRightRadius: 16 }}>
        <div className="px-5 pt-4 pb-3 flex items-center justify-between" style={{ borderBottom: `1px solid ${T.line}` }}>
          <div>
            <h2 className="text-[16px] font-semibold" style={{ ...display, color: T.ash }}>{isVenueSig(activity) ? "Signed Venue Waiver" : "Signed Waiver"}</h2>
            <p className="text-[11px]" style={{ ...body, color: T.ashFaint }}>{event?.title || "an event"}</p>
          </div>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center transition-transform duration-100 active:scale-90">
            <X size={18} color={T.ashDim} />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4">
          <div className="mb-3 p-3" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
            <div className="text-[14px] font-medium" style={{ ...body, color: T.ash }}>{activity.signedName}</div>
            {signedAtStr && <div className="text-[11px] mt-0.5" style={{ ...mono, color: T.ashFaint }}>{signedAtStr}</div>}
            {(activity.signedVia === "guest_page" || activity.signedVia === "email_link") && (
              <div className="text-[11px] mt-1" style={{ ...body, color: T.ashDim }}>
                {activity.signedVia === "email_link" ? "Signed from the waiver link in their ticket email" : activity.signedByBuyer ? `Signed on guest checkout by ${activity.signedBy || "the buyer"}, who bought this ticket` : "Signed on guest checkout"}
              </div>
            )}
          </div>

          <div className="mb-3 p-3" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
            <div className="flex items-center gap-1.5 mb-1">
              <Check size={13} color={T.good} />
              <div className="text-[12px] font-semibold" style={{ ...display, color: T.ash }}>Proof of signature</div>
            </div>
            <p className="text-[11px]" style={{ ...body, color: T.ashDim }}>
              {activity.signedVia === "email_link"
                ? `${activity.signedName} signed this from the private waiver link Atlas emailed them with their ticket: they scrolled through the full waiver, ticked an explicit agreement box and typed their full name, which had to match the name on their ticket. Atlas recorded the time, IP address and browser. Once created, it can't be edited or deleted by anyone, not them and not Atlas. Whether a specific waiver's wording holds up depends on your state's law; worth a quick check with your own attorney.`
                : activity.signedVia === "guest_page"
                ? `${activity.signedByBuyer ? `${activity.signedBy || "The buyer"} signed this for ${activity.signedName} as part of their order` : `${activity.signedName} signed this`} on the guest checkout page before paying: they scrolled through the full waiver, ticked an explicit agreement box and typed their full name, which had to match the buyer's name on the order. Atlas recorded the time, IP address and browser. Once created, it can't be edited or deleted by anyone, not them and not Atlas. Whether a specific waiver's wording holds up, and whether one adult can sign for another, depends on your state's law; worth a quick check with your own attorney.`
                : <>{activity.signedName}'s name came straight from their own Atlas account, not typed in freehand, and this record only exists because they scrolled through the full waiver and checked an explicit agreement box before submitting. Once created, it can't be edited or deleted by anyone — not them, not Atlas. Under the U.S. ESIGN Act, that's a legally valid electronic signature. Whether a specific waiver's wording holds up is a separate question that depends on your state's law and the waiver's own terms — worth a quick check with your own attorney if it's ever actually tested.</>}
            </p>
          </div>

          {versionMismatch && (
            <div className="mb-3 p-3" style={{ background: "rgba(21,84,184,0.08)", border: `1px solid ${T.accent}`, borderRadius: 6 }}>
              <div className="text-[12px] font-semibold mb-1" style={{ ...display, color: T.ash }}>Edited since this was signed</div>
              <div className="text-[11px]" style={{ ...body, color: T.ashDim }}>
                The waiver text below is the current version — it may not exactly match what {activity.signedName} agreed to at the time.
              </div>
            </div>
          )}

          {!event ? (
            <p className="text-[12px]" style={{ ...body, color: T.ashFaint }}>This event no longer exists.</p>
          ) : shownWaiver?.text ? (
            <div className="p-3 text-[12px] whitespace-pre-wrap" style={{ ...body, background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd, color: T.ashDim }}>
              {shownWaiver.text}
            </div>
          ) : (
            <p className="text-[12px]" style={{ ...body, color: T.ashFaint }}>No waiver text is on file for this event.</p>
          )}
        </div>
      </div>
    </div>
  );
}

// Paper waiver on file (2026-12-07): for a player with no in-app waiver
// signature, staff can record that they signed the paper waiver at the gate
// (a flag on the booking, not a signature). Undo covers a mis-tap.
function PaperWaiverControl({ eventId, booking }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const on = booking.paperWaiver === true;
  const toggle = async () => {
    setBusy(true);
    setError("");
    try {
      await setPaperWaiver(eventId, booking.uid, !on);
    } catch (err) {
      console.error("paper waiver update failed:", err);
      setError("Couldn't save. Try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex items-center gap-2 text-[11px]" style={body}>
      {on && <span style={{ color: T.good }}>✓ Paper waiver on file</span>}
      <button
        onClick={toggle}
        disabled={busy}
        className="font-semibold transition-transform duration-100 active:scale-95"
        style={{ ...body, minHeight: 32, color: on ? T.ashDim : T.accent, opacity: busy ? 0.6 : 1 }}
      >
        {busy ? "…" : on ? "Undo" : "Paper waiver on file"}
      </button>
      {error && <span style={{ color: T.alert }}>{error}</span>}
    </div>
  );
}

function ManualCheckInModal({ event, bookings, signatures, onClose }) {
  const [query, setQuery] = useState("");
  const [busyUid, setBusyUid] = useState(null);
  const [feedback, setFeedback] = useState(null); // { uid, ok, message }
  // Check-in code (2026-10-22): the player — or a dropped-off child — reads
  // out the 8-character code from their confirmation. Looked up server-side
  // (checkInByCode), shown for the owner to confirm, then checked in.
  const [codeInput, setCodeInput] = useState("");
  const [codeBusy, setCodeBusy] = useState(false);
  const [codeResult, setCodeResult] = useState(null); // checkInByCode response
  const [codeMessage, setCodeMessage] = useState(null); // { ok, text }
  const runCode = async (confirm) => {
    setCodeBusy(true);
    setCodeMessage(null);
    try {
      const call = httpsCallable(functions, "checkInByCode");
      const { data } = await call({ eventId: event.id, code: codeInput, confirm });
      if (data.ok && data.preview) {
        setCodeResult(data);
      } else if (data.ok) {
        playFeedbackSound(true);
        setCodeResult(null);
        setCodeInput("");
        setCodeMessage({ ok: true, text: checkInMessage(data, "checked in") });
      } else {
        playFeedbackSound(data.reason === "already-checked-in" ? "already" : "error");
        setCodeResult(data.reason === "already-checked-in" ? data : null);
        setCodeMessage({
          ok: false,
          neutral: data.reason === "already-checked-in",
          text: data.reason === "bad-format" ? "Codes are 8 letters and numbers, like K7MP-Q3XR."
            : data.reason === "already-checked-in" ? alreadyCheckedInMessage(data)
            : "No booking for this event has that code.",
        });
      }
    } catch (err) {
      console.error("checkInByCode failed:", err);
      playFeedbackSound(false);
      setCodeMessage({ ok: false, text: err?.code === "functions/failed-precondition" && err.message ? err.message : "Couldn't check that code — try again." });
    } finally {
      setCodeBusy(false);
    }
  };

  const signedUids = fullySignedUids(signatures, event);
  const nameByUid = new Map(signatures.filter((s) => s.uid).map((s) => [s.uid, s.signedName]));
  // Searches both callsign and real signed name — a field owner might be
  // handed a real name to look up just as often as a callsign, especially
  // since callsigns alone can't be trusted to be unique.
  const matches = bookings.filter((b) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    // Child callsigns too — a parent who isn't playing may have dropped the
    // kids off, and the owner is checking them in by the kid's name.
    const childCallsigns = Array.isArray(b.attendees) ? b.attendees.filter((a) => a?.kind === "minor").map((a) => (a.callsign || "").toLowerCase()) : [];
    return b.callsign.toLowerCase().includes(q) || (nameByUid.get(b.uid) || "").toLowerCase().includes(q) || childCallsigns.some((n) => n.includes(q));
  });

  const handleCheckIn = async (booking) => {
    setBusyUid(booking.uid);
    setFeedback(null);
    try {
      const result = await checkInPlayer(event.id, booking.uid, "name");
      if (result.ok) {
        playFeedbackSound(true);
        setFeedback({ uid: booking.uid, ok: true, message: checkInMessage(result, "checked in") });
      } else {
        playFeedbackSound(result.reason === "already-checked-in" ? "already" : "error");
        setFeedback({ uid: booking.uid, ok: false, neutral: result.reason === "already-checked-in", message: result.reason === "already-checked-in" ? alreadyCheckedInMessage(result) : "Couldn't check in — try again" });
      }
    } catch (err) {
      console.error("manual check-in failed:", err);
      playFeedbackSound(false);
      setFeedback({ uid: booking.uid, ok: false, message: "Couldn't check in — try again" });
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <div onClick={onClose} className="fixed inset-0 flex items-end" style={{ background: "rgba(0,0,0,0.5)", zIndex: 1600 }}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-h-[85vh] flex flex-col" style={{ background: T.void, borderTopLeftRadius: 24, borderTopRightRadius: 24 }}>
        <div className="px-5 pt-4 pb-3 flex items-center justify-between" style={{ borderBottom: `1px solid ${T.line}` }}>
          <div>
            <h2 className="text-[18px] font-bold" style={{ ...body, color: T.ash }}>Check in with code</h2>
            <p className="text-[11px]" style={{ ...body, color: T.ashFaint }}>{event.title}</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="flex items-center justify-center transition-transform duration-100 active:scale-90" style={{ width: 44, height: 44, borderRadius: 12, border: `1.5px solid ${T.line}` }}>
            <X size={18} color={T.ashDim} />
          </button>
        </div>

        <div className="px-5 pt-3">
          <div className="mb-3 p-3" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
            <div className="text-[10px] font-semibold uppercase mb-1.5" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.06em" }}>Check-in code</div>
            <form
              onSubmit={(e) => { e.preventDefault(); if (codeInput.trim() && !codeBusy) runCode(false); }}
              className="flex gap-2"
            >
              <input
                value={codeInput}
                onChange={(e) => { setCodeInput(e.target.value.toUpperCase()); setCodeResult(null); setCodeMessage(null); }}
                placeholder="K7MP-Q3XR"
                autoCapitalize="characters"
                autoFocus
                aria-label="Check-in code"
                autoCorrect="off"
                spellCheck={false}
                maxLength={12}
                className="flex-1 min-w-0 px-3 text-[22px] text-center bg-transparent outline-none placeholder:opacity-30"
                style={{ ...mono, height: 56, letterSpacing: "0.14em", background: T.void, border: `2px solid ${T.ash}`, borderRadius: 12, color: T.ash, boxSizing: "border-box" }}
              />
              <button
                type="submit"
                disabled={codeBusy || !codeInput.trim()}
                className="px-5 text-[14px] font-bold flex-shrink-0 transition-transform duration-100 active:scale-95"
                style={{ ...body, minHeight: 56, background: T.ash, color: T.onAsh, borderRadius: 12, opacity: codeBusy || !codeInput.trim() ? 0.6 : 1 }}
              >
                {codeBusy && !codeResult ? "…" : "Look up"}
              </button>
            </form>
            <p className="text-[12px] mt-2" style={{ ...body, color: T.ashFaint }}>
              8 letters and numbers from the player's ticket or confirmation email. Dashes, spaces and lower case are fine.
            </p>
            {codeResult && (
              <div className="mt-2.5 pt-2.5" style={{ borderTop: `1px solid ${T.line}` }}>
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="text-[14px] font-medium" style={{ ...body, color: T.ash }}>{codeResult.signedName || codeResult.callsign}</div>
                  {codeResult.signedName && <div className="text-[11px]" style={{ ...body, color: T.ashFaint }}>{codeResult.callsign}</div>}
                  {codeResult.guardianPlaying === false && (
                    <span className="text-[9px] font-semibold px-1.5 py-0.5" style={{ ...mono, color: T.alert, border: `1px solid ${T.alert}`, borderRadius: T.rPill }}>PARENT NOT PLAYING</span>
                  )}
                </div>
                {codeResult.waiverSigned !== null && (
                  <div className="text-[11px] mt-0.5" style={{ ...body, color: codeResult.waiverSigned ? T.good : T.alert }}>
                    {codeResult.waiverSigned ? (codeResult.venueWaiverSigned != null ? "✓ Event waiver signed" : "✓ Waiver signed") : (codeResult.venueWaiverSigned != null ? "⚠ No event waiver signature found" : "⚠ No waiver signature found")}
                  </div>
                )}
                {codeResult.venueWaiverSigned != null && (
                  <div className="text-[11px] mt-0.5" style={{ ...body, color: codeResult.venueWaiverSigned ? T.good : T.alert }}>
                    {codeResult.venueWaiverSigned ? "✓ Venue waiver signed" : "⚠ No venue waiver signature found"}
                  </div>
                )}
                {(codeResult.attendees || []).map((a) => (
                  <div key={a.id} className="mt-1.5 pl-2" style={{ borderLeft: `2px solid ${T.line}` }}>
                    <div className="text-[12px] font-medium" style={{ ...body, color: T.ash }}>{a.avatarUrl && <img src={a.avatarUrl} alt="" className="inline-block w-6 h-6 mr-1.5 align-middle" style={{ objectFit: "cover", borderRadius: 999 }} />}{a.fullName} <span style={{ color: T.ashFaint, fontWeight: 400 }}>· {a.callsign}</span></div>
                    <div className="text-[10px]" style={{ ...body, color: T.ashFaint }}>{guardianLine(a)}</div>
                  </div>
                ))}
                {codeResult.ok && codeResult.preview && (
                  <button
                    onClick={() => runCode(true)}
                    disabled={codeBusy}
                    className="mt-3 w-full text-[15px] font-bold transition-transform duration-100 active:scale-95"
                    style={{ ...body, minHeight: 52, background: T.good, color: T.onGood, borderRadius: 12, opacity: codeBusy ? 0.6 : 1 }}
                  >
                    {codeBusy ? "…" : (codeResult.attendees || []).length ? `Check In Party (${(codeResult.guardianPlaying === false ? 0 : 1) + codeResult.attendees.length})` : "Check In"}
                  </button>
                )}
              </div>
            )}
            {codeMessage && (
              <div className="text-[11px] font-medium mt-2" style={{ ...body, color: codeMessage.ok ? T.good : codeMessage.neutral ? T.ash : T.alert }}>{codeMessage.text}</div>
            )}
          </div>
          <div className="text-[10px] font-semibold uppercase mb-2" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.1em" }}>Or find by name</div>
          <div className="relative mb-3">
            <Search size={15} color={T.ashFaint} className="absolute left-3 top-1/2" style={{ transform: "translateY(-50%)" }} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Or search reserved players by name"
              className="w-full pl-9 pr-3 py-2.5 text-[13px] bg-transparent outline-none"
              style={{ ...body, background: T.panel, border: `1px solid ${T.line}`, borderRadius: 6, color: T.ash, boxSizing: "border-box" }}
            />
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-5 pb-5">
          {bookings.length === 0 ? (
            <p className="text-[13px] py-6 text-center" style={{ ...body, color: T.ashFaint }}>No one's reserved yet.</p>
          ) : matches.length === 0 ? (
            <p className="text-[13px] py-6 text-center" style={{ ...body, color: T.ashFaint }}>No reserved player matches that name.</p>
          ) : (
            matches.map((b) => (
              <div key={b.uid} className="mb-2 p-3" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
                <div className="flex items-center justify-between mb-1">
                  <div>
                    <div className="text-[14px] font-medium" style={{ ...body, color: T.ash }}>{nameByUid.get(b.uid) || b.callsign}</div>
                    {nameByUid.get(b.uid) && (
                      <div className="text-[11px]" style={{ ...body, color: T.ashFaint }}>{b.callsign}</div>
                    )}
                  </div>
                  {b.checkedIn ? (
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 flex items-center gap-1" style={{ ...mono, color: T.good, border: `1px solid ${T.good}`, borderRadius: T.rPill }}>
                      <Check size={9} /> CHECKED IN
                    </span>
                  ) : (
                    <button
                      onClick={() => handleCheckIn(b)}
                      disabled={busyUid === b.uid}
                      className="px-4 text-[13px] font-semibold flex-shrink-0 transition-transform duration-100 active:scale-95"
                      style={{ ...body, minHeight: 44, minWidth: 96, background: T.ash, color: T.onAsh, borderRadius: 12, opacity: busyUid === b.uid ? 0.6 : 1 }}
                    >
                      {busyUid === b.uid ? "…" : "Check In"}
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="text-[11px]" style={{ ...body, color: signedUids.has(b.uid) ? T.good : T.alert }}>
                    {signedUids.has(b.uid) ? (hasVenueWaiver(event) && event.waiver ? "✓ Both waivers signed" : "✓ Waiver signed") : (hasVenueWaiver(event) && event.waiver ? "⚠ Missing a waiver signature" : "⚠ No waiver signature found")}
                  </div>
                  {eventNeedsWaivers(event) && (!signedUids.has(b.uid) || b.paperWaiver) && (
                    <PaperWaiverControl eventId={event.id} booking={b} />
                  )}
                  {b.paid && (
                    <div className="text-[11px]" style={{ ...body, color: T.accent }}>
                      ✓ Paid{typeof b.amountPaidCents === "number" ? ` $${(b.amountPaidCents / 100).toFixed(2)}` : ""}
                    </div>
                  )}
                </div>
                {b.guardianPlaying === false && Array.isArray(b.attendees) && (
                  <div className="text-[11px] mt-1" style={{ ...body, color: T.ashDim }}>
                    For {b.attendees.filter((a) => a?.kind === "minor").map((a) => a.callsign || "Child").join(", ")} · parent not playing
                  </div>
                )}
                {(youthPillFlags(b).guardian || youthPillFlags(b).fullFace) && (
                  <div className="text-[11px] font-semibold mt-1" style={{ ...mono, color: T.alert }}>
                    {[youthPillFlags(b).guardian && "GUARDIAN ON SITE", youthPillFlags(b).fullFace && "FULL FACE"].filter(Boolean).join(" · ")}
                  </div>
                )}
                {feedback?.uid === b.uid && (
                  <div className="text-[11px] font-medium mt-1" style={{ ...body, color: feedback.ok ? T.good : feedback.neutral ? T.ash : T.alert }}>{feedback.message}</div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------- Desktop (2026-12-16) ----------
   At 1024px and wider the bottom nav becomes a left rail and the Ops Board
   becomes a grid. Phones and tablets keep the phone layout untouched. */
const DESKTOP_QUERY = "(min-width: 1024px)";
// Overlays that are one short message or choice: a full-width line of text
// would be harder to read, so these stay in a centered column.
const DESK_NARROW = new Set(["claim", "claimWelcome", "crewPrompt", "billing", "payouts", "venueRequest", "newEventChoice"]);
const DESK_HEADS = [];
function useIsDesktop() {
  const [is, setIs] = useState(() => typeof window !== "undefined" && window.matchMedia ? window.matchMedia(DESKTOP_QUERY).matches : false);
  useEffect(() => {
    if (!window.matchMedia) return undefined;
    const mq = window.matchMedia(DESKTOP_QUERY);
    const on = () => setIs(mq.matches);
    on();
    mq.addEventListener ? mq.addEventListener("change", on) : mq.addListener(on);
    return () => (mq.removeEventListener ? mq.removeEventListener("change", on) : mq.removeListener(on));
  }, []);
  return is;
}

// Same tabs as the bottom nav, plus Analytics, which on phones is a row on Home.
function OwnerSideRail({ active, onNavigate, onScan, profile }) {
  const tabs = [
    { key: "dashboard", label: "Home", icon: Home },
    { key: "events", label: "Events", icon: Calendar },
    { key: "roster", label: "Roster", icon: Users },
    { key: "analytics", label: "Analytics", icon: BarChart3 },
    { key: "settings", label: "Settings", icon: Menu },
  ];
  return (
    <nav aria-label="Main" className="flex-shrink-0 flex flex-col gap-1.5 overflow-y-auto" style={{ width: 232, background: T.panel, borderRight: `1px solid ${T.line}`, padding: "24px 14px" }}>
      <div className="flex items-center gap-2.5" style={{ padding: "0 8px 18px" }}>
        {/* The organizer's company logo (uploaded for guest checkout) when they
            have one; otherwise the Atlas "A". (2026-12-16) */}
        {profile?.organizerLogoUrl ? (
          <img src={profile.organizerLogoUrl} alt="" className="flex-shrink-0" style={{ width: 34, height: 34, borderRadius: 10, objectFit: "contain", background: T.panelAlt, border: `1px solid ${T.line}` }} />
        ) : (
          <div className="flex items-center justify-center flex-shrink-0" style={{ width: 34, height: 34, borderRadius: 10, background: T.accent }}>
            <span className="text-[20px] font-bold" style={{ ...cond, color: T.onAccent }}>A</span>
          </div>
        )}
        <div className="min-w-0">
          <div className="text-[18px] font-bold uppercase leading-none" style={{ ...cond, color: T.ash, letterSpacing: "0.02em" }}>{APP_LABEL}</div>
          {/* The event company name (Settings), falling back to the person's name. */}
          {(profile?.organizerName || profile?.name) && <div className="text-[12px] truncate mt-1" style={{ ...body, color: T.ashDim }}>{profile.organizerName || profile.name}</div>}
        </div>
      </div>
      <button onClick={onScan} className="flex items-center justify-center gap-2 text-[14px] font-semibold transition-transform duration-100 active:scale-[0.98]" style={{ ...body, height: 44, borderRadius: 12, background: T.accent, color: T.onAccent, marginBottom: 14 }}>
        <ScanLine size={18} strokeWidth={2.2} /> Scan tickets
      </button>
      {tabs.map((t) => {
        const Icon = t.icon;
        const isActive = active === t.key;
        return (
          <button key={t.key} onClick={() => onNavigate(t.key)} aria-current={isActive ? "page" : undefined} className="flex items-center gap-3 text-left text-[14px] transition-colors duration-100" style={{ ...body, height: 44, padding: "0 12px", borderRadius: 10, background: isActive ? T.tint : "transparent", color: isActive ? T.accent : T.ash, fontWeight: isActive ? 600 : 400 }}>
            <Icon size={18} strokeWidth={2} /> {t.label}
          </button>
        );
      })}
    </nav>
  );
}

/* ---------- Bottom nav ---------- */
// Five equal columns. The center slot is Scan: it opens the camera for
// today's event, or the Roster tab to pick one. The active tab gets a tinted
// pill behind its icon; every tab reserves that space, so nothing shifts.
function OwnerBottomNav({ active, onNavigate, onScan }) {
  const tabs = [
    { key: "dashboard", label: "Home", icon: Home },
    { key: "events", label: "Events", icon: Calendar },
    { key: "scan" },
    { key: "roster", label: "Roster", icon: Users },
    { key: "settings", label: "More", icon: Menu },
  ];
  return (
    <nav
      aria-label="Main"
      className="absolute left-3 right-3"
      style={{ bottom: "calc(12px + env(safe-area-inset-bottom, 0px))", background: T.glassFill, backdropFilter: T.glassBlur, WebkitBackdropFilter: T.glassBlur, border: T.glassBorder, borderRadius: T.rFloat, boxShadow: T.shadowFloat, zIndex: 1000, padding: 6, display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))", alignItems: "center" }}
    >
      {tabs.map((t) => {
        if (t.key === "scan") {
          return (
            <button key="scan" onClick={onScan} aria-label="Scan to check in" className="justify-self-center flex items-center justify-center transition-transform duration-100 active:scale-90" style={{ width: 52, height: 52, borderRadius: 16, background: T.accent }}>
              <ScanLine size={24} color={T.onAccent} strokeWidth={2.2} />
            </button>
          );
        }
        const Icon = t.icon;
        const isActive = active === t.key;
        return (
          <button key={t.key} onClick={() => onNavigate(t.key)} aria-current={isActive ? "page" : undefined} className="flex flex-col items-center justify-center gap-1 transition-transform duration-100 active:scale-90" style={{ height: 56 }}>
            <span className="flex items-center justify-center" style={{ width: 48, height: 28, borderRadius: T.rPill, background: isActive ? T.tint : "transparent" }}>
              <Icon size={20} color={isActive ? T.ash : T.ashFaint} strokeWidth={2} />
            </span>
            <span className="text-[11px] font-semibold leading-none" style={{ ...body, color: isActive ? T.ash : T.ashFaint }}>{t.label}</span>
          </button>
        );
      })}
    </nav>
  );
}

/* ---------- Events hub (top-level tab — all events across every claimed field) ---------- */
function EventsHubScreen({ myFields, events, eventsLoading, onNewEvent, onStartNewEvent, onEditEvent, onOpenOverview, onOpenRoster, deleteEvent, restoreEvent, duplicateEvent, updateEvent, profile, isOrganizer , selectedId = null }) {
  const [tab, setTab] = useState("upcoming");
  const [searchQuery, setSearchQuery] = useState("");
  const [pickerFieldId, setPickerFieldId] = useState(myFields[0]?.id || null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [confirmPublish, setConfirmPublish] = useState(null);
  const [confirmCancel, setConfirmCancel] = useState(null);
  const [cancelError, setCancelError] = useState("");
  const [publishError, setPublishError] = useState("");
  const [expirationDays, setExpirationDays] = useState(365);
  const [busy, setBusy] = useState(false);
  const [menuEv, setMenuEv] = useState(null); // event whose action sheet is open
  const today = localDateStr();
  // An organizer (Major) event has no claimed field — null here is handled by
  // the open/edit handlers in App().
  const fieldFor = (ev) => (ev.isMajor ? null : (myFields.find((f) => f.id === ev.fieldId) || myFields[0]));

  const inTab = (ev, tab) => {
      // A deleted event only ever lives under the Deleted tab, regardless
      // of whatever draft/canceled state it was in when it was deleted —
      // it shouldn't keep cluttering Drafts or Canceled too.
      if (tab === "deleted") return ev.deleted === true;
      if (ev.deleted) return false;
      if (tab === "canceled") return ev.canceled === true;
      if (tab === "drafts") return ev.draft === true;
      if (ev.draft || ev.canceled) return false; // Upcoming/Past are date-based buckets; neither has a real confirmed slot anymore
      if (tab === "upcoming") return (ev.endDate || ev.date) >= today;
      if (tab === "past") return (ev.endDate || ev.date) < today;
      return true;
  };
  const tabCount = (key) => events.filter((ev) => inTab(ev, key)).length;
  const filtered = events
    .filter((ev) => inTab(ev, tab))
    .filter((ev) => !searchQuery.trim() || ev.title.toLowerCase().includes(searchQuery.trim().toLowerCase()));

  // Contextual actions for one event, shown in a bottom sheet.
  const actionsFor = (ev) => {
    const list = [
      { key: "edit", label: "Edit event", icon: Pencil, run: () => onEditEvent(fieldFor(ev), ev) },
      { key: "roster", label: "Roster", icon: Users, run: () => onOpenRoster(ev) },
      { key: "dup", label: "Duplicate", icon: Copy, run: () => handleDuplicate(ev) },
    ];
    if (ev.deleted) {
      list.push({ key: "restore", label: "Restore", icon: RotateCcw, run: () => restoreEvent(ev.id) });
      return list;
    }
    if (ev.draft) list.push({ key: "publish", label: "Publish", icon: Check, run: () => setConfirmPublish(ev) });
    // Unpublish (2026-11-28): back to a draft, hidden from players. Only
    // before anyone books — after that, Cancel event is the way out.
    if (!ev.draft && !ev.canceled && (ev.bookedCount || 0) === 0) list.push({ key: "unpublish", label: "Unpublish", icon: RotateCcw, run: () => updateEvent(ev.id, { draft: true }) });
    if (ev.canceled) list.push({ key: "reactivate", label: "Reactivate", icon: RotateCcw, run: () => updateEvent(ev.id, { canceled: false, canceledAt: null }) });
    if (!ev.draft && !ev.canceled) list.push({ key: "cancel", label: "Cancel event", icon: Ban, danger: true, run: () => { setConfirmCancel(ev); setExpirationDays(profile?.voucherExpirationDays || 365); } });
    list.push({ key: "delete", label: "Delete", icon: Trash2, danger: true, run: () => setConfirmDelete(ev) });
    return list;
  };

  const handleDuplicate = async (ev) => {
    const newId = await duplicateEvent(ev);
    onEditEvent(fieldFor(ev), { ...ev, id: newId, title: `${ev.title} (Copy)`, date: "", draft: true, ...(ev.isMajor ? { bookedCount: 0 } : {}) });
  };

  const handleNew = () => {
    if (isOrganizer) { onStartNewEvent(); return; }
    const field = myFields.find((f) => f.id === pickerFieldId) || myFields[0];
    if (field) onNewEvent(field);
  };

  const handleConfirmDelete = async () => {
    setBusy(true);
    try {
      await deleteEvent(confirmDelete.id);
      setConfirmDelete(null);
    } finally {
      setBusy(false);
    }
  };

  // Distinct from delete — keeps the event as a real record (bookings,
  // waiver signatures, and history all stay intact), just marks it as no
  // longer actually happening. Players who booked or favorited it see a
  // real "canceled" state instead of the event just quietly vanishing.
  //
  // Routed through the cancelEventWithVouchers Cloud Function rather than
  // a plain updateEvent — canceling isn't just a flag flip anymore: any
  // player who already paid needs a real voucher issued (not a Stripe
  // refund — see cancelEventWithVouchers for why), and everyone who
  // reserved needs an in-app notice, both of which have to happen
  // server-side with the Admin SDK since they write into other players'
  // own data.
  const handleConfirmCancel = async () => {
    setBusy(true);
    setCancelError("");
    try {
      const cancelWithVouchers = httpsCallable(functions, "cancelEventWithVouchers");
      await cancelWithVouchers({ eventId: confirmCancel.id, voucherExpirationDays: Number(expirationDays) || 365 });
      setConfirmCancel(null);
    } catch (err) {
      console.error("cancelEventWithVouchers failed:", err);
      setCancelError("Couldn't cancel this event — try again, or reach out on Discord if it keeps happening.");
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmPublish = async () => {
    // Organizer events: same gates as the Publish button inside the editor —
    // a draft saved before the venue was filled in (or before payouts were
    // set up) must not go live through this shortcut. Field events are
    // untouched.
    const pev = confirmPublish;
    if (pev.isMajor) {
      if (!pev.date || !pev.venueName || !pev.address || !pev.venueCity || !pev.venueState) {
        setPublishError("This draft is missing a date or venue details — open it with the pencil button and finish those first.");
        return;
      }
      if (!profile?.payoutsEnabled) {
        setPublishError("Set up payouts to publish (Dashboard → Set up payouts). Every Atlas Major event needs payouts set up before it goes live, including free events. You can still save it as a draft.");
        return;
      }
    }
    setPublishError("");
    setBusy(true);
    try {
      // Majors publish through the server, which may send the event to its
      // venue for approval instead (2026-11-28).
      if (pev.isMajor) {
        const res = await httpsCallable(functions, "publishMajorEvent")({ eventId: pev.id });
        if (res.data?.status === "pending") {
          setPublishError(`Sent to ${res.data.fieldName || "the venue"} for approval. It goes live once they approve.`);
          return;
        }
      } else {
        await updateEvent(confirmPublish.id, { draft: false });
      }
      setConfirmPublish(null);
    } catch (err) {
      setPublishError(err?.message || "Couldn't publish — try again.");
    } finally {
      setBusy(false);
    }
  };

  const chip = (active) => ({ ...body, minHeight: 44, padding: "0 14px", borderRadius: T.rPill, border: `1px solid ${active ? T.ash : T.line}`, background: active ? T.ash : "transparent", color: active ? T.onAsh : T.ashDim });
  const mainTabs = [["upcoming", "Upcoming"], ["drafts", "Drafts"], ["past", "Past"]];
  const moreTabs = [["canceled", "Canceled"], ["deleted", "Deleted"]];
  const canCreate = !(myFields.length === 0 && !isOrganizer);

  return (
    <div className="h-full overflow-y-auto" style={{ ...flatBg, paddingBottom: 120 }}>
      <div className="px-5 pt-6 pb-2 flex items-center justify-between gap-3">
        <div className="text-[34px] font-bold uppercase leading-none" style={{ ...cond, color: T.ash }}>Events</div>
        {canCreate && (
          <button onClick={handleNew} className="flex items-center gap-1.5 px-4 text-[14px] font-semibold flex-shrink-0 transition-transform duration-100 active:scale-95" style={{ ...body, minHeight: 44, borderRadius: 12, background: T.accent, color: T.onAccent }}>
            <Plus size={16} strokeWidth={2.4} /> New
          </button>
        )}
      </div>

      <div className="px-4">
        {!canCreate ? (
          <div className="mt-2 mb-3 p-6 flex flex-col items-center text-center" style={{ background: T.panel, border: `1px solid ${T.line}`, borderRadius: T.rCard }}>
            <Calendar size={22} color={T.ashDim} className="mb-2" />
            <div className="text-[14px] font-semibold" style={{ ...body, color: T.ash }}>Claim a field first</div>
            <p className="text-[12px]" style={{ ...body, color: T.ashDim }}>You'll need a field before you can create events.</p>
          </div>
        ) : myFields.length > 1 && !isOrganizer && (
          <div className="mt-2 mb-1">
            <div className="text-[10px] font-semibold uppercase mb-2" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.1em" }}>New events go to</div>
            <div className="flex gap-2 flex-wrap">
              {myFields.map((fld) => (
                <button
                  key={fld.id}
                  onClick={() => setPickerFieldId(fld.id)}
                  className="text-[13px] font-semibold transition-transform duration-100 active:scale-95"
                  style={{ ...body, minHeight: 40, padding: "0 14px", border: `1px solid ${pickerFieldId === fld.id ? T.accent : T.line}`, background: pickerFieldId === fld.id ? T.accent : "transparent", color: pickerFieldId === fld.id ? T.onAccent : T.ashDim, borderRadius: T.rPill }}
                >
                  {fld.name}
                </button>
              ))}
            </div>
          </div>
        )}

        <label className="mt-3 flex items-center gap-2.5 px-3.5" style={{ minHeight: 46, background: T.panel, border: `1px solid ${T.line}`, borderRadius: 12 }}>
          <Search size={16} color={T.ashFaint} />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search events"
            aria-label="Search events"
            className="flex-1 min-w-0 text-[14px] bg-transparent outline-none"
            style={{ ...body, color: T.ash }}
          />
        </label>

        <div className="flex items-center gap-2 mt-3 -mx-4 px-4 overflow-x-auto" style={{ scrollbarWidth: "none" }}>
          {[...mainTabs, ...moreTabs].map(([key, label]) => (
            <button key={key} onClick={() => setTab(key)} className="inline-flex items-center gap-1.5 text-[13px] font-semibold whitespace-nowrap flex-shrink-0 transition-transform duration-100 active:scale-95" style={chip(tab === key)}>
              {label}<span style={{ opacity: 0.6 }}>{tabCount(key)}</span>
            </button>
          ))}
        </div>

        <div className="mt-4 flex flex-col gap-2.5">
          {eventsLoading ? (
            <div className="text-[13px] py-6 text-center" style={{ ...body, color: T.ashFaint }}>Loading…</div>
          ) : filtered.length === 0 ? (
            <div className="text-[13px] py-6 text-center" style={{ ...body, color: T.ashFaint }}>Nothing here yet.</div>
          ) : (
            filtered.map((ev) => {
              const muted = ev.draft || ev.deleted || ev.canceled;
              return (
                <div key={ev.id} className="relative" style={{ background: T.panel, border: `1px ${ev.draft ? "dashed" : "solid"} ${ev.id === selectedId ? T.accent : T.line}`, borderRadius: T.rCard }}>
                  <button onClick={() => onOpenOverview(fieldFor(ev), ev)} className="w-full text-left transition-transform duration-100 active:scale-[0.99]" style={{ padding: "12px 56px 14px 12px" }}>
                    <span className="flex items-center gap-3">
                      <DateBlock date={ev.date} muted={muted} />
                      <span className="flex-1 min-w-0">
                        <span className="flex items-center gap-2 flex-wrap">
                          {eventStatusPill(ev, today)}
                          <span className="text-[12px] font-semibold" style={{ ...body, color: T.ashDim }}>{displayPrice(ev.price)}</span>
                        </span>
                        <span className="block text-[16px] font-semibold mt-1.5 truncate" style={{ ...body, color: muted ? T.ashDim : T.ash }}>{ev.title || "Untitled event"}</span>
                      </span>
                    </span>
                    <span className="block text-[12px] mt-2.5" style={{ ...body, color: T.ashFaint }}>
                      {ev.fieldName || ev.venueName} · {ev.date || "No date set"}{ev.endDate ? ` – ${ev.endDate}` : ""}{ev.startTime ? ` · ${formatTimeStr(ev.startTime)}` : ""}{ev.endTime ? ` – ${formatTimeStr(ev.endTime)}` : ""}
                    </span>
                    {(typeof ev.maxCapacity === "number" || ev.interestCount > 0) && (
                      <span className="block mt-2.5">
                        <CapacityBar booked={ev.bookedCount} cap={typeof ev.maxCapacity === "number" ? ev.maxCapacity : null} />
                        <span className="flex justify-between mt-2 text-[12px]" style={{ ...body, color: T.ashDim }}>
                          <span>{typeof ev.maxCapacity === "number" ? `${ev.bookedCount || 0}/${ev.maxCapacity} booked` : `${ev.bookedCount || 0} booked`}</span>
                          {ev.interestCount > 0 && <span>{ev.interestCount} interested</span>}
                        </span>
                      </span>
                    )}
                  </button>
                  <button
                    onClick={() => setMenuEv(ev)}
                    aria-label={`Actions for ${ev.title || "this event"}`}
                    className="absolute flex items-center justify-center transition-transform duration-100 active:scale-90"
                    style={{ top: 18, right: 6, width: 44, height: 44, borderRadius: 12 }}
                  >
                    <MoreHorizontal size={20} color={T.ashDim} />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>

      {menuEv && (
        <div className="fixed inset-0 flex items-end" style={{ background: "rgba(0,0,0,0.55)", zIndex: 2000 }} onClick={() => setMenuEv(null)}>
          <div
            role="dialog"
            aria-label={`Actions for ${menuEv.title || "this event"}`}
            onClick={(e) => e.stopPropagation()}
            className="w-full"
            style={{ background: T.panel, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: "10px 12px calc(16px + env(safe-area-inset-bottom, 0px))" }}
          >
            <div style={{ width: 40, height: 5, borderRadius: 3, background: T.line, margin: "0 auto 10px" }} />
            <div className="px-3 pb-2 text-[13px] font-semibold truncate" style={{ ...body, color: T.ashDim }}>{menuEv.title || "Untitled event"}</div>
            {actionsFor(menuEv).map((a) => {
              const Icon = a.icon;
              return (
                <button
                  key={a.key}
                  onClick={() => { const ev = menuEv; setMenuEv(null); a.run(ev); }}
                  className="w-full flex items-center gap-3 text-left px-3 transition-transform duration-100 active:scale-[0.99]"
                  style={{ minHeight: 52, borderRadius: 12, color: a.danger ? T.alert : T.ash }}
                >
                  <Icon size={18} />
                  <span className="text-[15px] font-medium" style={body}>{a.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {confirmCancel && (
        <div className="fixed inset-0 flex items-center justify-center px-6" style={{ background: "rgba(0,0,0,0.5)", zIndex: 2000 }} onClick={() => !busy && (setConfirmCancel(null), setCancelError(""))}>
          <div onClick={(e) => e.stopPropagation()} className="w-full p-5" style={{ background: T.panel, borderRadius: 8, maxWidth: 340 }}>
            <div className="text-[15px] font-semibold mb-1" style={{ ...display, color: T.ash }}>Cancel this event?</div>
            <p className="text-[13px] mb-4" style={{ ...body, color: T.ashDim }}>
              {profile?.noCancelVouchers
                ? <>"{confirmCancel.title}" will be marked canceled. Anyone who reserved or favorited it will see that, and players get a notice that you'll contact them about their ticket. No vouchers are issued: refunds are up to you.</>
                : <>"{confirmCancel.title}" will be marked canceled — anyone who reserved or favorited it will see that. Any player who already paid for a ticket gets a digital voucher, good for a future event {confirmCancel.isMajor ? "you run" : "at this field"}, instead of a refund. This keeps the real record, unlike delete, and can be reversed by editing the event again.</>}
            </p>
            {!profile?.noCancelVouchers && <label className="block mb-4">
              <span className="block text-[11px] font-semibold uppercase mb-1" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.04em" }}>Vouchers expire after (days)</span>
              <input
                type="number"
                min="1"
                max="3650"
                value={expirationDays}
                onChange={(e) => setExpirationDays(e.target.value)}
                disabled={busy}
                className="w-full px-3 py-2 text-[13px]"
                style={{ ...body, color: T.ash, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 6 }}
              />
            </label>}
            {cancelError && (
              <p className="text-[12px] mb-3" style={{ ...body, color: T.alert }}>{cancelError}</p>
            )}
            <div className="flex gap-2">
              <button onClick={() => { setConfirmCancel(null); setCancelError(""); }} disabled={busy} className="flex-1 py-2.5 text-[13px] font-medium transition-transform duration-100 active:scale-95" style={{ ...body, border: `1px solid ${T.line}`, color: T.ashDim, borderRadius: T.rPill }}>
                Never mind
              </button>
              <button onClick={handleConfirmCancel} disabled={busy} className="flex-1 py-2.5 text-[13px] font-semibold transition-transform duration-100 active:scale-95" style={{ ...display, background: T.alert, color: T.onAlert, borderRadius: T.rPill, boxShadow: T.shadowSm, opacity: busy ? 0.6 : 1 }}>
                {busy ? "Canceling…" : "Cancel Event"}
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmDelete && (
        <div className="fixed inset-0 flex items-center justify-center px-6" style={{ background: "rgba(0,0,0,0.5)", zIndex: 2000 }} onClick={() => !busy && setConfirmDelete(null)}>
          <div onClick={(e) => e.stopPropagation()} className="w-full p-5" style={{ background: T.panel, borderRadius: 8, maxWidth: 340 }}>
            <div className="text-[15px] font-semibold mb-1" style={{ ...display, color: T.ash }}>Delete this event?</div>
            <p className="text-[13px] mb-4" style={{ ...body, color: T.ashDim }}>
              "{confirmDelete.title}" will move to the Deleted tab — bookings, revenue, and waiver history stay intact, and you can restore it later if this was a mistake.
            </p>
            <div className="flex gap-2">
              <button onClick={() => setConfirmDelete(null)} disabled={busy} className="flex-1 py-2.5 text-[13px] font-medium transition-transform duration-100 active:scale-95" style={{ ...body, border: `1px solid ${T.line}`, color: T.ashDim, borderRadius: T.rPill }}>
                Cancel
              </button>
              <button onClick={handleConfirmDelete} disabled={busy} className="flex-1 py-2.5 text-[13px] font-semibold transition-transform duration-100 active:scale-95" style={{ ...display, background: T.alert, color: T.onAlert, borderRadius: T.rPill, boxShadow: T.shadowSm, opacity: busy ? 0.6 : 1 }}>
                {busy ? "Deleting…" : "Delete Event"}
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmPublish && (
        <div className="fixed inset-0 flex items-center justify-center px-6" style={{ background: "rgba(0,0,0,0.5)", zIndex: 2000 }} onClick={() => !busy && (setConfirmPublish(null), setPublishError(""))}>
          <div onClick={(e) => e.stopPropagation()} className="w-full p-5" style={{ background: T.panel, borderRadius: 8, maxWidth: 340 }}>
            <div className="text-[15px] font-semibold mb-1" style={{ ...display, color: T.ash }}>Publish this event?</div>
            <p className="text-[13px] mb-4" style={{ ...body, color: T.ashDim }}>
              "{confirmPublish.title}" will become visible to players immediately.
            </p>
            {publishError && (
              <p className="text-[12px] mb-3" style={{ ...body, color: T.alert }}>{publishError}</p>
            )}
            <div className="flex gap-2">
              <button onClick={() => { setConfirmPublish(null); setPublishError(""); }} disabled={busy} className="flex-1 py-2.5 text-[13px] font-medium transition-transform duration-100 active:scale-95" style={{ ...body, border: `1px solid ${T.line}`, color: T.ashDim, borderRadius: T.rPill }}>
                Cancel
              </button>
              <button onClick={handleConfirmPublish} disabled={busy} className="flex-1 py-2.5 text-[13px] font-semibold transition-transform duration-100 active:scale-95" style={{ ...display, background: T.good, color: T.onGood, borderRadius: T.rPill, boxShadow: T.shadowSm, opacity: busy ? 0.6 : 1 }}>
                {busy ? "Publishing…" : "Publish"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- Roster hub (top-level tab — pick an event, then see who's signed) ---------- */
function RosterHubScreen({ events, eventsLoading, onOpenRoster, onOpenCheckIn }) {
  const today = localDateStr();
  const published = [...events].filter((e) => !e.draft && !e.deleted);
  const isLive = (e) => !e.canceled && e.date && e.date <= today && (e.endDate || e.date) >= today;
  const live = published.filter(isLive);
  const rest = published.filter((e) => !isLive(e)).sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  const card = { background: T.panel, border: `1px solid ${T.line}`, borderRadius: T.rCard };

  return (
    <div className="h-full overflow-y-auto" style={{ ...flatBg, paddingBottom: 120 }}>
      <div className="px-5 pt-6 pb-2">
        <div className="text-[34px] font-bold uppercase leading-none" style={{ ...cond, color: T.ash }}>Roster</div>
        <p className="text-[13px] mt-2" style={{ ...body, color: T.ashDim }}>Pick an event to check players in, or to see who's booked and signed the waiver.</p>
      </div>

      <div className="px-4">
        {eventsLoading ? (
          <div className="text-[13px] py-6 text-center" style={{ ...body, color: T.ashFaint }}>Loading…</div>
        ) : published.length === 0 ? (
          <div className="text-[13px] py-6 text-center" style={{ ...body, color: T.ashFaint }}>No published events yet.</div>
        ) : (
          <>
            {live.length > 0 && (
              <>
                <SectionHead title="Today" />
                <div className="flex flex-col gap-2 desk-tiles">
                  {live.map((ev) => (
                    <div key={ev.id} style={{ ...card, border: `1px solid ${T.accent}`, padding: 12 }}>
                      <button onClick={() => onOpenRoster(ev)} className="w-full flex items-center gap-3 text-left">
                        <DateBlock date={ev.date} />
                        <span className="flex-1 min-w-0">
                          <span className="block text-[15px] font-semibold truncate" style={{ ...body, color: T.ash }}>{ev.title}</span>
                          <span className="block text-[12px]" style={{ ...body, color: T.ashDim }}>{ev.bookedCount || 0} booked · {ev.fieldName || ev.venueName}</span>
                        </span>
                      </button>
                      <div className="flex gap-2 mt-3">
                        <button onClick={() => onOpenCheckIn(ev)} className="flex-1 flex items-center justify-center gap-2 text-[14px] font-semibold transition-transform duration-100 active:scale-[0.98]" style={{ ...body, minHeight: 48, borderRadius: 12, background: T.accent, color: T.onAccent }}>
                          <ScanLine size={18} /> Scan tickets
                        </button>
                        <button onClick={() => onOpenRoster(ev)} className="px-5 text-[14px] font-semibold transition-transform duration-100 active:scale-[0.98]" style={{ ...body, minHeight: 48, borderRadius: 12, border: `1px solid ${T.line}`, color: T.ash }}>
                          Roster
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
            {rest.length > 0 && (
              <>
                <SectionHead title={live.length > 0 ? "Other events" : "Events"} />
                <div className="flex flex-col gap-2 desk-tiles">
                  {rest.map((ev) => (
                    <button
                      key={ev.id}
                      onClick={() => onOpenRoster(ev)}
                      className="w-full flex items-center gap-3 text-left transition-transform duration-100 active:scale-[0.98]"
                      style={{ ...card, padding: "10px 14px 10px 10px" }}
                    >
                      <DateBlock date={ev.date} muted={(ev.endDate || ev.date) < today || ev.canceled} />
                      <span className="flex-1 min-w-0">
                        <span className="block text-[14px] font-semibold truncate" style={{ ...body, color: T.ash }}>{ev.title}</span>
                        <span className="block text-[12px] truncate" style={{ ...body, color: T.ashFaint }}>
                          {ev.fieldName || ev.venueName}{ev.canceled ? " · canceled" : (ev.endDate || ev.date) >= today ? "" : " · past"}
                        </span>
                      </span>
                      <ChevronRight size={16} color={T.ashFaint} />
                    </button>
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// A once-a-year recap, Wrapped-style: one full-screen card per stat,
// tapped or swiped through. Computes its own data on open (via the same
// useOwnerFinancials / useOwnerReservationStats hooks Analytics already
// uses) rather than a stored summary doc — reusing the exact trade-off
// already accepted there (a real Firestore-read cost each time this
// opens, paid once a year). Combined across every field this owner runs,
// not broken out per field, per Michael. No real drag-swipe gesture —
// tap zones plus visible arrow buttons, same idiom as the player app's
// own version of this screen (and PatchesScreen's lightbox before that).
// Same fixed blue treatment and animation set as the player app's
// identical recap (no shared code between the two apps, so duplicated
// rather than imported) — a deliberate special-occasion look, same
// reasoning as the dashboard banner's own fixed gradient.
const YEAR_IN_REVIEW_KEYFRAMES = `
@keyframes yirBgShift {
  0%, 100% { background-position: 0% 50%; }
  50% { background-position: 100% 50%; }
}
@keyframes yirCardIn {
  0% { opacity: 0; transform: translateY(14px); }
  100% { opacity: 1; transform: translateY(0); }
}
@keyframes yirNumberPop {
  0% { transform: scale(0.5); opacity: 0; }
  60% { transform: scale(1.08); opacity: 1; }
  100% { transform: scale(1); opacity: 1; }
}
@keyframes yirGlow {
  0%, 100% { text-shadow: 0 0 18px rgba(255,255,255,0.25); }
  50% { text-shadow: 0 0 34px rgba(255,255,255,0.55); }
}
@keyframes yirDotFill {
  0% { transform: scaleX(0); }
  100% { transform: scaleX(1); }
}
@keyframes yirSparkOut {
  0% { transform: translateY(0) scale(1); opacity: 1; }
  70% { opacity: 1; }
  100% { transform: translateY(-72px) scale(0.3); opacity: 0; }
}
@keyframes yirConfettiFall {
  0% { transform: translateY(0) rotate(0deg); opacity: 0; }
  10% { opacity: 1; }
  100% { transform: translateY(380px) rotate(320deg); opacity: 0; }
}
@keyframes yirTwinkle {
  0%, 100% { opacity: 0; transform: scale(0.6); }
  50% { opacity: 1; transform: scale(1.15); }
}
`;

// Three small, hand-rolled flourishes (no canvas, no new dependency) —
// sprinkled across cards rather than on every one, so the effect stays a
// surprise rather than becoming visual noise. Identical to the player
// app's own version (no shared code between the two apps). "fireworks"
// marks the two big moments (the open and the sendoff); "confetti" and
// "sparkle" alternate across the stat cards in between for variety.
function YearInReviewEffect({ kind }) {
  if (kind === "fireworks") {
    const sparks = 14;
    const colors = ["#FFFFFF", "#FFD54A", "#7EC8FF", "#FF8AC8"];
    return (
      <>
        {Array.from({ length: sparks }).map((_, i) => {
          const angle = (360 / sparks) * i;
          const color = colors[i % colors.length];
          const delay = 0.05 + (i % 4) * 0.05;
          return (
            <div key={i} className="absolute top-[38%] left-1/2" style={{ transform: `rotate(${angle}deg)` }}>
              <div
                style={{
                  width: 5, height: 5, borderRadius: 999, background: color,
                  boxShadow: `0 0 6px ${color}`,
                  animation: `yirSparkOut 1.1s ease-out ${delay}s both`,
                }}
              />
            </div>
          );
        })}
      </>
    );
  }
  if (kind === "confetti") {
    const pieces = 16;
    const colors = ["#FFD54A", "#7EC8FF", "#FF8AC8", "#8AFFC1", "#FFFFFF"];
    return (
      <>
        {Array.from({ length: pieces }).map((_, i) => {
          const left = (i * 61) % 100;
          const color = colors[i % colors.length];
          const duration = 2.4 + (i % 5) * 0.35;
          const delay = (i % 8) * 0.18;
          return (
            <div
              key={i}
              className="absolute -top-4"
              style={{ left: `${left}%`, width: 6, height: 10, background: color, borderRadius: 1, animation: `yirConfettiFall ${duration}s linear ${delay}s infinite` }}
            />
          );
        })}
      </>
    );
  }
  if (kind === "sparkle") {
    const spots = [
      { top: "18%", left: "20%" }, { top: "22%", left: "78%" },
      { top: "68%", left: "16%" }, { top: "72%", left: "82%" },
      { top: "10%", left: "50%" },
    ];
    return (
      <>
        {spots.map((pos, i) => (
          <div key={i} className="absolute" style={{ ...pos, fontSize: 16, color: "#FFFFFF", animation: `yirTwinkle 1.8s ease-in-out ${i * 0.3}s infinite` }}>
            ✦
          </div>
        ))}
      </>
    );
  }
  return null;
}

// intro/closing always get the big fireworks moment; everything in
// between alternates between the two lighter effects so no two adjacent
// stat cards look the same.
function effectForCard(card, index) {
  if (card.intro || card.closing) return "fireworks";
  return index % 2 === 1 ? "sparkle" : "confetti";
}

function OwnerYearInReviewScreen({ onBack, events, year }) {
  const [index, setIndex] = useState(0);
  const published = events.filter((e) => !e.draft && !e.deleted);
  const { records, financialsLoading } = useOwnerFinancials(published);
  const { reservationBookings, reservationStatsLoading } = useOwnerReservationStats(published);
  const loading = financialsLoading || reservationStatsLoading;

  const yearStr = String(year);
  const today = localDateStr();

  const eventsHosted = published.filter((e) => (e.endDate || e.date || "").slice(0, 4) === yearStr).length;

  const yearBookings = reservationBookings.filter((b) => b.bookedAt?.toDate && b.bookedAt.toDate().getFullYear() === year);
  const totalReservations = yearBookings.length;

  const yearRevenueCents = records
    .filter((r) => r.bookedAt?.toDate && r.bookedAt.toDate().getFullYear() === year)
    .reduce((sum, r) => sum + r.netCents, 0);

  const pastYearBookings = reservationBookings.filter(
    (b) => (b.eventDate || "").slice(0, 4) === yearStr && (b.eventDate || "") < today
  );
  const checkInRate = pastYearBookings.length > 0
    ? (pastYearBookings.filter((b) => b.checkedIn).length / pastYearBookings.length) * 100
    : null;

  // Classified against the owner's FULL booking history (see
  // classifyReturning's own comment), then narrowed down to just this
  // year's bookings for the year's returning-share.
  const classified = classifyReturning(reservationBookings).filter(
    (b) => b.bookedAt?.toDate && b.bookedAt.toDate().getFullYear() === year
  );
  const returningRate = classified.length > 0
    ? (classified.filter((b) => b.isReturning).length / classified.length) * 100
    : null;

  const cards = [
    { intro: true, title: String(year), subtitle: "Your Year in Review" },
    { big: eventsHosted, label: eventsHosted === 1 ? "Event Hosted" : "Events Hosted" },
    { big: totalReservations, label: totalReservations === 1 ? "Reservation" : "Reservations", sub: "Paid and free bookings combined" },
    { big: `$${(yearRevenueCents / 100).toFixed(2)}`, label: "Collected", sub: "Your share, after Atlas's booking fee" },
    checkInRate != null && { big: `${checkInRate.toFixed(0)}%`, label: "Check-In Rate", sub: "Across this year's past events" },
    returningRate != null && { big: `${returningRate.toFixed(0)}%`, label: "Returning Players", sub: "Of this year's reservations" },
    { closing: true, title: "See You Out There", subtitle: `Here's to an even bigger ${year + 1}.` },
  ].filter(Boolean);

  const isFirst = index === 0;
  const isLast = index === cards.length - 1;
  const goNext = () => (isLast ? onBack() : setIndex((i) => Math.min(i + 1, cards.length - 1)));
  const goPrev = () => { if (!isFirst) setIndex((i) => i - 1); };
  const card = cards[Math.min(index, cards.length - 1)];

  if (loading) {
    return (
      <div
        className="h-full w-full flex items-center justify-center"
        style={{ background: "linear-gradient(135deg, #1554B8, #0B2E5C, #1554B8)", backgroundSize: "200% 200%", animation: "yirBgShift 10s ease-in-out infinite" }}
      >
        <div className="text-[13px]" style={{ ...body, color: "rgba(255,255,255,0.7)" }}>Loading your year…</div>
      </div>
    );
  }

  return (
    <div
      className="h-full w-full relative overflow-hidden"
      style={{ background: "linear-gradient(135deg, #1554B8, #0B2E5C, #1554B8)", backgroundSize: "200% 200%", animation: "yirBgShift 10s ease-in-out infinite" }}
    >
      <style>{YEAR_IN_REVIEW_KEYFRAMES}</style>
      <div className="absolute top-6 left-6 right-16 flex gap-1.5 z-20">
        {cards.map((_, i) => (
          <div key={i} className="flex-1 h-1 overflow-hidden" style={{ borderRadius: 999, background: "rgba(255,255,255,0.25)" }}>
            <div
              key={i === index ? `active-${index}` : i < index ? "done" : "todo"}
              className="h-full w-full"
              style={{
                borderRadius: 999,
                background: "#FFFFFF",
                transformOrigin: "left",
                transform: i <= index ? "scaleX(1)" : "scaleX(0)",
                animation: i === index ? "yirDotFill 0.4s ease-out" : "none",
              }}
            />
          </div>
        ))}
      </div>
      <button
        onClick={onBack}
        className="absolute top-5 right-5 w-10 h-10 flex items-center justify-center z-20 transition-transform duration-100 active:scale-90"
        style={{ background: "rgba(255,255,255,0.12)", borderRadius: 999 }}
      >
        <X size={18} color="#FFFFFF" />
      </button>

      <button onClick={goPrev} className="absolute left-0 top-0 bottom-0 w-1/3 z-10" aria-label="Previous" style={{ background: "transparent" }} />
      <button onClick={goNext} className="absolute right-0 top-0 bottom-0 w-2/3 z-10" aria-label="Next" style={{ background: "transparent" }} />

      <div
        key={index}
        className="h-full w-full flex flex-col items-center justify-center px-8 text-center relative z-0"
        style={{ pointerEvents: "none", animation: "yirCardIn 0.4s ease-out" }}
      >
        <div className="absolute inset-0 overflow-hidden" style={{ zIndex: 0 }}>
          <YearInReviewEffect kind={effectForCard(card, index)} />
        </div>
        <div className="relative flex flex-col items-center" style={{ zIndex: 1 }}>
          {card.intro && (
            <>
              <div className="text-[15px] font-semibold uppercase mb-2" style={{ ...body, color: "rgba(255,255,255,0.6)", letterSpacing: "0.08em" }}>Atlas</div>
              <div className="text-[56px] font-bold leading-none mb-3" style={{ ...display, color: "#FFFFFF", animation: "yirNumberPop 0.55s cubic-bezier(0.34,1.56,0.64,1)" }}>{card.title}</div>
              <div className="text-[18px]" style={{ ...body, color: "rgba(255,255,255,0.85)" }}>{card.subtitle}</div>
            </>
          )}
          {card.closing && (
            <>
              <div className="text-[26px] font-bold mb-3" style={{ ...display, color: "#FFFFFF" }}>{card.title}</div>
              <div className="text-[16px]" style={{ ...body, color: "rgba(255,255,255,0.85)" }}>{card.subtitle}</div>
            </>
          )}
          {!card.intro && !card.closing && (
            <>
              <div
                className="text-[64px] font-bold leading-none mb-3"
                style={{ ...display, color: "#FFFFFF", animation: "yirNumberPop 0.55s cubic-bezier(0.34,1.56,0.64,1), yirGlow 2.4s ease-in-out infinite 0.55s" }}
              >
                {card.big}
              </div>
              <div className="text-[20px] font-semibold mb-2" style={{ ...display, color: "#FFFFFF" }}>{card.label}</div>
              {card.sub && <div className="text-[14px]" style={{ ...body, color: "rgba(255,255,255,0.7)" }}>{card.sub}</div>}
            </>
          )}
        </div>
      </div>

      {!isFirst && (
        <button
          onClick={goPrev}
          className="absolute left-3 w-11 h-11 flex items-center justify-center z-20 transition-transform duration-100 active:scale-90"
          style={{ background: "rgba(255,255,255,0.15)", borderRadius: 999, top: "50%", transform: "translateY(-50%)" }}
        >
          <ChevronLeft size={22} color="#FFFFFF" />
        </button>
      )}
      <button
        onClick={goNext}
        className="absolute right-3 w-11 h-11 flex items-center justify-center z-20 transition-transform duration-100 active:scale-90"
        style={{ background: "rgba(255,255,255,0.15)", borderRadius: 999, top: "50%", transform: "translateY(-50%)" }}
      >
        <ChevronRight size={22} color="#FFFFFF" />
      </button>
    </div>
  );
}

/* ---------- Settings ---------- */
// Ceil rather than floor/round — someone with 6 hours left on their trial
// should see "1 day left," not "0 days left" (which reads as "already
// over" and undersells how much notice they actually have).
function daysLeft(date) {
  return Math.max(0, Math.ceil((date.getTime() - Date.now()) / (1000 * 60 * 60 * 24)));
}

// Atlas Standard's fee model: how the platform fee (3.5% + $1.30, capped
// at $5.00) is handled at checkout — added on top for the player, or
// absorbed out of the field's own payout. Chosen once, right after an
// owner's first field claim, and locked in for good; firestore.rules
// enforces the lock server-side (owners/{ownerId} blocks any further
// client write that touches feeModel once it's set), this screen is just
// the one place it's ever set in the first place. No back button when
// used as the mandatory gate (no onBack passed, same pattern the old
// BillingScreen used); the read-only Settings entry passes onBack and
// shows whichever option was already picked instead of a picker.
function FeeModelScreen({ profile, user, onBack }) {
  const [savingOption, setSavingOption] = useState(null);
  const [error, setError] = useState("");

  const handleChoose = async (option) => {
    setSavingOption(option);
    setError("");
    try {
      await updateDoc(doc(db, "owners", user.uid), { feeModel: option });
    } catch (err) {
      console.error("Setting feeModel failed:", err);
      setError("Couldn't save your choice — try again, or reach out on Discord if it keeps happening.");
      setSavingOption(null);
    }
  };

  const header = (
    <div className="px-6 pt-2 pb-4" style={{ borderBottom: onBack ? `1px solid ${T.line}` : "none" }}>
      {onBack ? (
        <div className="flex items-center">
          <button onClick={onBack} className="w-9 h-9 -ml-2 flex items-center justify-center transition-transform duration-100 active:scale-90">
            <ChevronLeft size={20} color={T.ash} />
          </button>
          <h1 className="flex-1 text-center text-[16px] font-semibold mr-9" style={{ ...display, color: T.ash }}>Fee Model</h1>
        </div>
      ) : (
        <div className="pt-6">
          <h1 className="text-[18px] font-semibold mb-1" style={{ ...display, color: T.ash }}>Choose how Atlas's fee is handled</h1>
          <p className="text-[12px]" style={{ ...body, color: T.ashFaint }}>You're all set on your field — just pick one option to start booking players. This is a one-time choice, locked in once you pick.</p>
        </div>
      )}
    </div>
  );

  // Already chosen — read-only info view. Only reachable from Settings;
  // the mandatory gate below never renders this screen once feeModel is
  // actually set.
  if (profile?.feeModel) {
    const isAbsorb = profile.feeModel === "absorb";
    return (
      <div className="h-full overflow-y-auto pb-24" style={{ ...flatBg }}>
        {header}
        <div className="px-6 pt-6">
          <div className="p-4 mb-4" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd, outline: `1.5px solid ${T.good}`, outlineOffset: -1 }}>
            <span className="text-[9px] font-semibold px-1.5 py-0.5 mb-2 inline-block" style={{ ...mono, color: T.good, border: `1px solid ${T.good}`, borderRadius: T.rPill }}>LOCKED IN</span>
            <div className="text-[15px] font-semibold mb-1" style={{ ...display, color: T.ash }}>
              {isAbsorb ? "Absorb Fee as Field" : "Pass Fee to Player"}
            </div>
            <p className="text-[12px]" style={{ ...body, color: T.ashDim }}>
              {isAbsorb
                ? "Players pay your exact listed price. Atlas's fee (3.5% + $1.30, capped at $5.00) comes out of your payout."
                : "Atlas's fee (3.5% + $1.30, capped at $5.00) is added at checkout. You keep 100% of your listed ticket price."}
            </p>
          </div>
          <p className="text-[11px] text-center" style={{ ...body, color: T.ashFaint }}>
            This is locked in for your account. Reach out on Discord if you genuinely need it changed.
          </p>
        </div>
      </div>
    );
  }

  // Not chosen yet — the real picker (also doubles as the mandatory gate,
  // rendered with no onBack in that case).
  return (
    <div className="h-full overflow-y-auto pb-24" style={{ ...flatBg }}>
      {header}
      <div className="px-6 pt-6">
        {error && <p className="text-[12px] mb-3 text-center" style={{ ...body, color: T.alert }}>{error}</p>}
        <p className="text-[11px] mb-4 text-center" style={{ ...body, color: T.ashFaint }}>
          Atlas costs $0/month, always. Every ticket carries a small platform fee (3.5% + $1.30, capped at $5.00) — you choose who pays it.
        </p>
        <div className="flex flex-col gap-3">
          <div className="p-4" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
            <span className="text-[9px] font-semibold px-1.5 py-0.5 mb-2 inline-block" style={{ ...mono, color: T.onAccent, background: T.accent, borderRadius: T.rPill }}>DEFAULT</span>
            <div className="text-[15px] font-semibold mb-1" style={{ ...display, color: T.ash }}>Pass Fee to Player</div>
            <p className="text-[11px] mb-3" style={{ ...body, color: T.ashDim }}>The fee is added at checkout. You keep 100% of your listed ticket price.</p>
            <div className="p-3 mb-3" style={{ background: T.panelAlt, borderRadius: 6 }}>
              <div className="text-[10px] font-semibold mb-1" style={{ ...mono, color: T.ashFaint }}>ON A $20.00 TICKET</div>
              <div className="text-[11px]" style={{ ...body, color: T.ashDim }}>Player pays $22.00 · You keep $20.00</div>
            </div>
            <PrimaryButton onClick={() => handleChoose("pass_to_player")} disabled={savingOption !== null}>
              {savingOption === "pass_to_player" ? "Saving…" : "Choose This Option"}
            </PrimaryButton>
          </div>
          <div className="p-4" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
            <div className="text-[15px] font-semibold mb-1" style={{ ...display, color: T.ash }}>Absorb Fee as Field</div>
            <p className="text-[11px] mb-3" style={{ ...body, color: T.ashDim }}>Players pay your exact listed price, with zero added fees at checkout. The fee comes out of your payout instead.</p>
            <div className="p-3 mb-3" style={{ background: T.panelAlt, borderRadius: 6 }}>
              <div className="text-[10px] font-semibold mb-1" style={{ ...mono, color: T.ashFaint }}>ON A $20.00 TICKET</div>
              <div className="text-[11px]" style={{ ...body, color: T.ashDim }}>Player pays $20.00 · You net $18.00</div>
            </div>
            <button
              onClick={() => handleChoose("absorb")}
              disabled={savingOption !== null}
              className="w-full py-2.5 text-[13px] font-semibold transition-transform duration-100 active:scale-[0.98]"
              style={{ ...display, border: `1px solid ${T.line}`, color: T.ash, borderRadius: T.rPill, opacity: savingOption !== null && savingOption !== "absorb" ? 0.5 : 1 }}
            >
              {savingOption === "absorb" ? "Saving…" : "Choose This Option"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// The "get paid for player bookings" half — entirely separate from
// FeeModelScreen above, both conceptually and in what it actually calls.
// Same account architecture principle used throughout: this screen never
// asks for or sees a bank account number — the owner enters that directly
// with Stripe, on Stripe's own hosted page.
function PayoutsScreen({ profile, onBack, checking }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [manualChecking, setManualChecking] = useState(false);
  const [refreshingBalance, setRefreshingBalance] = useState(false);

  // Refreshes pending/available balance every time this screen opens —
  // separate from the onboarding-status effect further down (App itself),
  // which stops polling once payoutsEnabled flips true. This one exists
  // specifically so an already-set-up owner sees a current balance rather
  // than whatever checkPayoutsStatus last wrote, potentially days ago —
  // the whole point is answering "where's my money" without them having
  // to leave the app, so a stale number here defeats the purpose.
  useEffect(() => {
    if (!profile?.payoutsEnabled || !profile?.stripeConnectAccountId) return;
    setRefreshingBalance(true);
    const checkStatus = httpsCallable(functions, "checkPayoutsStatus");
    checkStatus()
      .catch((err) => console.error("checkPayoutsStatus (balance refresh) failed:", err))
      .finally(() => setRefreshingBalance(false));
    // Deliberately runs once per mount (i.e. each time the owner opens
    // Payouts), not on every profile change — profile updates as a side
    // effect of this same call landing, which would otherwise loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSetUpPayouts = async () => {
    setLoading(true);
    setError("");
    try {
      const createLink = httpsCallable(functions, "createConnectOnboardingLink");
      const result = await createLink({ app: MAJOR_APP ? "major" : "owner" });
      // Opens in a genuinely separate tab rather than navigating this
      // app's own window away — a real, confirmed WebKit bug corrupts
      // this specific PWA's rendering after returning from an external
      // site through the same tab. Opening separately means this tab
      // never actually leaves, so it never has the chance to hit that
      // bug at all.
      window.open(result.data.url, "_blank");
      setLoading(false);
    } catch (err) {
      console.error("createConnectOnboardingLink failed:", err);
      setError("Couldn't start setup — try again, or reach out on Discord if it keeps happening.");
      setLoading(false);
    }
  };

  // A manual fallback, not relying on the tab-visibility detection above
  // — that approach has proven unreliable in practice on iOS specifically
  // (a known quirk with that browser event), so this gives a direct way
  // to ask Stripe for the real, current status that doesn't depend on any
  // browser event firing correctly at all.
  const handleCheckStatus = async () => {
    setManualChecking(true);
    setError("");
    try {
      const checkStatus = httpsCallable(functions, "checkPayoutsStatus");
      await checkStatus();
    } catch (err) {
      console.error("checkPayoutsStatus failed:", err);
      setError("Couldn't check status — try again in a moment.");
    } finally {
      setManualChecking(false);
    }
  };

  const header = (
    <div className="desk-head px-6 pt-2 pb-4 flex items-center" style={{ borderBottom: `1px solid ${T.line}` }}>
      <button onClick={onBack} className="w-9 h-9 -ml-2 flex items-center justify-center transition-transform duration-100 active:scale-90">
        <ChevronLeft size={20} color={T.ash} />
      </button>
      <h1 className="flex-1 text-center text-[16px] font-semibold mr-9" style={{ ...display, color: T.ash }}>Payouts</h1>
    </div>
  );

  if (profile?.payoutsEnabled) {
    return (
      <div className="h-full overflow-y-auto" style={{ ...flatBg }}>
        {header}
        <div className="px-6 pt-8 text-center">
          <div className="w-12 h-12 mx-auto mb-3 flex items-center justify-center" style={{ background: T.good, borderRadius: 999 }}>
            <Check size={22} color={T.onGood} strokeWidth={3} />
          </div>
          <div className="text-[15px] font-semibold mb-1" style={{ ...display, color: T.ash }}>Payouts active</div>
          <p className="text-[12px] mb-5" style={{ ...body, color: T.ashDim }}>Your Stripe account is set up to receive player booking payments directly.</p>
          {typeof profile?.balanceAvailableCents === "number" || typeof profile?.balancePendingCents === "number" ? (
            <div className="flex gap-2 mb-5">
              <div className="flex-1 p-3" style={{ background: T.panel, borderRadius: T.rCard }}>
                <div className="text-[18px] font-semibold" style={{ ...display, color: T.good }}>${((profile.balanceAvailableCents || 0) / 100).toFixed(2)}</div>
                <div className="text-[10px] mt-0.5" style={{ ...body, color: T.ashFaint }}>Available</div>
              </div>
              <div className="flex-1 p-3" style={{ background: T.panel, borderRadius: T.rCard }}>
                <div className="text-[18px] font-semibold" style={{ ...display, color: T.ash }}>${((profile.balancePendingCents || 0) / 100).toFixed(2)}</div>
                <div className="text-[10px] mt-0.5" style={{ ...body, color: T.ashFaint }}>Pending — clears with Stripe first</div>
              </div>
            </div>
          ) : (
            <p className="text-[11px] mb-5" style={{ ...body, color: T.ashFaint }}>{refreshingBalance ? "Checking your balance…" : "Balance unavailable right now."}</p>
          )}
          <button
            onClick={() => {
              // Standard Connect accounts have no login-link API (that's
              // an Express-only feature) — this is a plain, static URL,
              // not a deep link into this specific account. It opens in
              // a new tab for the same reason as every other Stripe
              // redirect in this app: see the WebKit viewport bug note
              // on the Connect onboarding button above.
              window.open("https://dashboard.stripe.com/", "_blank");
            }}
            className="mx-auto flex items-center gap-1.5 py-2 px-4 text-[12px] font-medium transition-transform duration-100 active:scale-95"
            style={{ ...body, color: T.accent }}
          >
            <ExternalLink size={13} strokeWidth={2} />
            View payouts on Stripe
          </button>
          <p className="text-[11px] mt-1" style={{ ...body, color: T.ashFaint }}>
            Opens Stripe's own login — sign in with the email you used to set up payouts.
          </p>
        </div>
      </div>
    );
  }

  const alreadyStarted = !!profile?.stripeConnectAccountId;

  return (
    <div className="h-full overflow-y-auto" style={{ ...flatBg }}>
      {header}
      <div className="px-6 pt-8">
        <div className="p-4 mb-4" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
          <div className="text-[14px] font-semibold mb-2" style={{ ...display, color: T.ash }}>
            {alreadyStarted ? "Finish setting up payouts" : "Set up payouts"}
          </div>
          {checking && (
            <p className="text-[11px] mb-2" style={{ ...body, color: T.accent }}>Checking your status with Stripe…</p>
          )}
          <p className="text-[12px] mb-4" style={{ ...body, color: T.ashDim }}>
            When players reserve your events, their payment goes to you directly — Atlas only takes its own booking fee, never a cut of your entry price.
            You'll enter your bank details on Stripe's own secure page, not here — Atlas never sees or stores that information.
          </p>
          <p className="text-[11px] mb-4" style={{ ...body, color: T.ashFaint }}>
            This opens in a new browser tab, not inside this app. Once you finish on Stripe's page, just come back and close that tab — this screen will
            update on its own once it's confirmed.
          </p>
          {error && <p className="text-[12px] mb-3" style={{ ...body, color: T.alert }}>{error}</p>}
          <button
            onClick={handleSetUpPayouts}
            disabled={loading}
            className="w-full py-3 text-[13px] font-semibold transition-transform duration-100 active:scale-[0.98]"
            style={{ ...display, background: T.ash, color: T.onAsh, borderRadius: T.rPill, boxShadow: T.shadowMd, opacity: loading ? 0.6 : 1 }}
          >
            {loading ? "Opening Stripe…" : alreadyStarted ? "Continue Setup" : "Set Up Payouts"}
          </button>
          {alreadyStarted && (
            <button
              onClick={handleCheckStatus}
              disabled={manualChecking}
              className="w-full py-2.5 text-[12px] font-medium mt-2 transition-transform duration-100 active:scale-[0.98]"
              style={{ ...body, color: T.accent, opacity: manualChecking ? 0.6 : 1 }}
            >
              {manualChecking ? "Checking…" : "Already finished on Stripe? Check status"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// Settings > Feedback (2026-10-21). Player ratings and comments about the
// owner's field(s), from the post-event feedback emails. Served by the
// getOwnerFeedback callable, which strips every name/uid/booking id —
// owners never see who said what, and never see players' Atlas ratings.
function OwnerFeedbackSection() {
  const [events, setEvents] = useState(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(null);
  useEffect(() => {
    let alive = true;
    httpsCallable(functions, "getOwnerFeedback")()
      .then((r) => { if (alive) setEvents(r.data?.events || []); })
      .catch((err) => { console.error("getOwnerFeedback failed:", err); if (alive) setError("Couldn't load feedback right now."); });
    return () => { alive = false; };
  }, []);
  const fmtDate = (d) => (d ? new Date(d + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "");
  return (
    <>
      <Eyebrow>Feedback</Eyebrow>
      <p className="text-[11px] mb-2 -mt-1" style={{ ...body, color: T.ashFaint }}>
        The day after each event, checked-in players are asked to rate your field. Their ratings and comments show up here, without names.
      </p>
      {error && <p className="text-[12px] mb-3" style={{ ...body, color: T.alert }}>{error}</p>}
      {!error && events === null && <p className="text-[12px] mb-6" style={{ ...body, color: T.ashFaint }}>Loading…</p>}
      {events && events.length === 0 && (
        <div className="w-full mb-6 p-4" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
          <span className="text-[13px] block" style={{ ...body, color: T.ashDim }}>No feedback yet. It'll appear here after your next event.</span>
        </div>
      )}
      {events && events.length > 0 && (
        <div className="mb-6 flex flex-col gap-2">
          {events.map((e) => {
            const isOpen = open === e.eventId;
            return (
              <div key={e.eventId} style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
                <button
                  onClick={() => setOpen(isOpen ? null : e.eventId)}
                  className="w-full p-4 flex items-center justify-between text-left transition-transform duration-100 active:scale-[0.98]"
                >
                  <span>
                    <span className="text-[13px] font-medium block" style={{ ...body, color: T.ash }}>{e.eventTitle}</span>
                    <span className="text-[11px] block mt-0.5" style={{ ...body, color: T.ashFaint }}>
                      {[e.fieldName, fmtDate(e.eventDate)].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="text-right">
                      <span className="text-[15px] font-semibold block" style={{ ...display, color: T.accent }}>{e.average.toFixed(1)} ★</span>
                      <span className="text-[10px] block" style={{ ...body, color: T.ashFaint }}>{e.responses} {e.responses === 1 ? "rating" : "ratings"}</span>
                    </span>
                    <ChevronRight size={15} color={T.ashFaint} style={{ transform: isOpen ? "rotate(90deg)" : "none" }} />
                  </span>
                </button>
                {isOpen && (
                  <div className="px-4 pb-4 flex flex-col gap-2">
                    {e.comments.length === 0 && (
                      <p className="text-[12px]" style={{ ...body, color: T.ashFaint }}>Ratings only — no written comments for this event.</p>
                    )}
                    {e.comments.map((cm, i) => (
                      <div key={i} className="p-3" style={{ background: T.void, borderRadius: T.rTight }}>
                        <span className="text-[11px] font-semibold block mb-1" style={{ ...display, color: T.accent }}>{"★".repeat(cm.rating)}<span style={{ color: T.line }}>{"★".repeat(5 - cm.rating)}</span></span>
                        <span className="text-[13px] block" style={{ ...body, color: T.ash, whiteSpace: "pre-wrap" }}>{cm.text}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

// Organizer logo (Phase C, 2026-12-10): shown on the guest checkout page and
// the ticket emails. Saved on the owners doc and copied onto each of the
// organizer's events (players can't read owners docs), like hostName.
function OrganizerLogoSetting({ uid, logoUrl }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const applyEverywhere = async (url) => {
    await updateDoc(doc(db, "owners", uid), { organizerLogoUrl: url });
    const snap = await getDocs(query(collection(db, "events"), where("hostOwnerId", "==", uid)));
    await Promise.all(snap.docs.filter((d) => !d.data().deleted).map((d) => updateDoc(d.ref, { hostLogoUrl: url }).catch((err) => console.warn("logo copy", d.id, err?.code))));
  };
  const onPick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) { setMsg({ ok: false, text: "Use a PNG, JPG or WebP image. A PNG with a transparent background looks best." }); return; }
    if (file.size > 5 * 1024 * 1024) { setMsg({ ok: false, text: "That image is over 5 MB." }); return; }
    setBusy(true); setMsg(null);
    try {
      const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
      const r = ref(storage, `hostLogos/${uid}/logo-${Date.now()}.${ext}`);
      await uploadBytes(r, file, { contentType: file.type, cacheControl: "public, max-age=3600" });
      await applyEverywhere(await getDownloadURL(r));
      setMsg({ ok: true, text: "Logo saved and added to your events." });
    } catch (err) {
      console.error("logo upload failed:", err);
      setMsg({ ok: false, text: "Couldn't save the logo. Try again." });
    } finally { setBusy(false); }
  };
  const remove = async () => {
    setBusy(true); setMsg(null);
    try { await applyEverywhere(null); setMsg({ ok: true, text: "Logo removed." }); } catch { setMsg({ ok: false, text: "Couldn't remove it. Try again." }); } finally { setBusy(false); }
  };
  return (
    <div className="mb-6">
      <Eyebrow>Organizer Logo</Eyebrow>
      <p className="text-[11px] mb-2 -mt-1" style={{ ...body, color: T.ashFaint }}>Shown on your guest checkout page and players' ticket emails. A square PNG with a transparent background works best.</p>
      <div className="flex items-center gap-3">
        <div className="flex items-center justify-center flex-shrink-0" style={{ width: 64, height: 64, borderRadius: 12, background: "#002C48" }}>
          {logoUrl ? <img src={logoUrl} alt="Your logo" style={{ maxWidth: 52, maxHeight: 52, objectFit: "contain" }} /> : <span className="text-[10px]" style={{ ...body, color: "rgba(255,255,255,0.6)" }}>No logo</span>}
        </div>
        <label className="px-3 py-2 text-[12px] font-semibold cursor-pointer" style={{ ...body, background: T.accent, color: T.onAccent, borderRadius: 999, opacity: busy ? 0.6 : 1 }}>
          {busy ? "Saving…" : logoUrl ? "Replace logo" : "Upload logo"}
          <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" disabled={busy} onChange={onPick} />
        </label>
        {logoUrl && <button onClick={remove} disabled={busy} className="text-[12px] font-semibold" style={{ ...body, color: T.ashDim }}>Remove</button>}
      </div>
      {msg && <p className="text-[12px] mt-2" style={{ ...body, color: msg.ok ? T.good : T.alert }}>{msg.text}</p>}
    </div>
  );
}

function SettingsScreen({ profile, user, updateOwnerName, updateOrganizerName, changePassword, deleteAccount, setAccountRoles, isFieldOwner, isOrganizer, hasFields, onOpenBilling, onOpenPayouts, onOpenYearInReview, showYearInReview = false, onOpenStaff, onOpenDiscounts, onLogout , daylight, onToggleDaylight}) {
  const isDesktop = useIsDesktop();
  // Organizer-only accounts have no field fee model to show.
  const showFieldFee = isFieldOwner || !isOrganizer;
  const [rolesSaving, setRolesSaving] = useState(false);
  const [rolesError, setRolesError] = useState("");
  const [name, setName] = useState(profile?.name || "");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [companyName, setCompanyName] = useState(profile?.organizerName || "");
  const [companySaving, setCompanySaving] = useState(false);
  const [companySaved, setCompanySaved] = useState(false);
  const [companyError, setCompanyError] = useState("");
  useEffect(() => {
    if (profile?.organizerName) setCompanyName(profile.organizerName);
  }, [profile?.organizerName]);
  // Organizer links (2026-12-07): saved on the account, then copied onto this
  // organizer's current and upcoming events as hostLinks (past events keep
  // what they showed at the time).
  const [orgLinks, setOrgLinks] = useState(() => linksToForm(profile?.organizerLinks));
  const [orgLinksSaving, setOrgLinksSaving] = useState(false);
  const [orgLinksMsg, setOrgLinksMsg] = useState(null); // { ok, text }
  const orgLinksKey = JSON.stringify(profile?.organizerLinks || null);
  useEffect(() => {
    setOrgLinks(linksToForm(profile?.organizerLinks));
  }, [orgLinksKey]);
  const handleSaveOrgLinks = async () => {
    const r = linksFromForm(orgLinks);
    if (r.error) {
      setOrgLinksMsg({ ok: false, text: r.error });
      return;
    }
    setOrgLinksSaving(true);
    setOrgLinksMsg(null);
    try {
      await updateDoc(doc(db, "owners", user.uid), { organizerLinks: r.links });
      const today = localDateStr();
      const snap = await getDocs(query(collection(db, "events"), where("hostOwnerId", "==", user.uid)));
      const upcoming = snap.docs.filter((d) => String(d.data().endDate || d.data().date || "9999") >= today);
      await Promise.all(upcoming.map((d) => updateDoc(d.ref, { hostLinks: r.links })));
      setOrgLinksMsg({ ok: true, text: upcoming.length ? `Saved and added to ${upcoming.length} upcoming event${upcoming.length === 1 ? "" : "s"}.` : "Saved." });
    } catch (err) {
      console.error("save organizer links failed:", err);
      setOrgLinksMsg({ ok: false, text: `Couldn't save: ${err.code || err.message || "unknown error"}` });
    } finally {
      setOrgLinksSaving(false);
    }
  };
  const handleSaveCompany = async () => {
    if (!companyName.trim() || !updateOrganizerName) return;
    setCompanySaving(true);
    setCompanyError("");
    try {
      await updateOrganizerName(companyName.trim());
      setCompanySaved(true);
      setTimeout(() => setCompanySaved(false), 2000);
    } catch (err) {
      console.error("updateOrganizerName failed:", err);
      setCompanyError(`Couldn't save: ${err.code || err.message || "unknown error"}`);
    } finally {
      setCompanySaving(false);
    }
  };

  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const [passwordSuccess, setPasswordSuccess] = useState(false);

  const [showLegal, setShowLegal] = useState(false);
  const [legalTab, setLegalTab] = useState("terms");

  const [showDelete, setShowDelete] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  // profile arrives asynchronously — if it wasn't loaded yet at the exact
  // moment this screen first mounted, the useState initializer above would
  // have permanently locked "name" to an empty string. This keeps it in
  // sync whenever the real profile actually shows up or changes.
  useEffect(() => {
    if (profile?.name) setName(profile.name);
  }, [profile?.name]);

  const handleSave = async () => {
    if (!name.trim()) return;
    setSaving(true);
    setError("");
    try {
      await updateOwnerName(name.trim());
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      console.error("updateOwnerName failed:", err);
      setError(`Couldn't save: ${err.code || err.message || "unknown error"}`);
    } finally {
      setSaving(false);
    }
  };

  const friendlyAuthError = (code) => {
    if (code === "auth/invalid-credential" || code === "auth/wrong-password") return "Current password is incorrect.";
    if (code === "auth/weak-password") return "New password needs to be at least 6 characters.";
    if (code === "auth/too-many-requests") return "Too many attempts — wait a bit and try again.";
    if (code === "atlas/upcoming-events") return "You still have upcoming events people may have tickets for. Cancel them first (that issues vouchers to anyone who paid), then delete your account.";
    return "Something went wrong — try again.";
  };

  // Account type is UX tailoring only (it changes what the app shows you, not
  // what you're allowed to do or what you're charged). A field can't be
  // "un-owned" from here, and at least one type must stay on.
  const changeRole = async (key, value) => {
    const next = { fieldOwner: isFieldOwner, organizer: isOrganizer, [key]: value };
    if (!next.fieldOwner && !next.organizer) return;
    setRolesSaving(true);
    setRolesError("");
    try {
      await setAccountRoles(next);
    } catch (err) {
      console.error("setAccountRoles failed:", err);
      setRolesError("Couldn't save that — try again.");
    } finally {
      setRolesSaving(false);
    }
  };

  const submitPasswordChange = async (e) => {
    e.preventDefault();
    setPasswordError("");
    setPasswordSuccess(false);
    if (newPassword !== confirmPassword) {
      setPasswordError("New passwords don't match.");
      return;
    }
    setPasswordSaving(true);
    try {
      await changePassword(currentPassword, newPassword);
      setPasswordSuccess(true);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      setPasswordError(friendlyAuthError(err.code));
    } finally {
      setPasswordSaving(false);
    }
  };

  const submitDelete = async () => {
    setDeleteError("");
    setDeleting(true);
    try {
      await deleteAccount(deletePassword);
    } catch (err) {
      setDeleteError(friendlyAuthError(err.code));
      setDeleting(false);
    }
  };

  const LEGAL_TABS = [
    ...(showFieldFee ? [
      { key: "terms", label: "Terms of Use", text: TERMS_OF_USE },
      { key: "privacy", label: "Privacy Policy", text: PRIVACY_POLICY },
      { key: "eula", label: "EULA", text: EULA },
    ] : []),
    ...(isOrganizer ? [
      { key: "o-terms", label: showFieldFee ? "Organizer Terms" : "Terms of Use", text: ORGANIZER_TERMS_OF_USE },
      { key: "o-privacy", label: showFieldFee ? "Organizer Privacy" : "Privacy Policy", text: ORGANIZER_PRIVACY_POLICY },
      { key: "o-eula", label: showFieldFee ? "Organizer EULA" : "EULA", text: ORGANIZER_EULA },
    ] : []),
  ];
  const activeLegal = LEGAL_TABS.find((t) => t.key === legalTab) || LEGAL_TABS[0];

  return (
    <div className="h-full overflow-y-auto pb-24" style={{ ...flatBg }}>
      <div className="px-6 pt-6 pb-4">
        <div className="text-[34px] font-bold uppercase leading-none" style={{ ...cond, color: T.ash }}>Settings</div>
      </div>

      <div className="px-6">
        <DeskSections desktop={isDesktop} heads={DESK_HEADS} maxColumns={3}>
        <Eyebrow>Display</Eyebrow>
        <button
          onClick={onToggleDaylight}
          className="w-full mb-6 px-4 flex items-center gap-3 text-left transition-transform duration-100 active:scale-[0.98]"
          style={{ minHeight: 60, background: T.panel, border: `1px solid ${T.line}`, borderRadius: T.rCard }}
          aria-pressed={!!daylight}
        >
          <span className="flex items-center justify-center flex-shrink-0" style={{ width: 36, height: 36, borderRadius: 10, background: T.tint }}>
            {daylight ? <Sun size={18} color={T.accent} /> : <Moon size={18} color={T.accent} />}
          </span>
          <span className="flex-1">
            <span className="block text-[14px] font-semibold" style={{ ...body, color: T.ash }}>Daylight mode</span>
            <span className="block text-[12px]" style={{ ...body, color: T.ashDim }}>Light, high-contrast screens for check-in outdoors</span>
          </span>
          <span className="flex-shrink-0 relative" style={{ width: 44, height: 26, borderRadius: 999, background: daylight ? T.accent : T.panelAlt, border: `1px solid ${T.line}` }}>
            <span className="absolute" style={{ top: 2, left: daylight ? 20 : 2, width: 20, height: 20, borderRadius: 999, background: daylight ? T.onAccent : T.ashFaint, transition: "left 0.15s" }} />
          </span>
        </button>
        <Eyebrow>Account</Eyebrow>
        <TextField label="Your Name" value={name} onChange={setName} />
        {MAJOR_APP && <p className="text-[10px] -mt-2 mb-3" style={{ ...body, color: T.ashFaint }}>For your account. Players don't see it.</p>}
        <p className="text-[10px] font-semibold uppercase block mb-1" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.04em" }}>Email</p>
        <p className="text-[13px] mb-3" style={{ ...body, color: T.ashDim }}>{user?.email}</p>
        {error && <p className="text-[12px] mb-2" style={{ ...body, color: T.alert }}>{error}</p>}
        {saved && <p className="text-[12px] mb-2" style={{ ...body, color: T.good }}>Saved.</p>}
        <div className="mb-6">
          <PrimaryButton onClick={handleSave} disabled={saving || !name.trim() || name.trim() === profile?.name}>{saving ? "Saving…" : "Save Name"}</PrimaryButton>
        </div>

        {MAJOR_APP && (
          <>
            <TextField label="Event Company Name" value={companyName} onChange={setCompanyName} placeholder="e.g. Screaming Wombats" />
            <p className="text-[10px] -mt-2 mb-3" style={{ ...body, color: T.ashFaint }}>Shown to players as the organizer. New events start with this name; you can still change it per event.</p>
            {companyError && <p className="text-[12px] mb-2" style={{ ...body, color: T.alert }}>{companyError}</p>}
            {companySaved && <p className="text-[12px] mb-2" style={{ ...body, color: T.good }}>Saved.</p>}
            <div className="mb-6">
              <PrimaryButton onClick={handleSaveCompany} disabled={companySaving || !companyName.trim() || companyName.trim() === (profile?.organizerName || "")}>{companySaving ? "Saving…" : "Save Company Name"}</PrimaryButton>
            </div>
            <OrganizerLogoSetting uid={user?.uid} logoUrl={profile?.organizerLogoUrl || null} />
            <Eyebrow>Organizer Links</Eyebrow>
            <p className="text-[11px] mb-2 -mt-1" style={{ ...body, color: T.ashFaint }}>Shown to players on every one of your events. Use a Discord invite set to never expire.</p>
            <LinksForm value={orgLinks} onChange={setOrgLinks} />
            {orgLinksMsg && <p className="text-[12px] mb-2" style={{ ...body, color: orgLinksMsg.ok ? T.good : T.alert }}>{orgLinksMsg.text}</p>}
            <div className="mb-6">
              <PrimaryButton onClick={handleSaveOrgLinks} disabled={orgLinksSaving}>{orgLinksSaving ? "Saving…" : "Save Links"}</PrimaryButton>
            </div>
          </>
        )}

        {!MAJOR_APP && (
        <>
        <Eyebrow>Account Type</Eyebrow>
        <p className="text-[11px] mb-2 -mt-1" style={{ ...body, color: T.ashFaint }}>
          Sets up the app around what you do. It doesn't change what you can access or what you're charged.
        </p>
        <div className="mb-3 flex flex-col gap-2">
          {[
            { key: "fieldOwner", label: "I own or manage a field", on: isFieldOwner, locked: hasFields, lockedNote: "You have a claimed field, so this stays on." },
            { key: "organizer", label: "I organize events", on: isOrganizer, locked: false },
          ].map((r) => (
            <label key={r.key} className="p-3 flex items-start gap-3" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd, opacity: rolesSaving ? 0.6 : 1 }}>
              <input
                type="checkbox"
                className="mt-0.5"
                checked={r.on}
                disabled={rolesSaving || (r.on && r.locked) || (r.on && !(r.key === "fieldOwner" ? isOrganizer : isFieldOwner))}
                onChange={(e) => changeRole(r.key, e.target.checked)}
              />
              <span>
                <span className="text-[13px] font-medium block" style={{ ...body, color: T.ash }}>{r.label}</span>
                {r.on && r.locked && <span className="text-[10px] block" style={{ ...body, color: T.ashFaint }}>{r.lockedNote}</span>}
              </span>
            </label>
          ))}
        </div>
        {rolesError && <p className="text-[12px] mb-2" style={{ ...body, color: T.alert }}>{rolesError}</p>}
        <div className="mb-3" />
        </>
        )}

        {showFieldFee && (
        <>
        <Eyebrow>Fee Model</Eyebrow>
        <button
          onClick={onOpenBilling}
          className="w-full mb-3 p-4 flex items-center justify-between transition-transform duration-100 active:scale-[0.98]"
          style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}
        >
          <div className="text-left">
            <span className="text-[13px] font-medium block" style={{ ...body, color: T.ash }}>
              {profile?.feeModel === "absorb" ? "Absorb Fee as Field" : profile?.feeModel === "pass_to_player" ? "Pass Fee to Player" : "Choose a Fee Model"}
            </span>
            {profile?.feeModel && (
              <span className="text-[11px] block mt-0.5" style={{ ...body, color: T.ashFaint }}>
                Locked in
              </span>
            )}
          </div>
          <ChevronRight size={16} color={T.ashFaint} />
        </button>
        </>
        )}
        {isOrganizer && (
          <>
            <Eyebrow>Fees</Eyebrow>
            <div className="w-full mb-3 p-4" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
              <span className="text-[13px] font-medium block" style={{ ...body, color: T.ash }}>
                {showFieldFee ? "Organizer events: " : ""}3.5% + $1.30 per ticket
              </span>
              <span className="text-[11px] block mt-0.5" style={{ ...body, color: T.ashFaint }}>
                No cap. You choose per event: pass it to players at checkout, or absorb it from your payout.
              </span>
            </div>
          </>
        )}
        <button
          onClick={onOpenPayouts}
          className="w-full mb-6 p-4 flex items-center justify-between transition-transform duration-100 active:scale-[0.98]"
          style={{ background: T.panel, borderRadius: 6, border: `1px solid ${profile?.payoutsEnabled ? T.good : T.line}` }}
        >
          <span className="text-[13px] font-medium flex items-center gap-1.5" style={{ ...body, color: profile?.payoutsEnabled ? T.good : T.ash }}>
            {profile?.payoutsEnabled && <Check size={14} strokeWidth={2.5} />}
            {profile?.payoutsEnabled ? "Payouts Active" : "Set Up Payouts"}
          </span>
          <ChevronRight size={16} color={T.ashFaint} />
        </button>
        {showYearInReview && (
        <button
          onClick={onOpenYearInReview}
          className="w-full mb-6 p-4 flex items-center justify-between transition-transform duration-100 active:scale-[0.98]"
          style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}
        >
          <span className="text-[13px] font-medium" style={{ ...body, color: T.ash }}>Year in Review</span>
          <ChevronRight size={16} color={T.ashFaint} />
        </button>
        )}

        {(hasFields || isOrganizer) && onOpenStaff && (
          <>
            <Eyebrow>Crew</Eyebrow>
            <p className="text-[11px] mb-2 -mt-1" style={{ ...body, color: T.ashFaint }}>
              Give your crew their own login for game-day jobs like check-in and the Pack List. They can't see money or change anything else.
            </p>
            <button
              onClick={onOpenStaff}
              className="w-full mb-6 p-4 flex items-center justify-between transition-transform duration-100 active:scale-[0.98]"
              style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}
            >
              <span className="text-[13px] font-medium flex items-center gap-2" style={{ ...body, color: T.ash }}><Users size={15} /> Manage Crew</span>
              <ChevronRight size={16} color={T.ashFaint} />
            </button>
          </>
        )}

        {isOrganizer && onOpenDiscounts && (
          <>
            <Eyebrow>Discount Codes</Eyebrow>
            <p className="text-[11px] mb-2 -mt-1" style={{ ...body, color: T.ashFaint }}>
              Codes players type at checkout, like a returning-player discount.
            </p>
            <button
              onClick={onOpenDiscounts}
              className="w-full mb-6 p-4 flex items-center justify-between transition-transform duration-100 active:scale-[0.98]"
              style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}
            >
              <span className="text-[13px] font-medium flex items-center gap-2" style={{ ...body, color: T.ash }}><Ticket size={15} /> Manage Discount Codes</span>
              <ChevronRight size={16} color={T.ashFaint} />
            </button>
          </>
        )}

        {hasFields && <OwnerFeedbackSection />}

        <Eyebrow>Security</Eyebrow>
        <button
          onClick={() => { setShowPasswordForm(!showPasswordForm); setPasswordError(""); setPasswordSuccess(false); }}
          className="w-full flex items-center justify-between py-3 px-4 mb-2 transition-transform duration-100 active:scale-[0.98]"
          style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}
        >
          <span className="text-[14px] font-medium" style={{ ...body, color: T.ash }}>Change Password</span>
          <ChevronRight size={15} color={T.ashFaint} style={{ transform: showPasswordForm ? "rotate(90deg)" : "none" }} />
        </button>
        {showPasswordForm && (
          <form onSubmit={submitPasswordChange} className="flex flex-col gap-2.5 mb-2">
            <input
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              type="password"
              autoComplete="current-password"
              placeholder="Current password"
              className="px-4 py-3 text-[14px] bg-transparent outline-none"
              style={{ ...body, background: T.panel, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash }}
            />
            <input
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              type="password"
              autoComplete="new-password"
              placeholder="New password"
              className="px-4 py-3 text-[14px] bg-transparent outline-none"
              style={{ ...body, background: T.panel, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash }}
            />
            <input
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              type="password"
              autoComplete="new-password"
              placeholder="Confirm new password"
              className="px-4 py-3 text-[14px] bg-transparent outline-none"
              style={{ ...body, background: T.panel, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash }}
            />
            {passwordError && <p className="text-[12px]" style={{ ...body, color: T.alert }}>{passwordError}</p>}
            {passwordSuccess && <p className="text-[12px]" style={{ ...body, color: T.good }}>Password updated.</p>}
            <button
              type="submit"
              disabled={passwordSaving || !currentPassword || !newPassword}
              className="w-full py-3 font-semibold text-[14px] transition-transform duration-100 active:scale-[0.98]"
              style={{ ...display, background: T.ash, color: T.onAsh, borderRadius: T.rPill, boxShadow: T.shadowMd, opacity: passwordSaving || !currentPassword || !newPassword ? 0.6 : 1 }}
            >
              {passwordSaving ? "Updating…" : "Update Password"}
            </button>
          </form>
        )}

        <div className="mb-6" />

        <Eyebrow>Legal</Eyebrow>
        <button
          onClick={() => setShowLegal(true)}
          className="w-full mb-6 p-4 flex items-center justify-between transition-transform duration-100 active:scale-[0.98]"
          style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}
        >
          <span className="text-[13px] font-medium" style={{ ...body, color: T.ash }}>Terms, Privacy & EULA</span>
          <ChevronRight size={16} color={T.ashFaint} />
        </button>

        <Eyebrow>Support</Eyebrow>
        <a
          href="https://discord.gg/P2TMvXkznr"
          target="_blank"
          rel="noreferrer"
          className="w-full mb-6 p-4 flex items-center justify-between"
          style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd, textDecoration: "none" }}
        >
          <span className="text-[13px] font-medium" style={{ ...body, color: T.ash }}>Get help on Discord</span>
          <ChevronRight size={16} color={T.ashFaint} />
        </a>

        <div className="mb-4">
          <button
            onClick={onLogout}
            className="w-full py-3 font-medium text-[14px] flex items-center justify-center gap-2 transition-transform duration-100 active:scale-[0.98]"
            style={{ ...body, border: `1px solid ${T.alert}`, color: T.alert, borderRadius: T.rPill }}
          >
            <LogOut size={15} /> Log Out
          </button>
        </div>

        {!showDelete ? (
          <button onClick={() => setShowDelete(true)} className="w-full text-center text-[13px] font-medium py-2 mb-4 transition-transform duration-100 active:scale-[0.98]" style={{ ...body, color: T.alert }}>
            Delete Account
          </button>
        ) : (
          <div className="p-4 mb-4" style={{ background: "rgba(188,51,39,0.08)", border: `1px solid ${T.alert}`, borderRadius: 6 }}>
            <div className="text-[13px] font-semibold mb-1" style={{ ...display, color: T.ash }}>Delete your account?</div>
            <p className="text-[12px] mb-3" style={{ ...body, color: T.ashDim }}>
              This permanently deletes your owner account. Any fields you've claimed are released back to unclaimed — you or someone else would need to reclaim them.{isOrganizer ? " If you have upcoming events, cancel them first — that issues vouchers to anyone who paid." : ""} This can't be undone. Enter your password to confirm.
            </p>
            <input
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
              type="password"
              autoComplete="current-password"
              placeholder="Current password"
              className="w-full px-3 py-2.5 text-[14px] bg-transparent outline-none mb-3"
              style={{ ...body, background: T.panel, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash }}
            />
            {deleteError && <p className="text-[11px] mb-2" style={{ ...body, color: T.alert }}>{deleteError}</p>}
            <div className="flex gap-2">
              <button onClick={() => { setShowDelete(false); setDeletePassword(""); setDeleteError(""); }} className="flex-1 py-2.5 text-[12px] font-medium transition-transform duration-100 active:scale-95" style={{ ...body, border: `1px solid ${T.line}`, color: T.ashDim, borderRadius: T.rPill }}>
                Cancel
              </button>
              <button
                onClick={submitDelete}
                disabled={deleting || !deletePassword}
                className="flex-1 py-2.5 text-[12px] font-semibold transition-transform duration-100 active:scale-95"
                style={{ ...display, background: T.alert, color: T.onAlert, borderRadius: T.rPill, boxShadow: T.shadowSm, opacity: deleting || !deletePassword ? 0.6 : 1 }}
              >
                {deleting ? "Deleting…" : "Delete Permanently"}
              </button>
            </div>
          </div>
        )}

        <p className="text-[11px] text-center" style={{ ...body, color: T.ashFaint }}>{isOrganizer && !showFieldFee ? "Atlas Event Organizer" : isOrganizer ? "Atlas Field Owner · Event Organizer" : "Atlas Field Owner"}</p>
        </DeskSections>
      </div>

      {showLegal && (
        <div onClick={() => setShowLegal(false)} className="fixed inset-0 flex items-end" style={{ background: "rgba(0,0,0,0.5)", zIndex: 1500 }}>
          <div onClick={(e) => e.stopPropagation()} className="w-full max-h-[85vh] flex flex-col" style={{ background: T.void, borderTopLeftRadius: 16, borderTopRightRadius: 16 }}>
            <div className="px-5 pt-4 pb-3 flex items-center justify-between" style={{ borderBottom: `1px solid ${T.line}` }}>
              <h2 className="text-[16px] font-semibold" style={{ ...display, color: T.ash }}>Legal</h2>
              <button onClick={() => setShowLegal(false)} className="w-8 h-8 flex items-center justify-center transition-transform duration-100 active:scale-90">
                <X size={18} color={T.ashDim} />
              </button>
            </div>
            <div className="px-5 flex gap-1" style={{ borderBottom: `1px solid ${T.line}` }}>
              {LEGAL_TABS.map((t) => (
                <button
                  key={t.key}
                  onClick={() => setLegalTab(t.key)}
                  className="px-2 py-2 text-[12px] font-semibold transition-transform duration-100 active:scale-95"
                  style={{ ...body, color: activeLegal.key === t.key ? T.ash : T.ashFaint, borderBottom: activeLegal.key === t.key ? `2px solid ${T.ash}` : "2px solid transparent" }}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4">
              <p className="text-[12px] whitespace-pre-wrap" style={{ ...body, color: T.ashDim, lineHeight: 1.6 }}>{activeLegal.text}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// iOS browsers other than Safari put their own token in the user agent
// (Chrome = CriOS, Firefox = FxiOS, Edge = EdgiOS, Opera = OPiOS), and
// their Share button lives in a different place than Safari's. In-app
// browsers (Facebook, Instagram, etc.) can't add to Home Screen at all.
// Returns the ordered install steps to show for the current browser.
function getIOSInstallSteps(ua) {
  if (/FBAN|FBAV|FB_IAB|Instagram|Snapchat|TikTok|musical_ly|Line\/|MicroMessenger|Twitter/i.test(ua)) {
    return [
      "This in-app browser can't install apps. Tap the \u2022\u2022\u2022 or Share icon and choose \"Open in Safari\"",
      "Then tap Share in Safari and choose \"Add to Home Screen\"",
    ];
  }
  if (/CriOS/i.test(ua)) {
    return [
      "Tap the Share icon at the top, on the right end of the address bar next to the URL",
      "In the menu that opens, tap \"Add to Home Screen\". If you don't see it, tap \"View More\" to find it",
    ];
  }
  if (/FxiOS|EdgiOS|OPiOS/i.test(ua)) {
    return [
      "Tap the Share icon (or open the browser's menu and choose Share)",
      "Tap \"Add to Home Screen\" (tap \"View More\" if you don't see it). Not there? Open this page in Safari instead",
    ];
  }
  // Safari only from here. Since iOS 26 the OS version in the user agent is
  // frozen (reports 18_6), but the Version/ token still tracks the Safari
  // major, which matches the iOS major. Share moved in 26 and again in 27.
  const vm = ua.match(/Version\/(\d+)/);
  const major = vm ? parseInt(vm[1], 10) : 0;
  if (major >= 27) {
    return [
      "Tap the menu icon (\u2630) on the left side of the address bar, then tap \"Share\" at the top of the menu",
      "Tap \"View More\", then scroll down and tap \"Add to Home Screen\"",
    ];
  }
  if (major === 26) {
    return [
      "Tap the \u2022\u2022\u2022 button on the right side of the address bar, then tap \"Share\"",
      "Scroll down and tap \"Add to Home Screen\" (tap \"View More\" first if you don't see it)",
    ];
  }
  return [
    "Tap the Share button in Safari's toolbar",
    "Scroll down and tap \"Add to Home Screen\"",
  ];
}

function InstallGateScreen({ platform, deferredPrompt }) {
  const [installing, setInstalling] = useState(false);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    setInstalling(true);
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    setInstalling(false);
  };

  return (
    <div className="h-screen flex flex-col items-center justify-center px-8 text-center" style={{ ...flatBg }}>
      <style>{FONTS}</style>
      <div className="w-16 h-16 flex items-center justify-center mb-4 overflow-hidden" style={{ borderRadius: 12 }}>
        <img src={`${import.meta.env.BASE_URL}logo.jpg`} alt="Atlas" className="w-full h-full" style={{ objectFit: "cover" }} />
      </div>
      <h1 className="text-[20px] font-semibold mb-2" style={{ ...display, color: T.ash }}>Add Atlas Major to your Home Screen</h1>
      <p className="text-[14px] mb-6" style={{ ...body, color: T.ashDim, maxWidth: 320 }}>
        This app works best installed — full screen and faster, especially for check-in on a tablet. Install it to continue.
      </p>

      {platform === "ios" ? (
        <div className="w-full text-left" style={{ maxWidth: 320 }}>
          {getIOSInstallSteps(navigator.userAgent).map((step, i, arr) => (
            <div key={i} className={"flex items-center gap-3 p-3" + (i < arr.length - 1 ? " mb-3" : "")} style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
              <span className="text-[16px] font-semibold" style={{ ...display, color: T.accent }}>{i + 1}</span>
              <span className="text-[13px]" style={{ ...body, color: T.ash }}>{step}</span>
            </div>
          ))}
        </div>
      ) : deferredPrompt ? (
        <button
          onClick={handleInstallClick}
          disabled={installing}
          className="w-full py-3.5 font-semibold text-[14px] transition-transform duration-100 active:scale-[0.98]"
          style={{ ...display, background: T.ash, color: T.onAsh, borderRadius: T.rPill, boxShadow: T.shadowMd, maxWidth: 320, opacity: installing ? 0.6 : 1 }}
        >
          {installing ? "Opening…" : "Install Atlas Major"}
        </button>
      ) : (
        <div className="w-full text-left" style={{ maxWidth: 320 }}>
          <div className="flex items-center gap-3 p-3" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
            <span className="text-[16px] font-semibold" style={{ ...display, color: T.accent }}>1</span>
            <span className="text-[13px]" style={{ ...body, color: T.ash }}>Open your browser's menu and tap "Add to Home Screen" or "Install App"</span>
          </div>
        </div>
      )}

      <p className="text-[11px] mt-6" style={{ ...body, color: T.ashFaint }}>Already installed? Open Atlas Major from your Home Screen instead of this browser tab.</p>
    </div>
  );
}

// Turns a Stripe Connect account's payouts.schedule object into a plain
// sentence fragment for the post-event payout celebration ("Payouts are
// ___."). No schedule cached yet (owner never triggered a checkPayoutsStatus
// refresh, or it's genuinely null) falls back to Stripe's own general
// default rather than guessing a specific cadence that might be wrong.
function formatPayoutSchedule(schedule) {
  if (!schedule || !schedule.interval) {
    return "on Stripe's standard schedule (typically every couple of business days) — check your Stripe dashboard for your exact timing";
  }
  const delay = typeof schedule.delay_days === "number" ? schedule.delay_days : null;
  const delayPhrase = delay ? ` — expect it in your bank within about ${delay} business day${delay === 1 ? "" : "s"} after that` : "";
  if (schedule.interval === "manual") {
    return "released manually by Atlas — reach out on Discord if you're ever unsure when to expect it";
  }
  if (schedule.interval === "daily") {
    return `sent out daily${delayPhrase}`;
  }
  if (schedule.interval === "weekly") {
    const day = schedule.weekly_anchor ? schedule.weekly_anchor.charAt(0).toUpperCase() + schedule.weekly_anchor.slice(1) : "the same day each week";
    return `sent out every ${day}${delayPhrase}`;
  }
  if (schedule.interval === "monthly") {
    const anchor = typeof schedule.monthly_anchor === "number" ? schedule.monthly_anchor : null;
    return `sent out on day ${anchor || "\u2014"} of each month${delayPhrase}`;
  }
  return "on Stripe's standard schedule — check your Stripe dashboard for your exact timing";
}

// Deliberately a small dismissable-by-ignoring floating bar, not a modal
// — a new build being ready is never
// urgent enough to block whatever the owner is doing (managing a field,
// checking a player in at the gate), so this never force-reloads on its
// own. It only reloads when the owner themselves taps Refresh.
function UpdateAvailableToast({ onRefresh }) {
  return (
    <div
      className="fixed left-4 right-4 flex items-center justify-between gap-3 px-4 py-3"
      style={{
        bottom: 84,
        background: T.glassFill,
        backdropFilter: T.glassBlur,
        WebkitBackdropFilter: T.glassBlur,
        border: T.glassBorder,
        borderRadius: T.rFloat,
        boxShadow: T.shadowFloat,
        zIndex: 1800,
      }}
    >
      <p className="text-[13px] font-medium" style={{ ...body, color: T.ash }}>
        A new version of Atlas is ready.
      </p>
      <button
        onClick={onRefresh}
        className="flex items-center gap-1.5 px-3.5 py-2 text-[12px] font-semibold flex-shrink-0 transition-transform duration-100 active:scale-95"
        style={{ ...display, background: T.ash, color: T.onAsh, borderRadius: T.rPill }}
      >
        <RotateCcw size={13} />
        Refresh
      </button>
    </div>
  );
}

const WELCOME_KEYFRAMES = `
@keyframes welcomePop {
  0% { transform: scale(0.3); opacity: 0; }
  60% { transform: scale(1.08); opacity: 1; }
  100% { transform: scale(1); opacity: 1; }
}
@keyframes welcomeGlow {
  0%, 100% { filter: drop-shadow(0 0 24px rgba(255,255,255,0.3)); }
  50% { filter: drop-shadow(0 0 44px rgba(255,255,255,0.55)); }
}
@keyframes welcomeIn {
  0% { opacity: 0; }
  100% { opacity: 1; }
}
`;

// Shown once, right after an owner claims a field, before they land on
// that field's dashboard — same immersive full-bleed treatment as the
// player app's patch-unlock moment (same brand blue, #002C48 = T.ash)
// so the two apps feel like one product even though this is a separate
// codebase. Purely a UI beat: nothing is persisted, so it only ever
// appears in the instant right after a successful claim, never again
// on a later login for that same field.
function ClaimWelcomeScreen({ fieldName, onContinue }) {
  return (
    <div
      className="fixed inset-0 flex flex-col items-center justify-center px-8"
      style={{ background: "rgba(0,44,72,0.97)", zIndex: 3000, animation: "welcomeIn 0.3s ease-out" }}
    >
      <style>{WELCOME_KEYFRAMES}</style>

      <div className="relative mb-7" style={{ animation: "welcomeGlow 2.4s ease-in-out infinite" }}>
        <div style={{ position: "absolute", inset: -40, background: "radial-gradient(circle, rgba(255,255,255,0.22) 0%, transparent 70%)", borderRadius: "50%" }} />
        <div
          className="overflow-hidden"
          style={{ width: 110, height: 110, borderRadius: 16, position: "relative", animation: "welcomePop 0.55s cubic-bezier(0.34,1.56,0.64,1)" }}
        >
          <img src={`${import.meta.env.BASE_URL}logo.jpg`} alt="Atlas" className="w-full h-full" style={{ objectFit: "cover" }} />
        </div>
      </div>

      <div className="text-[24px] font-bold text-center px-2 mb-2" style={{ ...display, color: "#FFFFFF", lineHeight: 1.3 }}>
        Welcome to Atlas, {fieldName}!
      </div>
      <div className="text-[14px] text-center mb-9 px-6" style={{ ...body, color: "rgba(255,255,255,0.75)" }}>
        Your field is live. Let's get your events, waivers, and payouts set up.
      </div>

      <button
        onClick={onContinue}
        className="px-9 py-3.5 font-semibold text-[14px] transition-transform duration-100 active:scale-95"
        style={{ ...display, background: "#FFFFFF", color: "#111315", borderRadius: 999 }}
      >
        Let's get started
      </button>
    </div>
  );
}

/* ---------- App shell ---------- */
// Shown only to someone who is both a field owner and an organizer, when they
// start a new event: at one of their own fields (a regular field event), or
// at another venue (an Atlas Major, venue typed in or copied from the
// directory). Deliberately a plain choice — whether an own-field event can
// ALSO run as a Major is a Phase 2 decision.
function NewEventChoiceScreen({ myFields, onBack, onPickField, onPickVenue }) {
  return (
    <div className="h-screen flex flex-col" style={{ ...flatBg }}>
      <div className="px-5 pt-5 pb-3 flex items-center gap-3">
        <button onClick={onBack} className="p-1" aria-label="Back"><ChevronLeft size={22} color={T.ash} /></button>
        <h1 className="text-[18px] font-semibold" style={{ ...display, color: T.ash }}>Where's this event?</h1>
      </div>
      <div className="flex-1 overflow-y-auto px-5 pb-8 flex flex-col gap-3">
        {myFields.map((f) => (
          <button
            key={f.id}
            onClick={() => onPickField(f)}
            className="w-full p-4 text-left transition-transform duration-100 active:scale-[0.98]"
            style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}
          >
            <div className="text-[14px] font-semibold" style={{ ...display, color: T.ash }}>At {f.name}</div>
            <div className="text-[12px]" style={{ ...body, color: T.ashDim }}>Your field — a regular field event.</div>
          </button>
        ))}
        <button
          onClick={onPickVenue}
          className="w-full p-4 text-left transition-transform duration-100 active:scale-[0.98]"
          style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}
        >
          <div className="text-[14px] font-semibold" style={{ ...display, color: T.ash }}>At another venue</div>
          <div className="text-[12px]" style={{ ...body, color: T.ashDim }}>You'll enter the venue's name and address — or copy it from an Atlas field.</div>
        </button>
      </div>
    </div>
  );
}

// ===========================================================================
// Field Staff Logins (2026-10-27)
// ===========================================================================
// Owner side: Settings → Manage Staff. Staff side: verify email → staff
// agreement → today's events → roster (staffMode) → check-in. Server rules
// do the real enforcement; see firestore.rules and functions/staff.js.

// ===========================================================================
// Staff controls (2026-11-29)
// ===========================================================================
// Crew list (people, Permanent, default jobs, crew schedule), the event's
// Staff tab, the after-publish prompt, the staff home (today + upcoming with
// Can't Make It) and the Pack List check. Server rules + triggers do the
// enforcing (atlas-players-app). Keep this block identical in the owners app
// and the Major app. Project doc claude/atlas-major-staff-scope.md.

function staffShortDate(d, endD) {
  if (!d) return "";
  const f = (x) => new Date(x + "T00:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  return endD && endD !== d ? `${f(d)} – ${f(endD)}` : f(d);
}

function JobChips({ perms, onToggle, disabled }) {
  const p = cleanPerms(perms, false);
  return (
    <div className="flex gap-1 flex-wrap">
      {VISIBLE_STAFF_JOBS.map((j) => {
        const on = p[j];
        return (
          <button
            key={j}
            type="button"
            disabled={disabled || !onToggle}
            onClick={() => onToggle && onToggle({ ...p, [j]: !on })}
            className="px-2 py-1 text-[11px] font-semibold flex items-center gap-1 transition-transform duration-100 active:scale-95"
            style={{ ...body, borderRadius: 999, border: `1px solid ${on ? T.accent : T.line}`, background: on ? T.tint : "transparent", color: on ? T.accent : T.ashFaint, opacity: disabled ? 0.6 : 1 }}
          >
            {on ? <Check size={11} /> : null}
            {STAFF_JOB_LABELS[j]}
          </button>
        );
      })}
    </div>
  );
}

function OnOffSwitch({ on, onChange, disabled, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className="relative flex-shrink-0 transition-transform duration-100 active:scale-95"
      style={{ width: 44, height: 26, borderRadius: 999, background: on ? T.good : T.panelAlt, border: `1px solid ${on ? T.good : T.line}`, opacity: disabled ? 0.6 : 1 }}
    >
      <span style={{ position: "absolute", top: 2, left: on ? 20 : 2, width: 20, height: 20, borderRadius: 999, background: on ? T.onGood : T.ashFaint, transition: "left 120ms" }} />
    </button>
  );
}

// ── Discount codes (2026-12-08) ───────────────────────────────────────
// owners/{uid}/discountCodes/{KEY}. KEY = the code in capitals with spaces
// removed, so "I did OCS", "IDIDOCS" and "i did ocs" are the same code;
// `code` keeps how the organizer typed it (in capitals) for display.
// Private to the organizer; checkout reads it server-side (Phase B).
// Decided 2026-12-08 (Michael):
//   - % or $ off the WHOLE order (role prices + add-ons included); $ is per
//     order, not per ticket. Atlas's fee is on the discounted price.
//   - Never makes an order free: the discounted order can't go below $1.50.
//   - maxPerPlayer counts purchases per buyer account.
//   - A refunded/canceled booking gives its use back.
//   - Doesn't stack with a team rate; the player gets the better one.
//   - `uses` is kept by the server only (firestore.rules).
const DISCOUNT_FLOOR_CENTS = 150;
const discountKey = (code) => String(code || "").toUpperCase().replace(/ /g, "");
const cleanDiscountCode = (code) => String(code || "").toUpperCase().replace(/[^A-Z0-9 _-]/g, "").replace(/ {2,}/g, " ").slice(0, 30);
function discountLabel(d) {
  if (d.kind === "percent") return `${d.percentOff}% off`;
  const c = d.amountOffCents || 0;
  return `$${c % 100 === 0 ? c / 100 : (c / 100).toFixed(2)} off the order`;
}
const blankDiscountForm = () => ({ code: "", kind: "percent", amount: "", eventIds: [], startsOn: "", endsOn: "", maxUses: "", maxPerPlayer: "1" });

// Booking email (2026-12-18, RealSim "military orders"; scope:
// claude/atlas-major-booking-email-orders-scope.md). The organizer's message
// for every confirmation email, plus PDFs sent to everyone, to one team, or
// to one role. Files are private (hostEventDocs/{uid}/{eventId}/…); Cloud
// Functions attach the right ones per player. Only bookings made after a
// file is added get it (nothing is re-sent), except people whose team
// changes or who receive a moved ticket.
const BOOKING_DOC_MAX = 10 * 1024 * 1024;
const BOOKING_MSG_MAX = 2000;
function bookingDocScopes(ev) {
  const groups = Array.isArray(ev.selectionGroups) ? ev.selectionGroups : [];
  const out = [{ value: "all", label: "Everyone" }];
  for (const g of groups.filter((x) => x && x.kind === "team")) {
    for (const ch of g.choices || []) out.push({ value: `${g.id}|${ch.id}`, label: `Team: ${ch.label}` });
  }
  for (const g of groups.filter((x) => x && x.kind === "role")) {
    const tg = groups.find((x) => x.id === g.showIf?.groupId);
    const team = tg?.choices?.find((x) => x.id === g.showIf?.choiceId);
    for (const ch of g.choices || []) out.push({ value: `${g.id}|${ch.id}`, label: `Role: ${ch.label}${team ? ` (${team.label})` : ""}` });
  }
  return out;
}
const scopeValue = (s) => (s === "all" || !s ? "all" : `${s.groupId}|${s.choiceId}`);
const scopeFromValue = (v) => (v === "all" ? "all" : { groupId: v.split("|")[0], choiceId: v.split("|")[1] });
const fmtMb = (n) => `${(n / (1024 * 1024)).toFixed(n < 1024 * 1024 ? 2 : 1)} MB`;

function BookingEmailScreen({ ev, onBack, updateEvent }) {
  const isDesktop = useIsDesktop();
  const saved = ev.bookingEmail || {};
  const [message, setMessage] = useState(saved.message || "");
  const [docs, setDocs] = useState(() => (Array.isArray(saved.docs) ? saved.docs : []));
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const scopes = bookingDocScopes(ev);
  const fileRef = useRef(null);
  const uploadedHere = useRef([]);
  const dirty = message.trim() !== (saved.message || "").trim() || JSON.stringify(docs) !== JSON.stringify(Array.isArray(saved.docs) ? saved.docs : []);

  const onPick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.type !== "application/pdf" && !/\.pdf$/i.test(file.name)) { setError("Only PDF files can be attached."); return; }
    if (file.size > BOOKING_DOC_MAX) { setError(`That file is ${fmtMb(file.size)}. The limit is 10 MB per PDF.`); return; }
    setError("");
    setUploading(true);
    const id = `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const path = `hostEventDocs/${ev.hostOwnerId}/${ev.id}/${id}.pdf`;
    try {
      await uploadBytes(ref(storage, path), file, { contentType: "application/pdf" });
      uploadedHere.current.push(path);
      setDocs((prev) => [...prev, { id, path, filename: file.name.slice(0, 80), size: file.size, scope: "all", updatedAt: new Date().toISOString() }]);
    } catch (err) {
      console.error("upload booking doc:", err);
      setError("Couldn't upload that file. Try again.");
    } finally {
      setUploading(false);
    }
  };
  const save = async () => {
    setBusy(true);
    setError("");
    try {
      const clean = docs.map((d) => ({ id: d.id, path: d.path, filename: String(d.filename || "").trim().slice(0, 80) || "Orders.pdf", size: d.size, scope: d.scope, updatedAt: d.updatedAt || null }));
      await updateEvent(ev.id, { bookingEmail: { message: message.trim().slice(0, BOOKING_MSG_MAX), docs: clean } });
      // Files removed from the list: delete them (best effort).
      const keep = new Set(clean.map((d) => d.path));
      for (const d of Array.isArray(saved.docs) ? saved.docs : []) if (!keep.has(d.path)) deleteObject(ref(storage, d.path)).catch(() => {});
      uploadedHere.current = [];
      onBack();
    } catch (err) {
      console.error("save booking email:", err);
      setError("Couldn't save. Try again.");
      setBusy(false);
    }
  };
  const back = () => {
    if (dirty && !window.confirm("Leave without saving the booking email?")) return;
    // Uploaded on this screen but never saved: remove them.
    for (const p of uploadedHere.current) deleteObject(ref(storage, p)).catch(() => {});
    onBack();
  };
  const inputStyle = { ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash, boxSizing: "border-box", minWidth: 0, maxWidth: "100%" };
  const small = { ...mono, color: T.ashFaint, letterSpacing: "0.04em" };
  return (
    <div className="h-full overflow-y-auto pb-24" style={{ ...flatBg }}>
      <StaffHeader title="Booking Email" sub={ev.title} onBack={back} />
      <div className="px-6 pt-4">
        <DeskSections desktop={isDesktop} heads={DESK_HEADS}>
        <p data-full className="text-[12px] mb-4" style={{ ...body, color: T.ashDim }}>
          Added to every booking confirmation for this event, under Atlas's ticket details. Only players who book after you save get it; Atlas doesn't re-send to people already booked, except a player whose team changes or who gets a moved ticket.
        </p>

        <Eyebrow>Message to players</Eyebrow>
        <textarea value={message} onChange={(e) => setMessage(e.target.value.slice(0, BOOKING_MSG_MAX))} rows={5} placeholder="e.g. Report to the TOC by 0800 Friday. Bring 1 case of water per ticket."
          className="w-full px-3 py-2.5 text-[14px] outline-none mb-1" style={{ ...inputStyle, resize: "vertical", display: "block" }} />
        <p className="text-[10px] mb-5 text-right" style={small}>{message.length}/{BOOKING_MSG_MAX}</p>

        <Eyebrow>PDF attachments</Eyebrow>
        <p className="text-[11px] mb-2" style={{ ...body, color: T.ashFaint }}>
          Each PDF goes to everyone, to one team, or to one role (for example a team's military orders). A player gets the everyone files plus their own team's and role's. Up to 10 MB each. Files are private: players only get them by email.
        </p>
        {docs.map((d, i) => (
          <div key={d.id} className="mb-3 p-2.5" style={{ background: T.panel, borderRadius: T.rCard, border: `1px solid ${T.line}` }}>
            <div className="flex gap-2 mb-2 items-center">
              <input value={d.filename} onChange={(e) => setDocs((prev) => prev.map((x, j) => (j === i ? { ...x, filename: e.target.value.slice(0, 80) } : x)))}
                className="flex-1 min-w-0 px-2.5 py-2 text-[13px] bg-transparent outline-none" style={inputStyle} aria-label="File name players see" />
              <button onClick={() => setDocs((prev) => prev.filter((_, j) => j !== i))} aria-label="Remove file" className="w-9 h-9 flex-shrink-0 flex items-center justify-center transition-transform duration-100 active:scale-90" style={{ background: T.panelAlt, borderRadius: T.rPill }}>
                <Trash2 size={14} color={T.alert} />
              </button>
            </div>
            <div className="flex gap-2 items-center">
              <label className="flex-1 min-w-0">
                <span className="block text-[9px] font-semibold uppercase mb-0.5" style={small}>Goes to</span>
                <select value={scopeValue(d.scope)} onChange={(e) => setDocs((prev) => prev.map((x, j) => (j === i ? { ...x, scope: scopeFromValue(e.target.value) } : x)))}
                  className="w-full px-2 py-2 text-[13px] outline-none" style={{ ...inputStyle, colorScheme: T.scheme }}>
                  {scopes.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                  {!scopes.some((s) => s.value === scopeValue(d.scope)) && <option value={scopeValue(d.scope)}>A team or role that no longer exists</option>}
                </select>
              </label>
              <span className="text-[11px] pt-3" style={{ ...mono, color: T.ashFaint }}>{fmtMb(d.size || 0)}</span>
            </div>
          </div>
        ))}
        <input ref={fileRef} type="file" accept="application/pdf,.pdf" onChange={onPick} style={{ display: "none" }} />
        <button onClick={() => fileRef.current?.click()} disabled={uploading} className="flex items-center gap-1.5 text-[12px] font-semibold mb-5 transition-transform duration-100 active:scale-95" style={{ ...body, color: T.accent, minHeight: 36, opacity: uploading ? 0.6 : 1 }}>
          <Upload size={14} /> {uploading ? "Uploading…" : "Add PDF"}
        </button>
        {scopes.length === 1 && <p className="text-[11px] mb-4" style={{ ...body, color: T.ashFaint }}>Add teams and roles in the event editor to send files to one team or role.</p>}

        {error && <p className="text-[13px] mb-3" style={{ ...body, color: T.alert }}>{error}</p>}
        <PrimaryButton onClick={save} disabled={busy || uploading || !dirty}>{busy ? "Saving…" : "Save Booking Email"}</PrimaryButton>
        </DeskSections>
      </div>
    </div>
  );
}

// Schedule of events on its own (2026-12-18): reached from the event
// overview, so late changes don't mean walking through the whole editor.
function EventScheduleScreen({ ev, onBack, updateEvent }) {
  const [rows, setRows] = useState(() => scheduleToForm(ev.schedule));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dirty = JSON.stringify(rows) !== JSON.stringify(scheduleToForm(ev.schedule));
  const save = async () => {
    const r = scheduleFromForm(rows, { date: ev.date, endDate: ev.endDate });
    if (r.error) { setError(r.error); return; }
    setBusy(true);
    setError("");
    try {
      const changed = JSON.stringify(r.schedule) !== JSON.stringify(ev.schedule || []);
      if (changed) await updateEvent(ev.id, { schedule: r.schedule, scheduleUpdatedAt: new Date() });
      onBack();
    } catch (err) {
      console.error("save schedule:", err);
      setError("Couldn't save the schedule. Try again.");
      setBusy(false);
    }
  };
  const back = () => { if (!dirty || window.confirm("Leave without saving the schedule?")) onBack(); };
  return (
    <div className="h-full overflow-y-auto pb-24" style={{ ...flatBg }}>
      <StaffHeader title="Schedule of Events" sub={ev.title} onBack={back} />
      <div className="px-6 pt-4">
        <ScheduleEditor value={rows} onChange={setRows} date={ev.date} endDate={ev.endDate} />
        {error && <p className="text-[13px] mb-3" style={{ ...body, color: T.alert }}>{error}</p>}
        <PrimaryButton onClick={save} disabled={busy || !dirty}>{busy ? "Saving…" : "Save Schedule"}</PrimaryButton>
        <p className="text-[11px] mt-2" style={{ ...body, color: T.ashFaint }}>Players see it on the event page and from their event card in the Atlas app, marked with when it was last updated.</p>
      </div>
    </div>
  );
}

function DiscountCodesScreen({ uid, events, onBack }) {
  const [codes, setCodes] = useState(null);
  const [form, setForm] = useState(null); // null | { ...fields, editing: key|null }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(null);
  const inputStyle = { ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash };
  const labelStyle = { ...mono, color: T.ashFaint, letterSpacing: "0.04em" };

  useEffect(() => {
    if (!uid) return undefined;
    return onSnapshot(collection(db, "owners", uid, "discountCodes"), (snap) => {
      setCodes(snap.docs.map((d) => ({ key: d.id, ...d.data() })).sort((a, b) => a.key.localeCompare(b.key)));
    }, (err) => { console.error("discount codes failed:", err); setError("Couldn't load your codes."); setCodes([]); });
  }, [uid]);

  // Your own Majors that haven't ended, plus anything a code already names.
  const today = localDateStr();
  const myEvents = (events || []).filter((e) => e.hostOwnerId === uid && !e.deleted && !e.canceled);
  const eventName = (id) => myEvents.find((e) => e.id === id)?.title || "An event";
  const pickable = (sel) => myEvents
    .filter((e) => (e.endDate || e.date || "") >= today || sel.includes(e.id))
    .sort((a, b) => (a.date || "").localeCompare(b.date || ""));

  const startNew = () => { setForm({ ...blankDiscountForm(), editing: null }); setError(""); setNotice(""); };
  const startEdit = (d) => {
    setForm({
      code: d.code, kind: d.kind,
      amount: d.kind === "percent" ? String(d.percentOff) : String((d.amountOffCents || 0) / 100),
      eventIds: d.eventIds || [], startsOn: d.startsOn || "", endsOn: d.endsOn || "",
      maxUses: d.maxUses != null ? String(d.maxUses) : "", maxPerPlayer: d.maxPerPlayer != null ? String(d.maxPerPlayer) : "",
      editing: d.key,
    });
    setError(""); setNotice("");
  };

  const save = async () => {
    const key = form.editing || discountKey(form.code);
    const code = form.editing ? codes.find((c) => c.key === form.editing)?.code : cleanDiscountCode(form.code).trim();
    if (!/^[A-Z0-9_-]{3,24}$/.test(key)) { setError("Codes are 3 to 24 letters or numbers (spaces, - and _ are fine)."); return; }
    if (!form.editing && codes.some((c) => c.key === key)) { setError(`You already have ${codes.find((c) => c.key === key).code}. Edit that one instead.`); return; }
    const n = parseFloat(form.amount);
    let percentOff = null;
    let amountOffCents = null;
    if (form.kind === "percent") {
      if (!Number.isInteger(n) || n < 1 || n > 99) { setError("Percent off has to be a whole number from 1 to 99."); return; }
      percentOff = n;
    } else {
      amountOffCents = Math.round(n * 100);
      if (!Number.isFinite(n) || amountOffCents < 1 || amountOffCents > 100000) { setError("Enter a dollar amount off, like 10."); return; }
    }
    if (form.startsOn && form.endsOn && form.endsOn < form.startsOn) { setError("The end date is before the start date."); return; }
    const toLimit = (v, max) => { const x = parseInt(v, 10); return Number.isInteger(x) && x >= 1 ? Math.min(x, max) : null; };
    const existing = form.editing ? codes.find((c) => c.key === form.editing) : null;
    const data = {
      code, kind: form.kind, percentOff, amountOffCents,
      eventIds: form.eventIds.slice(0, 50),
      startsOn: form.startsOn || null, endsOn: form.endsOn || null,
      maxUses: toLimit(form.maxUses, 100000), maxPerPlayer: toLimit(form.maxPerPlayer, 100),
      paused: existing ? !!existing.paused : false,
      uses: existing ? (existing.uses || 0) : 0,
      createdAt: existing ? existing.createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    setBusy(true); setError("");
    try {
      // Editing leaves uses/createdAt alone, so a sale counted by the server
      // while the form was open isn't overwritten.
      if (existing) {
        const { uses, createdAt, ...rest } = data; // eslint-disable-line no-unused-vars
        await updateDoc(doc(db, "owners", uid, "discountCodes", key), rest);
      } else {
        await setDoc(doc(db, "owners", uid, "discountCodes", key), data);
      }
      setNotice(`${code} saved.`);
      setForm(null);
    } catch (err) {
      console.error("save discount code failed:", err);
      setError("Couldn't save that code. Try again.");
    } finally { setBusy(false); }
  };

  const togglePause = async (d) => {
    setError(""); setNotice("");
    try {
      await updateDoc(doc(db, "owners", uid, "discountCodes", d.key), { paused: !d.paused, updatedAt: serverTimestamp() });
      setNotice(d.paused ? `${d.code} is on again.` : `${d.code} is paused. Players can't use it until you turn it back on.`);
    } catch (err) { console.error("pause discount failed:", err); setError("Couldn't change that code."); }
  };
  const remove = async (d) => {
    setError(""); setNotice("");
    try {
      await deleteDoc(doc(db, "owners", uid, "discountCodes", d.key));
      setConfirmDelete(null);
      setNotice(`${d.code} deleted. Tickets already bought with it keep their discount.`);
    } catch (err) { console.error("delete discount failed:", err); setError("Couldn't delete that code."); }
  };

  const status = (d) => {
    if (d.paused) return ["Paused", T.ashFaint];
    if (d.endsOn && d.endsOn < today) return ["Ended", T.ashFaint];
    if (d.maxUses != null && (d.uses || 0) >= d.maxUses) return ["Used up", T.ashFaint];
    if (d.startsOn && d.startsOn > today) return ["Scheduled", T.ashDim];
    return ["Active", T.good];
  };

  return (
    <div className="h-full overflow-y-auto pb-24" style={{ ...flatBg }}>
      <StaffHeader title="Discount Codes" sub="Codes players type at checkout" onBack={onBack} />
      <div className="px-6 pt-4">
        <p className="text-[12px] mb-4" style={{ ...body, color: T.ashDim }}>
          A code takes a percent or dollar amount off the whole order, including role prices and add-ons. An order never drops below $1.50. Codes don't combine with team rates; players get whichever saves more.
        </p>
        {notice && <p className="text-[13px] mb-3" style={{ ...body, color: T.good }}>{notice}</p>}
        {error && !form && <p className="text-[13px] mb-3" style={{ ...body, color: T.alert }}>{error}</p>}

        <div className="desk-side">
        <div>
        {form ? (
          <div className="p-4 mb-4" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
            <div className="text-[15px] font-semibold mb-3" style={{ ...body, color: T.ash }}>{form.editing ? `Edit ${form.code}` : "New code"}</div>
            <span className="text-[9px] font-semibold uppercase block mb-1" style={labelStyle}>Code</span>
            <input value={form.code} disabled={!!form.editing} onChange={(e) => setForm({ ...form, code: cleanDiscountCode(e.target.value) })} placeholder="e.g. I DID OCS" autoCapitalize="characters"
              className="w-full px-2.5 py-2 mb-1 text-[15px] font-semibold outline-none" style={{ ...inputStyle, ...mono, opacity: form.editing ? 0.6 : 1 }} />
            <p className="text-[11px] mb-3" style={{ ...body, color: T.ashFaint }}>
              {form.editing ? "A code can't be renamed. Delete it and make a new one instead." : "Players can type it in capitals or lower case, with or without the spaces."}
            </p>

            <div className="flex gap-1 mb-2 p-1" style={{ background: T.panelAlt, borderRadius: 999 }}>
              {[["percent", "% off"], ["amount", "$ off"]].map(([k, l]) => (
                <button key={k} onClick={() => setForm({ ...form, kind: k })} className="flex-1 py-1.5 text-[12px] font-semibold" style={{ ...body, borderRadius: 999, background: form.kind === k ? T.panel : "transparent", color: form.kind === k ? T.ash : T.ashDim, minHeight: 36 }}>{l}</button>
              ))}
            </div>
            <div className="flex items-center gap-2 mb-1">
              {form.kind === "amount" && <span className="text-[15px]" style={{ ...body, color: T.ashDim }}>$</span>}
              <input value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value.replace(form.kind === "percent" ? /[^0-9]/g : /[^0-9.]/g, "") })} inputMode={form.kind === "percent" ? "numeric" : "decimal"} placeholder={form.kind === "percent" ? "10" : "10.00"}
                className="w-28 px-2.5 py-2 text-[15px] outline-none" style={inputStyle} />
              {form.kind === "percent" && <span className="text-[15px]" style={{ ...body, color: T.ashDim }}>%</span>}
            </div>
            <p className="text-[11px] mb-3" style={{ ...body, color: T.ashFaint }}>
              {form.kind === "percent" ? "Off the whole order." : "Off the whole order, not each ticket."}
            </p>

            <span className="text-[9px] font-semibold uppercase block mb-1" style={labelStyle}>Events {form.eventIds.length === 0 ? "· none ticked = all your events" : ""}</span>
            {pickable(form.eventIds).length === 0 ? (
              <p className="text-[12px] mb-3" style={{ ...body, color: T.ashFaint }}>No upcoming events. It'll work on all of them.</p>
            ) : (
              <div className="mb-3">
                {pickable(form.eventIds).map((e) => (
                  <label key={e.id} className="flex items-center gap-2 text-[13px]" style={{ ...body, color: T.ashDim, minHeight: 36 }}>
                    <input type="checkbox" checked={form.eventIds.includes(e.id)} onChange={(ev) => setForm({ ...form, eventIds: ev.target.checked ? [...form.eventIds, e.id] : form.eventIds.filter((x) => x !== e.id) })} />
                    <span className="truncate">{e.title || "Untitled event"}</span>
                    {e.date && <span className="flex-shrink-0 text-[11px]" style={{ ...mono, color: T.ashFaint }}>{e.date}</span>}
                  </label>
                ))}
              </div>
            )}

            <div className="flex gap-2">
              <div className="flex-1 min-w-0"><TextField label="Starts (optional)" type="date" value={form.startsOn} onChange={(v) => setForm({ ...form, startsOn: v })} /></div>
              <div className="flex-1 min-w-0"><TextField label="Ends (optional)" type="date" value={form.endsOn} onChange={(v) => setForm({ ...form, endsOn: v })} /></div>
            </div>
            <div className="flex gap-2">
              <div className="flex-1 min-w-0"><TextField label="Total uses" value={form.maxUses} onChange={(v) => setForm({ ...form, maxUses: v.replace(/[^0-9]/g, "") })} placeholder="Unlimited" /></div>
              <div className="flex-1 min-w-0"><TextField label="Per player" value={form.maxPerPlayer} onChange={(v) => setForm({ ...form, maxPerPlayer: v.replace(/[^0-9]/g, "") })} placeholder="Unlimited" /></div>
            </div>
            <p className="text-[11px] mb-3 -mt-1" style={{ ...body, color: T.ashFaint }}>
              Each purchase is one use, even with several tickets in it. "Per player" counts purchases by the same Atlas account. A refunded ticket gives its use back.
            </p>

            {error && <p className="text-[13px] mb-2" style={{ ...body, color: T.alert }}>{error}</p>}
            <div className="flex gap-2">
              <button onClick={() => { setForm(null); setError(""); }} className="px-4 text-[14px] font-semibold" style={{ ...body, minHeight: 48, borderRadius: 12, border: `1px solid ${T.line}`, color: T.ash }}>Cancel</button>
              <button onClick={save} disabled={busy} className="flex-1 text-[14px] font-semibold transition-transform duration-100 active:scale-[0.98]" style={{ ...body, minHeight: 48, borderRadius: 12, background: T.accent, color: T.onAccent, opacity: busy ? 0.5 : 1 }}>
                {busy ? "Saving…" : form.editing ? "Save changes" : "Create code"}
              </button>
            </div>
          </div>
        ) : (
          <button onClick={startNew} className="w-full mb-4 p-4 flex items-center justify-center gap-2 text-[14px] font-semibold transition-transform duration-100 active:scale-[0.98]" style={{ ...body, background: T.accent, color: T.onAccent, borderRadius: T.rCard }}>
            <Plus size={16} /> New code
          </button>
        )}

        </div>
        <div>
        {codes === null ? (
          <p className="text-[13px]" style={{ ...body, color: T.ashFaint }}>Loading…</p>
        ) : codes.length === 0 ? (
          !form && <p className="text-[13px]" style={{ ...body, color: T.ashFaint }}>No codes yet.</p>
        ) : <div className="desk-tiles">{codes.map((d) => {
          const [label, color] = status(d);
          return (
            <div key={d.key} className="p-4 mb-3" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd, opacity: d.paused ? 0.7 : 1 }}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[16px] font-semibold truncate" style={{ ...mono, color: T.ash }}>{d.code}</span>
                <span className="text-[10px] font-semibold uppercase flex-shrink-0" style={{ ...mono, color, letterSpacing: "0.06em" }}>{label}</span>
              </div>
              <div className="text-[13px] mt-1" style={{ ...body, color: T.ashDim }}>{discountLabel(d)}</div>
              <div className="text-[12px] mt-1" style={{ ...body, color: T.ashFaint }}>
                {(d.eventIds || []).length ? d.eventIds.map(eventName).join(", ") : "All your events"}
                {(d.startsOn || d.endsOn) ? ` · ${d.startsOn ? `from ${d.startsOn}` : ""}${d.startsOn && d.endsOn ? " " : ""}${d.endsOn ? `until ${d.endsOn}` : ""}` : ""}
              </div>
              <div className="text-[12px] mt-1" style={{ ...body, color: T.ashFaint }}>
                Used {d.uses || 0}{d.maxUses != null ? ` of ${d.maxUses}` : ""} time{(d.uses || 0) === 1 && d.maxUses == null ? "" : "s"}{d.maxPerPlayer != null ? ` · ${d.maxPerPlayer} per player` : ""}
              </div>
              {confirmDelete === d.key ? (
                <div className="flex items-center gap-2 mt-3">
                  <span className="flex-1 text-[12px]" style={{ ...body, color: T.alert }}>Delete {d.code}?</span>
                  <button onClick={() => setConfirmDelete(null)} className="px-3 text-[13px] font-semibold" style={{ ...body, minHeight: 40, color: T.ashDim }}>Keep</button>
                  <button onClick={() => remove(d)} className="px-3 text-[13px] font-semibold" style={{ ...body, minHeight: 40, color: T.alert }}>Delete</button>
                </div>
              ) : (
                <div className="flex gap-2 mt-3">
                  <button onClick={() => startEdit(d)} className="flex-1 text-[13px] font-semibold" style={{ ...body, minHeight: 40, borderRadius: 10, border: `1px solid ${T.line}`, color: T.ash }}>Edit</button>
                  <button onClick={() => togglePause(d)} className="flex-1 text-[13px] font-semibold" style={{ ...body, minHeight: 40, borderRadius: 10, border: `1px solid ${T.line}`, color: T.ash }}>{d.paused ? "Turn on" : "Pause"}</button>
                  <button onClick={() => setConfirmDelete(d.key)} aria-label={`Delete ${d.code}`} className="w-10 flex items-center justify-center" style={{ minHeight: 40, borderRadius: 10, border: `1px solid ${T.line}` }}>
                    <Trash2 size={14} color={T.alert} />
                  </button>
                </div>
              )}
            </div>
          );
        })}</div>}
        </div>
        </div>
      </div>
    </div>
  );
}

function StaffHeader({ title, sub, onBack }) {
  return (
    <div className="desk-head px-6 pt-2 pb-4 flex items-center" style={{ borderBottom: `1px solid ${T.line}` }}>
      <button onClick={onBack} className="w-9 h-9 -ml-2 flex items-center justify-center transition-transform duration-100 active:scale-90">
        <ChevronLeft size={20} color={T.ash} />
      </button>
      <div className="flex-1 text-center mr-9 min-w-0">
        <h1 className="text-[18px] font-semibold truncate" style={{ ...display, color: T.ash }}>{title}</h1>
        {sub && <div className="text-[11px] truncate" style={{ ...body, color: T.ashFaint }}>{sub}</div>}
      </div>
    </div>
  );
}

const staffCard = () => ({ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd });

// Upcoming, live events that belong to a crew (field crew → that field's own
// events; organizer crew → that organizer's Majors).
function crewUpcomingEvents(events, scope) {
  const today = localDateStr();
  return (events || [])
    .filter((e) => !e.deleted && !e.canceled && e.date && (e.endDate || e.date) >= today)
    .filter((e) => (scope.kind === "organizer" ? e.hostOwnerId === scope.id : e.fieldId === scope.id && !e.hostOwnerId))
    .sort((a, b) => a.date.localeCompare(b.date) || (a.startTime || "").localeCompare(b.startTime || ""));
}

// Crew list + crew schedule. scopes: [{ kind, id, name }].
function CrewScreen({ scopes, events, onBack, onOpenEventStaff }) {
  const [idx, setIdx] = useState(0);
  const scope = scopes[idx] || scopes[0] || null;
  const [tab, setTab] = useState("crew");
  const { staff, invites, crewLoading } = useCrew(scope);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [rowBusy, setRowBusy] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmRemove, setConfirmRemove] = useState(null);
  const count = staff.length + invites.length;
  const atCap = count >= STAFF_CAP;

  const run = async (key, fn, ok) => {
    setRowBusy(key); setError(""); setNotice("");
    try { const r = await fn(); if (ok) setNotice(typeof ok === "function" ? ok(r) : ok); }
    catch (err) { console.error("crew action failed:", err); setError(staffErrorMessage(err)); }
    finally { setRowBusy(null); }
  };
  const handleAdd = async () => {
    setBusy(true); setError(""); setNotice("");
    try {
      const res = await inviteCrew(scope, name, email);
      setNotice(res?.emailSent ? `Invite sent to ${email.trim()}.` : "Invite saved, but the email didn't send. Tap Resend below.");
      setName(""); setEmail("");
    } catch (err) { console.error("inviteCrew failed:", err); setError(staffErrorMessage(err)); }
    finally { setBusy(false); }
  };

  if (!scope) return null;
  return (
    <div className="h-full overflow-y-auto pb-24" style={{ ...flatBg }}>
      <StaffHeader title="Crew" sub={scope.name} onBack={onBack} />
      <div className="px-6 pt-4">
        {scopes.length > 1 && (
          <div className="flex gap-1 mb-3 overflow-x-auto">
            {scopes.map((s, i) => (
              <button key={s.id} onClick={() => { setIdx(i); setError(""); setNotice(""); }} className="px-3 py-1.5 text-[12px] font-semibold flex-shrink-0" style={{ ...body, color: i === idx ? T.onAsh : T.ashDim, background: i === idx ? T.ash : T.panelAlt, borderRadius: 999 }}>{s.name}</button>
            ))}
          </div>
        )}
        <div className="flex gap-1 mb-4 p-1" style={{ background: T.panelAlt, borderRadius: 999 }}>
          {[["crew", "Crew"], ["schedule", "Schedule"]].map(([k, l]) => (
            <button key={k} onClick={() => setTab(k)} className="flex-1 py-1.5 text-[12px] font-semibold" style={{ ...body, borderRadius: 999, background: tab === k ? T.panel : "transparent", color: tab === k ? T.ash : T.ashDim }}>{l}</button>
          ))}
        </div>
        {error && <p className="text-[12px] mb-3" style={{ ...body, color: T.alert }}>{error}</p>}
        {notice && <p className="text-[12px] mb-3" style={{ ...body, color: T.good }}>{notice}</p>}

        {tab === "schedule" ? (
          <CrewSchedule scope={scope} staff={staff} events={crewUpcomingEvents(events, scope).slice(0, 10)} onOpenEventStaff={onOpenEventStaff} />
        ) : (
          <>
            <p className="text-[12px] mb-4" style={{ ...body, color: T.ashDim, lineHeight: 1.5 }}>
              Your crew signs in with their own login. Being on the crew doesn't give them access by itself: put them on the events they're working, or turn on <b>Permanent</b> for regulars so they're added to every new event. They only get access on the event's day, and only to the jobs you give them.
            </p>
            <div className="flex items-center justify-between mb-1">
              <Eyebrow>{scope.name}</Eyebrow>
              <span className="text-[11px] font-semibold" style={{ ...mono, color: atCap ? T.alert : T.ashFaint }}>{count} of {STAFF_CAP}</span>
            </div>
            {crewLoading ? (
              <div className="text-[13px] py-4 text-center" style={{ ...body, color: T.ashFaint }}>Loading…</div>
            ) : (
              <>
                {staff.length === 0 && invites.length === 0 && <p className="text-[12px] mb-4" style={{ ...body, color: T.ashFaint }}>No crew yet.</p>}
                <div className="desk-tiles">
                {staff.map((s) => (
                  <div key={s.id} className="mb-2 p-3" style={staffCard()}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium" style={{ ...body, color: T.ash }}>{s.name}</div>
                        <div className="text-[11px] truncate" style={{ ...body, color: T.ashFaint }}>{s.email}</div>
                        <div className="text-[11px] flex items-center gap-1" style={{ ...body, color: s.agreementVersion ? T.good : T.ashFaint }}>
                          {s.agreementVersion ? <><Check size={11} /> Set up</> : "Hasn't accepted the staff agreement yet"}
                        </div>
                      </div>
                      <button onClick={() => setConfirmRemove({ kind: "staff", id: s.id, name: s.name })} disabled={rowBusy === s.id} className="px-2.5 py-1.5 text-[11px] font-semibold flex-shrink-0" style={{ ...body, border: `1px solid ${T.alert}`, color: T.alert, borderRadius: T.rPill }}>Remove</button>
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[12px] font-semibold" style={{ ...body, color: T.ash }}>Permanent</div>
                        <div className="text-[11px]" style={{ ...body, color: T.ashFaint }}>{s.permanent ? "Added to every new event" : "Put on events one at a time"}</div>
                      </div>
                      <OnOffSwitch label={`Permanent: ${s.name}`} on={s.permanent === true} disabled={rowBusy === s.id} onChange={(v) => run(s.id, () => setCrewSettings(scope, s.id, { permanent: v }), v ? `${s.name} is permanent. They're being added to your upcoming events.` : `${s.name} won't be added to new events automatically.`)} />
                    </div>
                    <div className="mt-2">
                      <div className="text-[11px] mb-1" style={{ ...body, color: T.ashFaint }}>Usual jobs (you can change them for any one event)</div>
                      <JobChips perms={cleanPerms(s.defaultPermissions, true)} disabled={rowBusy === s.id} onToggle={(p) => run(s.id, () => setCrewSettings(scope, s.id, { defaultPermissions: p }))} />
                    </div>
                  </div>
                ))}
                </div>
                {invites.length > 0 && <div className="mt-4"><Eyebrow>Pending invites</Eyebrow></div>}
                {invites.map((inv) => (
                  <div key={inv.id} className="mb-2 p-3 flex items-center justify-between" style={staffCard()}>
                    <div className="min-w-0">
                      <div className="text-[13px] font-medium" style={{ ...body, color: T.ash }}>{inv.name}</div>
                      <div className="text-[11px] truncate" style={{ ...body, color: T.ashFaint }}>{inv.emailLower}</div>
                      <div className="text-[11px]" style={{ ...body, color: T.ashFaint }}>Invited — waiting for them to sign in</div>
                    </div>
                    <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
                      <button onClick={() => run(inv.id, () => resendCrewInvite(scope, inv.id), (r) => (r?.throttled ? "An invite went out under a minute ago." : r?.emailSent ? `Invite re-sent to ${inv.emailLower}.` : "The email didn't send. Try again in a moment."))} disabled={rowBusy === inv.id} className="px-2.5 py-1.5 text-[11px] font-semibold" style={{ ...body, border: `1px solid ${T.accent}`, color: T.accent, borderRadius: T.rPill }}>Resend</button>
                      <button onClick={() => setConfirmRemove({ kind: "invite", id: inv.id, name: inv.name })} disabled={rowBusy === inv.id} className="px-2.5 py-1.5 text-[11px] font-semibold" style={{ ...body, border: `1px solid ${T.line}`, color: T.ashDim, borderRadius: T.rPill }}>Cancel</button>
                    </div>
                  </div>
                ))}
              </>
            )}
            <div className="mt-5 lg:max-w-[620px]">
              <Eyebrow>Add to crew</Eyebrow>
              {atCap ? (
                <p className="text-[12px] mb-4" style={{ ...body, color: T.ashDim }}>{STAFF_CAP} of {STAFF_CAP} on your crew. Remove someone to add another.</p>
              ) : (
                <>
                  <TextField label="Name" value={name} onChange={setName} placeholder="Jake Smith" />
                  <TextField label="Email" type="email" value={email} onChange={setEmail} placeholder="jake@example.com" />
                  <p className="text-[11px] mb-3" style={{ ...body, color: T.ashFaint }}>We'll email them a link to this app. They sign in with this exact address, confirm it, and accept a short staff agreement.</p>
                  <PrimaryButton onClick={handleAdd} disabled={busy || !name.trim() || !email.trim()}>{busy ? "Sending…" : "Send Invite"}</PrimaryButton>
                </>
              )}
            </div>
          </>
        )}
      </div>

      {confirmRemove && (
        <div className="fixed inset-0 flex items-center justify-center px-6" style={{ background: "rgba(0,0,0,0.5)", zIndex: 2000 }} onClick={() => rowBusy === null && setConfirmRemove(null)}>
          <div onClick={(e) => e.stopPropagation()} className="w-full p-5" style={{ background: T.panel, borderRadius: 8, maxWidth: 340 }}>
            <div className="text-[15px] font-semibold mb-1" style={{ ...display, color: T.ash }}>{confirmRemove.kind === "staff" ? `Remove ${confirmRemove.name}?` : `Cancel ${confirmRemove.name}'s invite?`}</div>
            <p className="text-[13px] mb-4" style={{ ...body, color: T.ashDim }}>{confirmRemove.kind === "staff" ? "They're taken off every event and lose access right away. Check-ins they already did stay on the roster." : "The link in their email won't give them access anymore."}</p>
            <div className="flex gap-2">
              <button onClick={() => setConfirmRemove(null)} disabled={rowBusy !== null} className="flex-1 py-2.5 text-[13px] font-medium" style={{ ...body, border: `1px solid ${T.line}`, color: T.ashDim, borderRadius: T.rPill }}>Never mind</button>
              <button
                onClick={async () => {
                  const c = confirmRemove;
                  await run(c.id, () => (c.kind === "staff" ? removeCrewMember(scope, c.id) : cancelCrewInvite(scope, c.id)), c.kind === "staff" ? `${c.name} is off the crew.` : "Invite canceled.");
                  setConfirmRemove(null);
                }}
                disabled={rowBusy !== null}
                className="flex-1 py-2.5 text-[13px] font-semibold"
                style={{ ...display, background: T.alert, color: T.onAlert, borderRadius: T.rPill, opacity: rowBusy !== null ? 0.6 : 1 }}
              >
                {rowBusy !== null ? "Removing…" : confirmRemove.kind === "staff" ? "Remove" : "Cancel Invite"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// People down the side, upcoming events across the top. Tap a square to put
// someone on (their usual jobs) or take them off. ✓ on · — off · ✕ can't make it.
function CrewSchedule({ scope, staff, events, onOpenEventStaff }) {
  const ids = events.map((e) => e.id);
  const byEvent = useAssignmentsForEvents(ids);
  const [busyKey, setBusyKey] = useState(null);
  const [error, setError] = useState("");
  if (staff.length === 0) return <p className="text-[12px]" style={{ ...body, color: T.ashFaint }}>Add people to your crew first.</p>;
  if (events.length === 0) return <p className="text-[12px]" style={{ ...body, color: T.ashFaint }}>No upcoming events yet.</p>;
  const toggle = async (ev, member) => {
    const a = byEvent[ev.id]?.[member.id];
    const key = `${ev.id}:${member.id}`;
    setBusyKey(key); setError("");
    try {
      if (assignmentOn(a)) await saveAssignment(ev.id, member, scope, { permissions: a.permissions, removed: true }, a);
      else await saveAssignment(ev.id, member, scope, { permissions: a && !a.removed ? a.permissions : cleanPerms(member.defaultPermissions, true) }, a);
    } catch (err) { console.error("schedule toggle failed:", err); setError("Couldn't change that. Try again."); }
    finally { setBusyKey(null); }
  };
  return (
    <div>
      <p className="text-[12px] mb-3" style={{ ...body, color: T.ashDim, lineHeight: 1.5 }}>Tap a square to put someone on an event or take them off. New picks get their usual jobs; change jobs for one event from its Staff page (tap the event name).</p>
      {error && <p className="text-[12px] mb-2" style={{ ...body, color: T.alert }}>{error}</p>}
      <div className="overflow-x-auto" style={{ ...staffCard(), padding: 8 }}>
        <table style={{ borderCollapse: "separate", borderSpacing: 4 }}>
          <thead>
            <tr>
              <th style={{ position: "sticky", left: 0, background: T.panel }} />
              {events.map((ev) => (
                <th key={ev.id} style={{ minWidth: 64, verticalAlign: "bottom" }}>
                  <button onClick={() => onOpenEventStaff && onOpenEventStaff(ev)} className="text-left" style={{ ...body }}>
                    <div className="text-[10px] font-semibold uppercase" style={{ ...mono, color: T.ashFaint }}>{staffShortDate(ev.date)}</div>
                    <div className="text-[11px] font-semibold" style={{ color: T.ash, maxWidth: 80, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{ev.title}</div>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {staff.map((m) => (
              <tr key={m.id}>
                <td className="pr-2" style={{ position: "sticky", left: 0, background: T.panel }}>
                  <div className="text-[12px] font-medium whitespace-nowrap" style={{ ...body, color: T.ash }}>{m.name}</div>
                  {m.permanent && <div className="text-[9px] font-semibold uppercase" style={{ ...mono, color: T.accent }}>Permanent</div>}
                </td>
                {events.map((ev) => {
                  const a = byEvent[ev.id]?.[m.id];
                  const on = assignmentOn(a);
                  const declined = !!a?.declined && a.removed !== true;
                  const key = `${ev.id}:${m.id}`;
                  return (
                    <td key={ev.id} style={{ textAlign: "center" }}>
                      <button
                        onClick={() => toggle(ev, m)}
                        disabled={busyKey === key || !byEvent[ev.id]}
                        aria-label={`${m.name} on ${ev.title}: ${on ? "on" : declined ? "can't make it" : "off"}`}
                        className="flex items-center justify-center transition-transform duration-100 active:scale-90"
                        style={{ width: 40, height: 34, borderRadius: 8, background: on ? T.tintGood : declined ? T.tintAlert : T.panelAlt, border: `1px solid ${on ? T.good : declined ? T.alert : T.line}`, opacity: busyKey === key ? 0.5 : 1 }}
                      >
                        {on ? <Check size={16} color={T.good} /> : declined ? <X size={16} color={T.alert} /> : <span style={{ color: T.ashFaint }}>—</span>}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// The event's Staff page: the whole crew with an on/off switch each, jobs for
// this event, Can't-make-it notes. canDismiss: the event's own owner (shows
// "I'm running check-in myself"); a venue owner on a hosted Major can't.
function EventStaffScreen({ event, scope, prevEvent, canDismiss = true, onBack, onOpenCrew }) {
  const { staff, invites, crewLoading } = useCrew(scope);
  const { assignments, assignmentsLoading } = useEventAssignments(event.id);
  const [rowBusy, setRowBusy] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [liveEv, setLiveEv] = useState(event);
  useEffect(() => onSnapshot(doc(db, "events", event.id), (s) => { if (s.exists()) setLiveEv({ id: s.id, ...s.data() }); }), [event.id]);
  const onCount = Object.values(assignments).filter(assignmentOn).length;
  const isPast = (liveEv.endDate || liveEv.date || "") < localDateStr();

  const act = async (key, fn, ok) => {
    setRowBusy(key); setError(""); setNotice("");
    try { await fn(); if (ok) setNotice(ok); }
    catch (err) { console.error("event staff action failed:", err); setError("Couldn't save that. Check your signal and try again."); }
    finally { setRowBusy(null); }
  };
  const setOn = (m, v) => {
    const a = assignments[m.id];
    return act(m.id, () => saveAssignment(event.id, m, scope, { permissions: v ? (a && !a.removed && !a.declined ? a.permissions : cleanPerms(m.defaultPermissions, true)) : (a?.permissions || cleanPerms(m.defaultPermissions, true)), removed: !v }, a));
  };
  const setJobs = (m, p) => act(m.id, () => saveAssignment(event.id, m, scope, { permissions: p }, assignments[m.id]));
  const copyLast = () => act("copy", async () => {
    const snap = await getDocs(collection(db, "events", prevEvent.id, "staffAssignments"));
    const prev = {};
    snap.docs.forEach((d) => { prev[d.id] = d.data(); });
    for (const m of staff) {
      const p = prev[m.id];
      if (!p || !assignmentOn(p) || p.crewScope?.kind !== scope.kind || p.crewScope?.id !== scope.id) continue;
      await saveAssignment(event.id, m, scope, { permissions: p.permissions }, assignments[m.id]);
    }
  }, `Copied the crew from ${prevEvent?.title || "the last event"}.`);
  const clearAll = () => act("clear", async () => {
    for (const m of staff) {
      const a = assignments[m.id];
      if (assignmentOn(a)) await saveAssignment(event.id, m, scope, { permissions: a.permissions, removed: true }, a);
    }
  }, "Crew cleared for this event.");

  return (
    <div className="h-full overflow-y-auto pb-24" style={{ ...flatBg }}>
      <StaffHeader title="Crew for this event" sub={`${liveEv.title || "Event"} · ${staffShortDate(liveEv.date, liveEv.endDate)}`} onBack={onBack} />
      <div className="px-6 pt-4">
        <p className="text-[12px] mb-3" style={{ ...body, color: T.ashDim, lineHeight: 1.5 }}>
          Switch on whoever's working this one and pick their jobs. They get access on the event's day only. {scope.kind === "field" && liveEv.isMajor ? "This is your venue crew for the organizer's event." : ""}
        </p>
        {error && <p className="text-[12px] mb-3" style={{ ...body, color: T.alert }}>{error}</p>}
        {notice && <p className="text-[12px] mb-3" style={{ ...body, color: T.good }}>{notice}</p>}
        <div className="flex gap-2 mb-4 flex-wrap">
          {prevEvent && !isPast && (
            <button onClick={copyLast} disabled={rowBusy !== null || crewLoading} className="px-3 py-1.5 text-[12px] font-semibold flex items-center gap-1.5" style={{ ...body, border: `1px solid ${T.accent}`, color: T.accent, borderRadius: T.rPill }}>
              <Copy size={12} /> Same crew as last event
            </button>
          )}
          {onCount > 0 && !isPast && (
            <button onClick={clearAll} disabled={rowBusy !== null} className="px-3 py-1.5 text-[12px] font-semibold" style={{ ...body, border: `1px solid ${T.line}`, color: T.ashDim, borderRadius: T.rPill }}>Clear crew</button>
          )}
          {onOpenCrew && (
            <button onClick={onOpenCrew} className="px-3 py-1.5 text-[12px] font-semibold flex items-center gap-1.5" style={{ ...body, border: `1px solid ${T.line}`, color: T.ashDim, borderRadius: T.rPill }}>
              <Users size={12} /> Manage crew
            </button>
          )}
        </div>

        {canDismiss && onCount === 0 && !isPast && (
          <div className="mb-4 p-3 flex items-center justify-between gap-3" style={staffCard()}>
            <div>
              <div className="text-[13px] font-semibold" style={{ ...body, color: T.ash }}>I'm running check-in myself</div>
              <div className="text-[11px]" style={{ ...body, color: T.ashFaint }}>Hides the "No crew yet" reminder for this event</div>
            </div>
            <OnOffSwitch label="I'm running check-in myself" on={liveEv.staffNotNeeded === true} disabled={rowBusy !== null} onChange={(v) => act("dismiss", () => setStaffNotNeeded(event.id, v))} />
          </div>
        )}

        <div className="flex items-center justify-between mb-1">
          <Eyebrow>Your crew</Eyebrow>
          <span className="text-[11px] font-semibold" style={{ ...mono, color: T.ashFaint }}>{onCount} on</span>
        </div>
        {crewLoading || assignmentsLoading ? (
          <div className="text-[13px] py-4 text-center" style={{ ...body, color: T.ashFaint }}>Loading…</div>
        ) : staff.length === 0 ? (
          <div className="p-4" style={staffCard()}>
            <p className="text-[13px]" style={{ ...body, color: T.ashDim }}>No one's on your crew yet.</p>
            {onOpenCrew && <button onClick={onOpenCrew} className="mt-2 text-[12px] font-semibold" style={{ ...body, color: T.accent }}>Add people to your crew</button>}
          </div>
        ) : <div className="desk-tiles">{staff.map((m) => {
          const a = assignments[m.id];
          const on = assignmentOn(a);
          const declined = !!a?.declined && a.removed !== true;
          return (
            <div key={m.id} className="mb-2 p-3" style={staffCard()}>
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[13px] font-medium flex items-center gap-1.5" style={{ ...body, color: T.ash }}>
                    {m.name}
                    {m.permanent && <span className="text-[9px] font-semibold uppercase" style={{ ...mono, color: T.accent }}>Permanent</span>}
                  </div>
                  {declined ? (
                    <div className="text-[11px]" style={{ ...body, color: T.alert }}>Can't make it{a.declined.note ? `: "${a.declined.note}"` : ""}</div>
                  ) : !m.agreementVersion ? (
                    <div className="text-[11px]" style={{ ...body, color: T.ashFaint }}>Not set up yet: they need to sign in and accept the staff agreement</div>
                  ) : (
                    <div className="text-[11px]" style={{ ...body, color: on ? T.good : T.ashFaint }}>{on ? "Working this event" : "Not on this event"}</div>
                  )}
                </div>
                <OnOffSwitch label={`${m.name} on this event`} on={on} disabled={rowBusy === m.id || isPast} onChange={(v) => setOn(m, v)} />
              </div>
              {on && (
                <div className="mt-2">
                  <JobChips perms={a.permissions} disabled={rowBusy === m.id || isPast} onToggle={(p) => setJobs(m, p)} />
                </div>
              )}
            </div>
          );
        })}</div>}
        {invites.length > 0 && (
          <p className="text-[11px] mt-2" style={{ ...body, color: T.ashFaint }}>{invites.length} invited {invites.length === 1 ? "person hasn't" : "people haven't"} signed in yet, so they can't be put on events.</p>
        )}
      </div>
    </div>
  );
}

// Right after publishing (decision 19).
function PublishedCrewPrompt({ event, onAddCrew, onDone }) {
  const [liveEv, setLiveEv] = useState(event);
  useEffect(() => onSnapshot(doc(db, "events", event.id), (s) => { if (s.exists()) setLiveEv({ id: s.id, ...s.data() }); }), [event.id]);
  const n = liveEv?.staffSummary?.assigned || 0;
  return (
    <div className="h-full flex flex-col justify-center px-6" style={{ ...flatBg }}>
      <div className="mb-2 flex items-center gap-2" style={{ color: T.good }}><Check size={18} /><span className="text-[11px] font-semibold uppercase" style={{ ...mono, letterSpacing: "0.08em" }}>Published</span></div>
      <h1 className="text-[22px] font-semibold mb-2" style={{ ...display, color: T.ash }}>{liveEv.title || "Your event"} is live</h1>
      <p className="text-[13px] mb-6" style={{ ...body, color: T.ashDim, lineHeight: 1.55 }}>
        {n > 0 ? `Your crew is set: ${n} ${n === 1 ? "person" : "people"} from your permanent crew. You can change who's working and their jobs anytime.` : "Who's working it? Put your crew on now so nobody's scrambling the week of."}
      </p>
      <div className="mb-3"><PrimaryButton onClick={onAddCrew}>{n > 0 ? "Review the crew" : "Add your crew"}</PrimaryButton></div>
      <button onClick={onDone} className="w-full py-3 text-[13px] font-semibold" style={{ ...body, border: `1px solid ${T.line}`, color: T.ash, borderRadius: T.rPill }}>Not now</button>
    </div>
  );
}

function staffEventHasPacking(ev) {
  return Array.isArray(ev?.packingList?.sections) && ev.packingList.sections.some((s) => (s.items || []).length > 0);
}

// Staff side: today's events with their jobs, then upcoming with Can't Make It.
// crewKind: "field" (owners app) | "organizer" (Major app).
function StaffHomeScreen({ user, crewKind, onOpenJob, onLogout }) {
  const { myAssignments, myAssignmentsLoading } = useMyAssignments(user?.uid);
  const mine = myAssignments.filter((a) => a.crewScope?.kind === crewKind && a.removed !== true);
  const { eventsById, eventsByIdLoading } = useEventsByIds(mine.map((a) => a.eventId));
  const [, setTick] = useState(0);
  useEffect(() => { const t = setInterval(() => setTick((x) => x + 1), 60000); return () => clearInterval(t); }, []);
  const [declining, setDeclining] = useState(null); // { a, ev }
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState("");
  const rows = mine
    .map((a) => ({ a, ev: eventsById[a.eventId] }))
    .filter((r) => r.ev && !r.ev.deleted && !r.ev.canceled && !r.ev.draft)
    .sort((x, y) => (x.ev.date || "").localeCompare(y.ev.date || "") || (x.ev.startTime || "").localeCompare(y.ev.startTime || ""));
  const today = rows.filter((r) => staffDayOpenClient(r.ev));
  const upcoming = rows.filter((r) => !staffDayStartedClient(r.ev));
  const loading = myAssignmentsLoading || (mine.length > 0 && eventsByIdLoading);

  const doDecline = async () => {
    setBusy(declining.a.eventId); setError("");
    try { await declineAssignment(declining.a.eventId, note.trim()); setDeclining(null); setNote(""); }
    catch (err) { console.error("decline failed:", err); setError("Couldn't send that. It may already be the event's day; tell them directly."); }
    finally { setBusy(null); }
  };
  const doUndo = async (eventId) => {
    setBusy(eventId); setError("");
    try { await undoDecline(eventId); } catch (err) { console.error("undo decline failed:", err); setError("Couldn't undo that. Try again."); }
    finally { setBusy(null); }
  };

  return (
    <div className="h-full overflow-y-auto pb-24" style={{ ...flatBg }}>
      <div className="px-6 pt-6 pb-4 flex items-start justify-between">
        <div>
          <div className="mb-1 flex items-center gap-2" style={{ color: T.accent }}><Users size={15} /><span className="text-[11px] font-semibold uppercase" style={{ ...mono, letterSpacing: "0.08em" }}>Crew</span></div>
          <div className="text-[20px] font-semibold" style={{ ...display, color: T.ash }}>Today</div>
          <div className="text-[12px]" style={{ ...body, color: T.ashFaint }}>{user?.email}</div>
        </div>
        <button onClick={onLogout} className="px-3 py-1.5 text-[12px] font-medium flex items-center gap-1.5" style={{ ...body, border: `1px solid ${T.line}`, color: T.ashDim, borderRadius: T.rPill }}>
          <LogOut size={13} /> Sign out
        </button>
      </div>
      <div className="px-6">
        {error && <p className="text-[12px] mb-3" style={{ ...body, color: T.alert }}>{error}</p>}
        {loading ? (
          <div className="text-[13px] py-8 text-center" style={{ ...body, color: T.ashFaint }}>Loading…</div>
        ) : (
          <>
            {today.length === 0 ? (
              <div className="p-4 mb-6" style={staffCard()}>
                <p className="text-[13px]" style={{ ...body, color: T.ashDim }}>No events assigned today.</p>
                <p className="text-[11px] mt-1" style={{ ...body, color: T.ashFaint }}>Your jobs open here on the day of each event you're working.</p>
              </div>
            ) : today.map(({ a, ev }) => {
              const p = cleanPerms(a.permissions, false);
              const declined = !!a.declined;
              return (
                <div key={ev.id} className="mb-3 p-4" style={staffCard()}>
                  <div className="text-[15px] font-semibold" style={{ ...display, color: T.ash }}>{ev.title}</div>
                  <div className="text-[12px] flex items-center gap-1.5 mb-3" style={{ ...body, color: T.ashFaint }}>
                    <Calendar size={12} /> {ev.startTime ? formatTimeStr(ev.startTime) : "Today"}{ev.fieldName || ev.venueName ? ` · ${ev.fieldName || ev.venueName}` : ""}
                  </div>
                  {declined ? (
                    <p className="text-[12px]" style={{ ...body, color: T.alert }}>You said you can't make this one. Ask them to put you back on if that changed.</p>
                  ) : (
                    <div className="flex gap-2">
                      {p.checkIn && (
                        <button onClick={() => onOpenJob(ev, "checkIn")} className="flex-1 py-2.5 text-[13px] font-semibold flex items-center justify-center gap-1.5" style={{ ...body, background: T.accent, color: T.onAccent, borderRadius: T.rPill }}>
                          <QrCode size={14} /> Check-in
                        </button>
                      )}
                      {p.packCheck && staffEventHasPacking(ev) && (
                        <button onClick={() => onOpenJob(ev, "packCheck")} className="flex-1 py-2.5 text-[13px] font-semibold flex items-center justify-center gap-1.5" style={{ ...body, border: `1px solid ${T.accent}`, color: T.accent, borderRadius: T.rPill }}>
                          <Check size={14} /> Pack List
                        </button>
                      )}
                      {!p.checkIn && !(p.packCheck && staffEventHasPacking(ev)) && <p className="text-[12px]" style={{ ...body, color: T.ashFaint }}>No jobs for you here yet. Ask them which ones you're doing.</p>}
                    </div>
                  )}
                </div>
              );
            })}

            <div className="mt-6"><Eyebrow>Upcoming</Eyebrow></div>
            {upcoming.length === 0 ? (
              <p className="text-[12px] mb-4" style={{ ...body, color: T.ashFaint }}>Nothing else on your schedule yet.</p>
            ) : upcoming.map(({ a, ev }) => (
              <div key={ev.id} className="mb-2 p-3 flex items-center justify-between gap-3" style={staffCard()}>
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold truncate" style={{ ...body, color: T.ash }}>{ev.title}</div>
                  <div className="text-[11px]" style={{ ...body, color: T.ashFaint }}>{staffShortDate(ev.date, ev.endDate)}{ev.startTime ? ` · ${formatTimeStr(ev.startTime)}` : ""}</div>
                  {a.declined ? (
                    <div className="text-[11px]" style={{ ...body, color: T.alert }}>You can't make it{a.declined.note ? `: "${a.declined.note}"` : ""}</div>
                  ) : (
                    <div className="text-[11px]" style={{ ...body, color: T.ashDim }}>{VISIBLE_STAFF_JOBS.filter((j) => cleanPerms(a.permissions, false)[j]).map((j) => STAFF_JOB_LABELS[j]).join(", ") || "No jobs yet"}</div>
                  )}
                </div>
                {a.declined ? (
                  <button onClick={() => doUndo(ev.id)} disabled={busy === ev.id} className="px-3 py-1.5 text-[12px] font-semibold flex-shrink-0" style={{ ...body, border: `1px solid ${T.line}`, color: T.ash, borderRadius: T.rPill }}>I can make it</button>
                ) : (
                  <button onClick={() => { setDeclining({ a, ev }); setNote(""); }} disabled={busy === ev.id} className="px-3 py-1.5 text-[12px] font-semibold flex-shrink-0" style={{ ...body, border: `1px solid ${T.alert}`, color: T.alert, borderRadius: T.rPill }}>Can't make it</button>
                )}
              </div>
            ))}
          </>
        )}
        <p className="text-[11px] mt-4" style={{ ...body, color: T.ashFaint, lineHeight: 1.5 }}>Your access opens on each event's day, for the jobs you're given. Questions? Ask whoever runs the event.</p>
      </div>

      {declining && (
        <div className="fixed inset-0 flex items-center justify-center px-6" style={{ background: "rgba(0,0,0,0.5)", zIndex: 2000 }} onClick={() => busy === null && setDeclining(null)}>
          <div onClick={(e) => e.stopPropagation()} className="w-full p-5" style={{ background: T.panel, borderRadius: 8, maxWidth: 360 }}>
            <div className="text-[15px] font-semibold mb-1" style={{ ...display, color: T.ash }}>Can't make {declining.ev.title}?</div>
            <p className="text-[12px] mb-3" style={{ ...body, color: T.ashDim }}>We'll let them know so they can cover it. You can undo this until the event's day.</p>
            <TextField label="Note (optional)" value={note} onChange={(v) => setNote(v.slice(0, DECLINE_NOTE_MAX))} placeholder="Out of town that weekend" rows={2} />
            <div className="flex gap-2">
              <button onClick={() => setDeclining(null)} disabled={busy !== null} className="flex-1 py-2.5 text-[13px] font-medium" style={{ ...body, border: `1px solid ${T.line}`, color: T.ashDim, borderRadius: T.rPill }}>Never mind</button>
              <button onClick={doDecline} disabled={busy !== null} className="flex-1 py-2.5 text-[13px] font-semibold" style={{ ...display, background: T.alert, color: T.onAlert, borderRadius: T.rPill, opacity: busy !== null ? 0.6 : 1 }}>{busy !== null ? "Sending…" : "Can't Make It"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Pack List check (decision 30): find the player, open the party, mark each
// person Passed or Missing items. Record only — never blocks check-in.
function PackCheckScreen({ event, onBack }) {
  const { bookings, bookingsLoading } = useEventBookings(event.id);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(null); // booking
  // 2026-12-18 (Michael): check-in comes first and the gear check later in
  // the day, so only checked-in players are listed.
  const arrived = bookings.filter((b) => b.checkedIn);
  const list = arrived
    .filter((b) => !q.trim() || String(b.callsign || "").toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => String(a.callsign || "").localeCompare(String(b.callsign || "")));
  return (
    <div className="h-full overflow-y-auto pb-24" style={{ ...flatBg }}>
      <StaffHeader title="Pack List" sub={event.title} onBack={onBack} />
      <div className="px-6 pt-4">
        <div className="mb-3 flex items-center gap-2 px-3" style={{ ...staffCard(), minHeight: 48 }}>
          <Search size={15} color={T.ashFaint} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search callsign" className="flex-1 bg-transparent outline-none text-[15px]" style={{ ...body, color: T.ash }} />
        </div>
        {bookingsLoading ? (
          <div className="text-[13px] py-6 text-center" style={{ ...body, color: T.ashFaint }}>Loading…</div>
        ) : arrived.length === 0 ? (
          <p className="text-[13px]" style={{ ...body, color: T.ashFaint }}>Players show up here once they're checked in.</p>
        ) : list.length === 0 ? (
          <p className="text-[13px]" style={{ ...body, color: T.ashFaint }}>No checked-in players match that.</p>
        ) : <div className="desk-tiles">{list.map((b) => (
          <button key={b.uid || b.id} onClick={() => setOpen(b)} className="w-full mb-2 p-4 flex items-center justify-between text-left transition-transform duration-100 active:scale-[0.98]" style={{ ...staffCard(), minHeight: 60 }}>
            <div>
              <div className="text-[15px] font-semibold" style={{ ...body, color: T.ash }}>{b.callsign || "Player"}</div>
              <div className="text-[12px]" style={{ ...body, color: T.ashFaint }}>{(b.attendeeCount || 1) > 1 ? `Party of ${b.attendeeCount}` : "1 player"}</div>
            </div>
            <ChevronRight size={18} color={T.ashFaint} />
          </button>
        ))}</div>}
      </div>
      {open && <PackCheckParty event={event} booking={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

// Green items for a saved check record (same logic as packCheckGreens in
// packingList.js; kept here so this shared block needs no extra import).
// Records from before the 2026-12-18 rework have no `verified`.
function packCheckGreensFor(reqIds, record) {
  if (!record) return [];
  if (Array.isArray(record.verified)) { const v = new Set(record.verified); return reqIds.filter((id) => v.has(id)); }
  if (record.status === "passed") return reqIds;
  if (record.status === "missing") { const m = new Set(record.missing || []); return reqIds.filter((id) => !m.has(id)); }
  return [];
}

function packTimeLabel(value) {
  const sec = value?._seconds ?? value?.seconds;
  const d = typeof value === "string" ? new Date(value) : typeof sec === "number" ? new Date(sec * 1000) : null;
  return d && !isNaN(d) ? d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : "";
}

// Pack List check, reworked 2026-12-18 (Michael). The player lays their gear
// out on a tarp; staff tap each REQUIRED item they can see (big cards for
// gloves: it turns green, tap again to undo). Pass unlocks once every
// required item is green. Fail saves what's green, so a re-check (any staff
// member, any phone) starts from there. Optional items aren't part of the
// check. A faint PACKED tag means the player ticked it off in their own app;
// it never pre-fills green. Saved only on Pass / Fail; until then the greens
// are kept on this device. Per person: a party gets one tab per person.
function PackCheckParty({ event, booking, onClose }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(null); // "passed" | "missing"
  const [active, setActive] = useState(null); // attendee key
  const [greens, setGreens] = useState({}); // { [attendeeKey]: { [itemId]: true } }
  const uid = booking.uid || booking.id;
  const draftKey = `atlas-packcheck:${event.id}:${uid}`;
  const readDrafts = () => {
    try { return JSON.parse(localStorage.getItem(draftKey) || "{}") || {}; } catch { return {}; }
  };
  const writeDraft = (key, ids) => {
    try {
      const d = readDrafts();
      if (ids) d[key] = ids; else delete d[key];
      if (Object.keys(d).length) localStorage.setItem(draftKey, JSON.stringify(d)); else localStorage.removeItem(draftKey);
    } catch { /* storage blocked: greens just live in memory */ }
  };
  const reqSections = (list) => (list?.sections || [])
    .map((s) => ({ id: s.id, title: s.title || "", items: (s.items || []).filter((i) => i.required) }))
    .filter((s) => s.items.length > 0);
  const load = async () => {
    setError("");
    try {
      const d = await loadPackCheck(event.id, uid);
      const reqIds = reqSections(d.list).flatMap((s) => s.items.map((i) => i.id));
      const drafts = readDrafts();
      const next = {};
      for (const p of d.attendees || []) {
        const saved = drafts[p.key];
        const ids = Array.isArray(saved) ? reqIds.filter((id) => saved.includes(id)) : packCheckGreensFor(reqIds, d.staffCheck?.[p.key]);
        next[p.key] = Object.fromEntries(ids.map((id) => [id, true]));
      }
      setData(d);
      setGreens(next);
      setActive((a) => (a && (d.attendees || []).some((p) => p.key === a) ? a : d.attendees?.[0]?.key || null));
      return d;
    } catch (err) {
      console.error("loadPackCheck failed:", err);
      setError(staffErrorMessage(err));
      return null;
    }
  };
  useEffect(() => { load(); }, [event.id, uid]); // eslint-disable-line react-hooks/exhaustive-deps

  const sections = reqSections(data?.list);
  const reqIds = sections.flatMap((s) => s.items.map((i) => i.id));
  const person = (data?.attendees || []).find((p) => p.key === active) || null;
  const mine = (person && greens[person.key]) || {};
  const nGreen = reqIds.filter((id) => mine[id]).length;
  const allGreen = nGreen === reqIds.length;
  const ticks = (person && data?.ticks?.[person.key]) || {};
  const check = person ? data?.staffCheck?.[person.key] : null;
  const party = data?.party || { callsign: booking.callsign || "Player", size: (data?.attendees || []).length || 1, checkedIn: !!booking.checkedIn, checkedInAt: null };

  const toggle = (id) => {
    if (!person || busy) return;
    const cur = { ...mine };
    if (cur[id]) delete cur[id]; else cur[id] = true;
    setGreens((g) => ({ ...g, [person.key]: cur }));
    writeDraft(person.key, Object.keys(cur));
  };
  const record = async (status) => {
    if (!person) return;
    const key = person.key;
    const verified = reqIds.filter((id) => mine[id]);
    const missing = reqIds.filter((id) => !mine[id]);
    setBusy(status); setError("");
    try {
      await savePackCheck(event.id, uid, key, status, verified, missing);
      writeDraft(key, null);
      const d = await load();
      // Next person in the party who hasn't been checked yet.
      const nextP = (d?.attendees || []).find((p) => p.key !== key && !d.staffCheck?.[p.key]);
      if (nextP) setActive(nextP.key);
    } catch (err) {
      console.error("savePackCheck failed:", err);
      setError(staffErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const checkedInTime = packTimeLabel(party.checkedInAt);
  const checkTime = packTimeLabel(check?.at);
  return (
    <div className="fixed inset-0 flex flex-col" style={{ background: T.void, zIndex: 2000 }}>
      <StaffHeader title={party.callsign} sub="Pack List check" onBack={onClose} />
      <div className="flex-1 overflow-y-auto px-4 pt-4" style={{ paddingBottom: 120 }}>
        {error && <p className="text-[13px] mb-3" style={{ ...body, color: T.alert }}>{error}</p>}
        {!data ? (
          !error && <div className="text-[13px] py-6 text-center" style={{ ...body, color: T.ashFaint }}>Loading…</div>
        ) : !person ? (
          <p className="text-[13px]" style={{ ...body, color: T.ashFaint }}>Nobody on this booking to check.</p>
        ) : (
          <>
            <div className="p-4 mb-3" style={staffCard()}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[22px] font-semibold truncate" style={{ ...display, color: T.ash }}>{person.name}</div>
                  {person.realName && <div className="text-[13px] truncate" style={{ ...body, color: T.ashDim }}>{person.realName}</div>}
                </div>
                {check && <Pill label={check.status === "passed" ? "Passed" : `Failed · ${check.missing?.length || 0} missing`} tone={check.status === "passed" ? "good" : "alert"} />}
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2 text-[12px]" style={{ ...body, color: T.ashFaint }}>
                {person.ticket && <span>{person.ticket}</span>}
                <span>{party.size > 1 ? `Party of ${party.size}` : "1 player"}</span>
                <span style={{ color: party.checkedIn ? T.good : T.alert }}>{party.checkedIn ? `Checked in${checkedInTime ? ` ${checkedInTime}` : ""}` : "Not checked in"}</span>
              </div>
              {check && (check.byName || checkTime) && (
                <div className="text-[11px] mt-1.5" style={{ ...body, color: T.ashFaint }}>Last checked{check.byName ? ` by ${check.byName}` : ""}{checkTime ? ` at ${checkTime}` : ""}</div>
              )}
            </div>

            {data.attendees.length > 1 && (
              <div className="flex gap-2 mb-3 overflow-x-auto pb-1">
                {data.attendees.map((p) => {
                  const st = data.staffCheck?.[p.key]?.status;
                  const on = p.key === active;
                  return (
                    <button key={p.key} onClick={() => setActive(p.key)} disabled={busy !== null} className="px-4 flex items-center gap-2 flex-shrink-0 text-[14px] font-semibold" style={{ ...body, minHeight: 44, borderRadius: T.rPill, background: on ? T.ash : T.panel, color: on ? T.onAsh : T.ash, border: `1px solid ${on ? T.ash : T.line}` }}>
                      {st && <span style={{ width: 8, height: 8, borderRadius: 4, background: st === "passed" ? T.good : T.alert }} />}
                      {p.name}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex items-center justify-between mb-2 px-1">
              <span className="text-[11px] font-semibold uppercase" style={{ ...mono, color: T.ashDim, letterSpacing: "0.08em" }}>Required items</span>
              <span className="text-[12px] font-semibold" style={{ ...mono, color: allGreen ? T.good : T.ashDim }}>{nGreen}/{reqIds.length}</span>
            </div>
            {reqIds.length === 0 ? (
              <p className="text-[13px] px-1" style={{ ...body, color: T.ashFaint }}>This packing list has no required items. Tap Pass.</p>
            ) : sections.map((s) => (
              <div key={s.id} className="mb-3">
                {s.title && <div className="text-[11px] uppercase mb-1.5 px-1" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.06em" }}>{s.title}</div>}
                <div className="grid gap-2">
                  {s.items.map((i) => {
                    const on = !!mine[i.id];
                    const said = ticks[i.id] === true;
                    return (
                      <button key={i.id} onClick={() => toggle(i.id)} disabled={busy !== null} aria-pressed={on} className="w-full flex items-center gap-3 px-4 py-3 text-left transition-transform duration-100 active:scale-[0.98]" style={{ minHeight: 60, borderRadius: T.rCard, background: on ? T.good : T.panel, border: `1px solid ${on ? T.good : T.line}` }}>
                        <span className="flex items-center justify-center flex-shrink-0" style={{ width: 28, height: 28, borderRadius: 14, border: `2px solid ${on ? T.onGood : T.line}` }}>
                          {on && <Check size={16} color={T.onGood} />}
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className="block text-[15px] font-semibold" style={{ ...body, color: on ? T.onGood : T.ash }}>{i.label}{i.qty ? ` · ${i.qty}` : ""}</span>
                          {i.note && <span className="block text-[12px]" style={{ ...body, color: on ? T.onGood : T.ashFaint, opacity: on ? 0.85 : 1 }}>{i.note}</span>}
                        </span>
                        {said && <span className="text-[9px] font-semibold flex-shrink-0" style={{ ...mono, color: on ? T.onGood : T.ashFaint, opacity: 0.6, letterSpacing: "0.06em" }} title="The player ticked this off in their app">PACKED</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
            <p className="text-[11px] mt-1 px-1" style={{ ...body, color: T.ashFaint }}>Tap each item you can see. Tap again to undo. PACKED means the player ticked it off in their app.</p>
          </>
        )}
      </div>
      {data && person && (
        <div className="absolute left-0 right-0 bottom-0 px-4 pt-3 flex gap-3" style={{ background: T.void, borderTop: `1px solid ${T.line}`, paddingBottom: "calc(12px + env(safe-area-inset-bottom))" }}>
          <button onClick={() => record("missing")} disabled={busy !== null || allGreen} className="flex-1 text-[16px] font-bold transition-transform duration-100 active:scale-[0.97]" style={{ ...body, minHeight: 56, background: T.alert, color: T.onAlert, borderRadius: T.rPill, opacity: busy !== null || allGreen ? 0.4 : 1 }}>
            {busy === "missing" ? "Saving…" : "Fail"}
          </button>
          <button onClick={() => record("passed")} disabled={busy !== null || !allGreen} className="flex-1 text-[16px] font-bold transition-transform duration-100 active:scale-[0.97]" style={{ ...body, minHeight: 56, background: T.good, color: T.onGood, borderRadius: T.rPill, opacity: busy !== null || !allGreen ? 0.4 : 1 }}>
            {busy === "passed" ? "Saving…" : "Pass"}
          </button>
        </div>
      )}
    </div>
  );
}

function StaffVerifyEmailScreen({ email, sent, onCheck, onResend, onLogout }) {
  const [busy, setBusy] = useState(null); // "check" | "resend"
  const [message, setMessage] = useState(sent ? `We sent a confirmation link to ${email}.` : "");

  const run = async (kind) => {
    setBusy(kind);
    setMessage("");
    try {
      const r = kind === "check" ? await onCheck() : await onResend();
      if (r?.status === "verify") {
        setMessage(kind === "check"
          ? "Not confirmed yet. Open the link in the email first (check spam too)."
          : r.sent ? `Sent again to ${email}.` : r.throttled ? "A link went out under a minute ago. Check your inbox and spam." : "Couldn't send the email. Try again in a moment.");
      }
    } catch (err) {
      console.error("staff verify check failed:", err);
      setMessage("Something went wrong — try again.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="h-full flex flex-col justify-center px-6" style={{ ...flatBg }}>
      <div className="mb-2 flex items-center gap-2" style={{ color: T.accent }}><Users size={18} /><span className="text-[11px] font-semibold uppercase" style={{ ...mono, letterSpacing: "0.08em" }}>Field Staff</span></div>
      <h1 className="text-[22px] font-semibold mb-2" style={{ ...display, color: T.ash }}>Confirm your email</h1>
      <p className="text-[13px] mb-5" style={{ ...body, color: T.ashDim, lineHeight: 1.55 }}>
        You've been added as staff. To make sure it's really you, open the confirmation link we emailed to <b>{email}</b>, then come back here.
      </p>
      {message && <p className="text-[12px] mb-4" style={{ ...body, color: T.ashDim }}>{message}</p>}
      <div className="mb-3">
        <PrimaryButton onClick={() => run("check")} disabled={busy !== null}>{busy === "check" ? "Checking…" : "I've Confirmed It"}</PrimaryButton>
      </div>
      <button onClick={() => run("resend")} disabled={busy !== null} className="w-full py-3 text-[13px] font-semibold mb-2 transition-transform duration-100 active:scale-95" style={{ ...body, border: `1px solid ${T.line}`, color: T.ash, borderRadius: T.rPill }}>
        {busy === "resend" ? "Sending…" : "Send the Link Again"}
      </button>
      <button onClick={onLogout} className="w-full py-3 text-[13px] font-medium flex items-center justify-center gap-2" style={{ ...body, color: T.ashFaint }}>
        <LogOut size={14} /> Sign out
      </button>
    </div>
  );
}

// Keep your place across a reload (2026-12-18, Michael): the update toast or
// a browser refresh used to drop organizers back on the Dashboard. The tab
// and the open screen (with its event) are saved to sessionStorage and put
// back once events load. The event editor isn't restored: its unsaved
// typing can't survive a reload anyway.
const NAV_KEY = "atlas-major-nav-v1";
const NAV_MAX_AGE_MS = 12 * 60 * 60 * 1000;
const NAV_TABS = new Set(["dashboard", "events", "analytics", "roster", "settings"]);
const NAV_EVENT_OVERLAYS = new Set(["roster", "checkIn", "packCheck", "eventOverview", "eventAnalytics", "eventStaff", "eventSchedule", "bookingEmail", "packResults"]);
const NAV_PLAIN_OVERLAYS = new Set(["discounts", "staffManage", "payouts", "billing", "yearInReview"]);
function readSavedNav() {
  try {
    const s = JSON.parse(sessionStorage.getItem(NAV_KEY) || "null");
    if (!s || !(Date.now() - (s.at || 0) < NAV_MAX_AGE_MS)) return null;
    const tab = NAV_TABS.has(s.activeTab) ? s.activeTab : null;
    const overlay = NAV_PLAIN_OVERLAYS.has(s.overlay) || (NAV_EVENT_OVERLAYS.has(s.overlay) && typeof s.eventId === "string" && s.eventId) ? s.overlay : null;
    return tab || overlay ? { tab, overlay, eventId: overlay && NAV_EVENT_OVERLAYS.has(overlay) ? s.eventId : null } : null;
  } catch {
    return null;
  }
}

export default function App() {
  const { needRefresh, refreshNow } = useSWUpdate();
  // Sets the real, trustworthy height — but not from window.screen.height
  // alone, since that's the *physical* screen including the area behind
  // the status bar, and env(safe-area-inset-*) proved unreliable here for
  // subtracting that back out (a real, separately-documented quirk of
  // that CSS feature). Instead: remember the largest innerHeight ever
  // seen in this session. The WebKit bug above only ever *shrinks* the
  // reported height after a redirect — it never grows it — so the
  // largest value observed is always the one genuinely worth trusting,
  // and sessionStorage carries it across the round-trip to Stripe and
  // back, where the corruption actually happens.
  useEffect(() => {
    // 2026-10-06 (same fix as the player app, which hit it on desktop Opera
    // GX): the never-shrink cache is only right for the phone/tablet WebKit
    // bug. On desktop the viewport legitimately shrinks (resize, zoom,
    // leaving fullscreen, devtools or a browser sidebar), and html/body/#root
    // are position:fixed + overflow:hidden at this height, so a stale larger
    // value pushes the bottom of the app below the visible window with no way
    // to scroll to it. Desktop now always uses the live height.
    const isPhoneOrTablet = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
    const setRealHeight = () => {
      const current = window.visualViewport ? window.visualViewport.height : window.innerHeight;
      let real = current;
      try {
        if (isPhoneOrTablet) {
          const cached = parseInt(sessionStorage.getItem("atlas-known-good-height") || "0", 10);
          real = Math.max(current, cached);
          sessionStorage.setItem("atlas-known-good-height", String(real));
        } else {
          sessionStorage.removeItem("atlas-known-good-height");
        }
      } catch {
        // Storage blocked — fall back to the live height.
      }
      document.documentElement.style.setProperty("--real-screen-height", `${real}px`);
    };
    setRealHeight();
    // A tiny, deliberate scroll nudge — a known technique for exactly
    // this class of bug. The layout itself has been proven correct for a
    // couple of rounds now (every measured position and size checks out
    // exactly right), yet content still isn't actually painting on
    // screen — which points to the browser's own rendering surface being
    // stuck at the corrupted, smaller height, not a layout problem CSS
    // can fix. A real scroll (even 1px) can force Safari to fully
    // re-evaluate a genuinely stuck internal viewport in a way that CSS
    // and JS height variables alone don't.
    setTimeout(() => {
      window.scrollTo(0, 1);
      window.scrollTo(0, 0);
    }, 50);
    window.visualViewport?.addEventListener("resize", setRealHeight);
    window.addEventListener("resize", setRealHeight);
    return () => {
      window.visualViewport?.removeEventListener("resize", setRealHeight);
      window.removeEventListener("resize", setRealHeight);
    };
  }, []);

  // Same gating logic as the player app: only phones and tablets (iPad
  // matches the iOS check, Android tablets match the Android check) get
  // hard-gated — desktop browsers don't have the same "installed app vs.
  // browser tab" distinction. Tablets are deliberately included here, not
  // excluded, since check-in on a tablet was the whole reason this app
  // needs to work as a real installed app in the first place.
  const [installGate, setInstallGate] = useState(null);
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState(null);

  useEffect(() => {
    const isStandalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
    const ua = navigator.userAgent;
    const isIOS = /iPhone|iPad|iPod/i.test(ua);
    const isAndroid = /Android/i.test(ua);

    if (isStandalone || (!isIOS && !isAndroid)) {
      setInstallGate(false);
      return;
    }
    setInstallGate(isIOS ? "ios" : "android");

    const handler = (e) => {
      e.preventDefault();
      setDeferredInstallPrompt(e);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  const { user, profile, authLoading, signUp, signIn, sendPasswordReset, signInWithGoogle, requestSignInCode, signInWithCode, signOut, updateOwnerName, updateOrganizerName, acceptTerms, acceptOrganizerTerms, setAccountRoles, changePassword, deleteAccount } = useOwnerAuth();

  // App-level, not scoped to any one screen — a real gap in the earlier
  // version: mobile Safari can silently reload a backgrounded tab to free
  // memory while you're away on Stripe's separate tab, which resets React
  // state and lands you back on the Dashboard rather than wherever you
  // actually left off. A check scoped to the Payouts screen specifically
  // never got the chance to run in that case, since that screen no longer
  // existed. Living here means it runs regardless of which screen you
  // land back on.
  const [checkingPayouts, setCheckingPayouts] = useState(false);
  useEffect(() => {
    // Keeps checking until payouts are enabled AND a payout schedule is
    // cached — not just the former. Otherwise an owner whose payouts were
    // already enabled before payoutSchedule existed would never get one
    // backfilled (this effect would just never fire for them again), and
    // the post-event payout celebration would have no real schedule to
    // show.
    if (!profile?.stripeConnectAccountId || (profile?.payoutsEnabled && profile?.payoutSchedule)) return;
    const handleVisibility = async () => {
      if (document.visibilityState !== "visible") return;
      setCheckingPayouts(true);
      try {
        const checkStatus = httpsCallable(functions, "checkPayoutsStatus");
        await checkStatus();
      } catch (err) {
        console.error("checkPayoutsStatus failed:", err);
      } finally {
        setCheckingPayouts(false);
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, [profile?.stripeConnectAccountId, profile?.payoutsEnabled, profile?.payoutSchedule]);

  const { fields: allFields, fieldsLoading: allFieldsLoading } = useAllFields();
  const { fields: realMyFields, fieldsLoading: myFieldsLoading } = useMyFields(user?.uid);
  const { fields: realPendingFields, pendingLoading } = useMyPendingClaims(user?.uid);
  // Atlas Major: fields belong to the Atlas Owners app. Treat every account
  // as having none here, so only organizer (hostOwnerId) events load.
  const myFields = MAJOR_APP ? NO_FIELDS : realMyFields;
  const pendingFields = MAJOR_APP ? NO_FIELDS : realPendingFields;
  const { claimField, requestClaimCode, verifyWebsiteClaim, requestEmailClaim, verifyEmailClaim, updateFieldProfile } = useFieldActions();

  const isDesktop = useIsDesktop();
  // Desktop roster (2026-12-16): the scanner docks beside the roster.
  const [deskScan, setDeskScan] = useState(false);
  const [savedNav] = useState(readSavedNav);
  const [activeTab, setActiveTab] = useState(() => savedNav?.tab || "dashboard"); // dashboard | events | analytics | roster | settings
  // Daylight mode: light, high-contrast palette for check-in outdoors.
  // Remembered on this device. applyPalette runs during render, before any
  // child screen reads T.
  const [daylight, setDaylight] = useState(() => {
    try { return localStorage.getItem("atlasDaylight") === "1"; } catch { return false; }
  });
  applyPalette(daylight ? "day" : "night");
  const toggleDaylight = () => setDaylight((d) => {
    const next = !d;
    try { localStorage.setItem("atlasDaylight", next ? "1" : "0"); } catch {}
    return next;
  });
  useEffect(() => {
    document.documentElement.style.background = T.void;
    document.body.style.background = T.void;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", T.void);
  }, [daylight]);
  const [overlay, setOverlay] = useState(null); // null | claim | field | eventEdit | roster
  const [activeFieldId, setActiveFieldId] = useState(null);
  const [editingEvent, setEditingEvent] = useState(null); // null = new event
  const [rosterEvent, setRosterEvent] = useState(null);
  // Staff controls (2026-11-29).
  const [staffEvent, setStaffEvent] = useState(null);
  const [staffBack, setStaffBack] = useState(null);
  const [publishedEvent, setPublishedEvent] = useState(null);
  // Venue mode = the event editor in organizer form (typed-in venue, no
  // claimed field). Only meaningful for NEW events; an existing event's mode
  // comes from its own isMajor flag (fieldId/isMajor never change after create).
  const [newEventVenue, setNewEventVenue] = useState(false);

  const activeField = myFields.find((f) => f.id === activeFieldId) || allFields.find((f) => f.id === activeFieldId);
  const myFieldIds = myFields.map((f) => f.id);
  // Passing the uid always: organizer events (hostOwnerId == uid) are merged
  // in with field events. A field-only account simply matches none.
  const { events: allMyEvents, eventsLoading: allMyEventsLoading } = useOwnerEvents(myFieldIds, user?.uid);
  // Put the saved screen back once (see readSavedNav). An event that's gone
  // just leaves the tab showing.
  const navRestoreRef = useRef(savedNav?.overlay ? savedNav : null);
  useEffect(() => {
    const s = navRestoreRef.current;
    if (!s || !user?.uid) return;
    if (s.eventId && allMyEventsLoading) return;
    navRestoreRef.current = null;
    if (!s.eventId) { setOverlay(s.overlay); return; }
    const ev = allMyEvents.find((e) => e.id === s.eventId);
    if (!ev) return;
    if (s.overlay === "roster" || s.overlay === "checkIn" || s.overlay === "packCheck") setRosterEvent(ev);
    else if (s.overlay === "eventStaff") { setStaffBack(null); setStaffEvent(ev); }
    else setEditingEvent(ev);
    setOverlay(s.overlay);
  }, [user?.uid, allMyEventsLoading, allMyEvents]);
  useEffect(() => {
    if (navRestoreRef.current) return; // don't overwrite it before it's put back
    const eventId = ["roster", "checkIn", "packCheck"].includes(overlay) ? rosterEvent?.id
      : overlay === "eventStaff" ? staffEvent?.id
      : overlay === "eventOverview" || overlay === "eventAnalytics" || overlay === "eventSchedule" || overlay === "bookingEmail" || overlay === "packResults" ? editingEvent?.id : null;
    try {
      sessionStorage.setItem(NAV_KEY, JSON.stringify({ at: Date.now(), activeTab, overlay, eventId: eventId || null }));
    } catch { /* storage off: a reload starts on the Dashboard */ }
  }, [activeTab, overlay, rosterEvent?.id, staffEvent?.id, editingEvent?.id]);
  const { createEvent, createMajorEvent, updateEvent, deleteEvent, restoreEvent, duplicateEvent, newEventId } = useOwnerEventActions();
  const { activity, activityLoading } = useRecentActivity(myFieldIds, user?.uid);
  const { banned, bannedLoading } = useBannedPlayers(rosterEvent?.fieldId);
  const { banPlayer, unbanPlayer } = useBanActions();

  // ── Field Staff Logins (2026-10-27) ──
  // Live staff grants for this account, plus one acceptStaffInvites call per
  // sign-in (turns pending invites for a verified email into grants, or
  // sends the verification link). staffInviteCheck.uid ties the result to
  // the account it was run for, so switching accounts re-runs it.
  const { grants: allStaffGrants, grantsLoading: staffGrantsLoading } = useMyStaffGrants(user?.uid);
  // Atlas Major is for organizer crews; field crews use the Owners app.
  const staffGrants = allStaffGrants.filter((g) => g.crewKind === (MAJOR_APP ? "organizer" : "field"));
  const [staffInviteCheck, setStaffInviteCheck] = useState({ uid: null, status: null });
  const hasProfile = !!profile;
  useEffect(() => {
    if (!user?.uid || !hasProfile) return;
    if (staffInviteCheck.uid === user.uid) return;
    let cancelled = false;
    setStaffInviteCheck({ uid: user.uid, status: "checking" });
    runAcceptStaffInvites()
      .then((r) => {
        if (!cancelled) setStaffInviteCheck({ uid: user.uid, status: r.status, email: r.email, sent: !!r.sent, acceptedCount: (r.fields || []).length });
      })
      .catch((err) => {
        // Never blocks a normal owner: an error just means "no staff step".
        console.error("acceptStaffInvites failed:", err);
        if (!cancelled) setStaffInviteCheck({ uid: user.uid, status: "error" });
      });
    return () => { cancelled = true; };
  }, [user?.uid, hasProfile]);
  const recheckStaffInvites = async (checkOnly) => {
    const r = await runAcceptStaffInvites({ checkOnly });
    setStaffInviteCheck({ uid: user.uid, status: r.status, email: r.email, sent: !!r.sent, acceptedCount: (r.fields || []).length });
    return r;
  };

  // Role tailoring (UX only — never used for permissions or fees; the server
  // decides those from field ownership / the event's own hostOwnerId+isMajor).
  // Field owner = said so, or actually owns a field. Organizer = said so.
  const hasFields = myFields.length > 0;
  const isFieldOwner = !MAJOR_APP && (!!profile?.accountRoles?.fieldOwner || hasFields);
  const isOrganizer = profile?.accountRoles?.organizer === true;
  // Still working out whether this account needs the picker (don't flash it
  // at an existing owner whose fields haven't loaded yet).
  const rolesUndetermined = !!profile && !profile.accountRoles && (myFieldsLoading || pendingLoading);
  const needsRolePicker = !MAJOR_APP && !!profile && !profile.accountRoles && !hasFields && pendingFields.length === 0 && !myFieldsLoading && !pendingLoading;
  // Atlas Major: one-time confirmation that turns the organizer role on.
  // Waits for the real field list so a field owner keeps fieldOwner: true.
  const needsOrganizerOptIn = MAJOR_APP && !!profile && profile.accountRoles?.organizer !== true && !myFieldsLoading;
  // Atlas Major (2026-11-23): organizers name their event company once
  // (existing accounts are asked on their next visit).
  const needsCompanyName = MAJOR_APP && !!profile && profile.accountRoles?.organizer === true && !String(profile.organizerName || "").trim();
  // Organizer-only accounts don't owe the field-owner agreement. Anyone not
  // clearly organizer-only keeps the original gate, so existing owners see
  // exactly what they saw before.
  const organizerOnly = isOrganizer && !isFieldOwner;
  const needsFieldTerms = !organizerOnly && profile?.acceptedTermsVersion !== CURRENT_TERMS_VERSION;
  const needsOrganizerTerms = isOrganizer && profile?.acceptedOrganizerTermsVersion !== ORGANIZER_TERMS_VERSION;
  // Staff mode applies to accounts that are ONLY staff — an owner who is
  // also staff somewhere else is out of v1 (Michael, 2026-10-27).
  // Staff controls (2026-11-29): an organizer's crew works from this app
  // (field crews use the Atlas Owners app).
  const noOwnerFootprint = !hasFields && !isOrganizer && pendingFields.length === 0 && !profile?.accountRoles?.fieldOwner;
  const staffCheckDone = !!user && staffInviteCheck.uid === user.uid && staffInviteCheck.status !== "checking";
  const staffOnly = noOwnerFootprint && staffGrants.length > 0;
  const staffWaitingForGrants = noOwnerFootprint && staffInviteCheck.status === "accepted" && staffInviteCheck.acceptedCount > 0 && staffGrants.length === 0;

  const openField = (fieldId) => { setActiveFieldId(fieldId); setOverlay("field"); };
  const openClaim = () => setOverlay("claim");
  // `field` is null for organizer (Major) events, which have no claimed field.
  const openEventEdit = (field, ev) => { setActiveFieldId(field ? field.id : null); setEditingEvent(ev || null); setNewEventVenue(false); setOverlay("eventEdit"); };
  const openVenueEventEdit = () => { setActiveFieldId(null); setEditingEvent(null); setNewEventVenue(true); setOverlay("eventEdit"); };
  const openEventOverview = (field, ev) => { setActiveFieldId(field ? field.id : null); setEditingEvent(ev); setOverlay("eventOverview"); if (isDesktop) setActiveTab("events"); };
  // One entry point for every "create event" button.
  //  - field owner only → straight into their field (unchanged behavior)
  //  - organizer only   → venue form
  //  - organizer who also owns a field → ask which
  //  - neither yet      → claim a field (unchanged behavior)
  const startNewEvent = () => {
    if (isOrganizer && hasFields) setOverlay("newEventChoice");
    else if (isOrganizer) openVenueEventEdit();
    else if (hasFields) openEventEdit(myFields[0], null);
    else openClaim();
  };
  const openRoster = (ev) => { setRosterEvent(ev); setOverlay("roster"); };
  const openCheckIn = () => setOverlay("checkIn");
  // Straight to the camera for one event (back returns to its roster).
  const openCheckInFor = (ev) => { setRosterEvent(ev); setOverlay("checkIn"); };
  // Nav Scan: straight to the scanner for the event running today; the
  // Roster tab only when nothing is running today.
  const handleNavScan = () => {
    const t = localDateStr();
    const live = (allMyEvents || []).filter((e) => !e.deleted && !e.draft && !e.canceled && e.date && e.date <= t && (e.endDate || e.date) >= t);
    if (live.length === 0) { setOverlay(null); setActiveTab("roster"); return; }
    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    const inWindow = live.find((e) => (!e.startTime || e.startTime <= hhmm) && (!e.endTime || e.endTime >= hhmm));
    const pick = inWindow || [...live].sort((a, b) => (a.startTime || "").localeCompare(b.startTime || ""))[0];
    openCheckInFor(pick);
  };
  const closeOverlay = () => setOverlay(null);
  useEffect(() => { if (overlay !== "roster" && overlay !== "checkIn") setDeskScan(false); }, [overlay]);
  // Desktop left rail (2026-12-16): always on screen, so it can be clicked from
  // an open screen too. Leaving an editor asks first, like its own Back.
  const railNavigate = (tab) => {
    if ((overlay === "eventEdit" || overlay === "fieldEdit") && !window.confirm("Leave this screen? Changes you haven't saved will be lost.")) return;
    setOverlay(null);
    setDeskScan(false);
    setActiveTab(tab);
  };
  // Staff controls (2026-11-29): an organizer's events use their own crew.
  const organizerScope = user?.uid ? { kind: "organizer", id: user.uid, name: profile?.organizerName || profile?.name || "Your crew" } : null;
  const openEventStaff = (ev) => { setStaffBack(overlay); setStaffEvent(ev); setOverlay("eventStaff"); };
  const prevEventFor = (ev) => (allMyEvents || [])
    .filter((e) => e.id !== ev.id && !e.deleted && !e.canceled && e.hostOwnerId === user?.uid && e.date && e.date < (ev.date || ""))
    .sort((a, b) => b.date.localeCompare(a.date))[0] || null;

  const handleLogout = async () => {
    await signOut();
    setActiveTab("dashboard");
    setOverlay(null);
  };

  if (installGate === null) {
    return null; // brief instant while the install check resolves — nothing flashes before it
  }
  if (installGate) {
    return <InstallGateScreen platform={installGate} deferredPrompt={deferredInstallPrompt} />;
  }

  if (authLoading) {
    return <LoadingScreen />;
  }

  let content;
  // Events hub as a function (2026-12-16): the desktop split shows it beside
  // the open event.
  const eventsHubEl = (selectedId) => (
    <EventsHubScreen
      myFields={myFields}
      events={allMyEvents}
      eventsLoading={allMyEventsLoading}
      isFieldOwner={isFieldOwner}
      isOrganizer={isOrganizer}
      onNewEvent={(field) => (field ? openEventEdit(field, null) : startNewEvent())}
      onStartNewEvent={startNewEvent}
      onClaimField={openClaim}
      onEditEvent={openEventEdit}
      onOpenOverview={openEventOverview}
      onOpenRoster={openRoster}
      deleteEvent={deleteEvent}
      restoreEvent={restoreEvent}
      duplicateEvent={duplicateEvent}
      updateEvent={updateEvent}
      profile={profile}
      selectedId={selectedId}
    />
  );
  let showNav = false;

  if (!user) {
    content = <LoginScreen signIn={signIn} signUp={signUp} sendPasswordReset={sendPasswordReset} signInWithGoogle={signInWithGoogle} requestSignInCode={requestSignInCode} signInWithCode={signInWithCode} />;
  } else if (!profile) {
    content = <LoadingScreen />;
  } else if (noOwnerFootprint && (staffGrantsLoading || !staffCheckDone || myFieldsLoading || pendingLoading || staffWaitingForGrants)) {
    // Don't flash the owner role picker at someone who's about to be staff.
    content = <LoadingScreen />;
  } else if (noOwnerFootprint && staffInviteCheck.status === "verify") {
    content = (
      <StaffVerifyEmailScreen
        email={staffInviteCheck.email || user.email}
        sent={staffInviteCheck.sent}
        onCheck={() => recheckStaffInvites(true)}
        onResend={() => recheckStaffInvites(false)}
        onLogout={handleLogout}
      />
    );
  } else if (staffOnly && staffGrants.some((g) => g.agreementVersion !== STAFF_AGREEMENT_VERSION)) {
    content = <LegalAgreementScreen key="staff" kind="staff" staffFieldNames={[...new Set(staffGrants.map((g) => g.crewName || g.fieldName).filter(Boolean))]} onAccept={() => acceptStaffAgreement(staffGrants)} />;
  } else if (staffOnly) {
    if (overlay === "checkIn" && rosterEvent) {
      content = <CheckInScreen event={rosterEvent} onBack={() => setOverlay("roster")} />;
    } else if (overlay === "packCheck" && rosterEvent) {
      content = <PackCheckScreen event={rosterEvent} onBack={closeOverlay} />;
    } else if (overlay === "roster" && rosterEvent) {
      content = (
        <RosterScreen
          event={rosterEvent}
          onBack={closeOverlay}
          onOpenCheckIn={openCheckIn}
          banned={banned}
          bannedLoading={bannedLoading}
          banPlayer={banPlayer}
          unbanPlayer={unbanPlayer}
          profile={profile}
          staffMode
        />
      );
    } else {
      content = (
        <StaffHomeScreen
          user={user}
          crewKind="organizer"
          onOpenJob={(ev, job) => { if (job === "packCheck") { setRosterEvent(ev); setOverlay("packCheck"); } else openRoster(ev); }}
          onLogout={handleLogout}
        />
      );
    }
  } else if (rolesUndetermined) {
    content = <LoadingScreen />;
  } else if (needsOrganizerOptIn || needsCompanyName) {
    content = (
      <MajorOptInScreen
        email={user.email}
        initialCompanyName={profile?.organizerName || ""}
        alreadyOrganizer={!needsOrganizerOptIn}
        onContinue={async (companyName) => {
          await updateOrganizerName(companyName);
          if (needsOrganizerOptIn) await setAccountRoles({ fieldOwner: !!profile?.accountRoles?.fieldOwner || realMyFields.length > 0, organizer: true });
        }}
        onLogout={handleLogout}
      />
    );
  } else if (needsRolePicker) {
    content = <RoleSelectionScreen onSave={setAccountRoles} onLogout={handleLogout} />;
  } else if (needsFieldTerms) {
    content = <LegalAgreementScreen key="field" kind="field" updated={typeof profile?.acceptedTermsVersion === "string"} onAccept={() => acceptTerms(CURRENT_TERMS_VERSION)} />;
  } else if (needsOrganizerTerms) {
    content = <LegalAgreementScreen key="organizer" kind="organizer" updated={typeof profile?.acceptedOrganizerTermsVersion === "string"} onAccept={() => acceptOrganizerTerms(ORGANIZER_TERMS_VERSION)} />;
  } else if (myFields.length > 0 && !profile.comped && !profile.feeModel) {
    // A real gate, not just a Settings entry — once an owner has actually
    // claimed a field (not before; claiming itself always stays open),
    // they can't go any further without choosing a fee model. Reuses the
    // exact same FeeModelScreen used from Settings — no onBack here is
    // what turns it from an optional page into a hard block.
    content = <FeeModelScreen profile={profile} user={user} />;
  } else if (overlay === "claim") {
    content = (
      <ClaimFieldScreen
        onBack={closeOverlay}
        allFields={allFields}
        allFieldsLoading={allFieldsLoading}
        ownerId={user.uid}
        ownerEmail={user.email}
        claimField={claimField}
        requestClaimCode={requestClaimCode}
        verifyWebsiteClaim={verifyWebsiteClaim}
        requestEmailClaim={requestEmailClaim}
        verifyEmailClaim={verifyEmailClaim}
        onClaimed={(fieldId) => { setActiveFieldId(fieldId); setOverlay("claimWelcome"); }}
      />
    );
  } else if (overlay === "discounts" && isOrganizer && user?.uid) {
    content = <DiscountCodesScreen uid={user.uid} events={allMyEvents} onBack={closeOverlay} />;
  } else if (overlay === "staffManage" && organizerScope && isOrganizer) {
    content = <CrewScreen scopes={[organizerScope]} events={allMyEvents} onBack={closeOverlay} onOpenEventStaff={openEventStaff} />;
  } else if (overlay === "eventStaff" && staffEvent && organizerScope && staffEvent.hostOwnerId === user?.uid) {
    content = (
      <EventStaffScreen
        key={staffEvent.id}
        event={staffEvent}
        scope={organizerScope}
        prevEvent={prevEventFor(staffEvent)}
        canDismiss
        onBack={() => setOverlay(staffBack === "eventOverview" || staffBack === "staffManage" ? staffBack : null)}
        onOpenCrew={() => setOverlay("staffManage")}
      />
    );
  } else if (overlay === "crewPrompt" && publishedEvent) {
    content = (
      <PublishedCrewPrompt
        event={publishedEvent}
        onAddCrew={() => { setStaffBack(null); setStaffEvent({ ...publishedEvent, hostOwnerId: user?.uid }); setOverlay("eventStaff"); }}
        onDone={closeOverlay}
      />
    );
  } else if (overlay === "billing") {
    content = <FeeModelScreen profile={profile} user={user} onBack={closeOverlay} />;
  } else if (overlay === "payouts") {
    content = <PayoutsScreen profile={profile} onBack={closeOverlay} checking={checkingPayouts} />;
  } else if (overlay === "yearInReview") {
    content = <OwnerYearInReviewScreen onBack={closeOverlay} events={allMyEvents} year={reviewYear()} />;
  } else if (overlay === "claimWelcome" && activeField) {
    content = (
      <ClaimWelcomeScreen
        fieldName={activeField.name}
        onContinue={() => setOverlay("field")}
      />
    );
  } else if (overlay === "field" && activeField) {
    content = (
      <FieldOverviewScreen
        field={activeField}
        events={allMyEvents}
        eventsLoading={allMyEventsLoading}
        onBack={closeOverlay}
        onEdit={() => setOverlay("fieldEdit")}
        onOpenEvent={(ev) => openEventOverview(activeField, ev)}
        onCreateEvent={(field) => openEventEdit(field, null)}
      />
    );
  } else if (overlay === "fieldEdit" && activeField) {
    content = (
      <FieldManageScreen
        field={activeField}
        onBack={() => setOverlay("field")}
        updateFieldProfile={updateFieldProfile}
        onOpenEvents={() => { closeOverlay(); setActiveTab("events"); }}
        profile={profile}
        events={allMyEvents}
      />
    );
  } else if (overlay === "newEventChoice") {
    content = (
      <NewEventChoiceScreen
        myFields={myFields}
        onBack={closeOverlay}
        onPickField={(f) => openEventEdit(f, null)}
        onPickVenue={openVenueEventEdit}
      />
    );
  } else if (overlay === "eventAnalytics" && editingEvent) {
    content = (
      <AnalyticsSuite
        events={allMyEvents}
        eventsLoading={allMyEventsLoading}
        myFields={myFields}
        ui={{ ...ANALYTICS_UI, isDesktop }}
        initialEventId={editingEvent.id}
        onBack={() => setOverlay("eventOverview")}
      />
    );
  } else if (overlay === "eventOverview" && editingEvent && (activeField || editingEvent.isMajor)) {
    // The live copy, not the snapshot taken when the overview opened, so a
    // server-side change (venue approval, accepting a venue's suggestion)
    // shows straight away.
    const liveEvent = (allMyEvents || []).find((e) => e.id === editingEvent.id) || editingEvent;
    content = (
      <EventOverviewScreen
        ev={liveEvent}
        onBack={closeOverlay}
        onEdit={() => openEventEdit(liveEvent.isMajor ? null : activeField, liveEvent)}
        onOpenRoster={openRoster}
        onOpenCheckIn={openCheckInFor}
        allMyEvents={allMyEvents}
        onOpenStaff={liveEvent.hostOwnerId === user?.uid ? openEventStaff : undefined}
        onOpenAnalytics={() => setOverlay("eventAnalytics")}
        onOpenSchedule={liveEvent.hostOwnerId === user?.uid ? () => setOverlay("eventSchedule") : undefined}
        onOpenBookingEmail={liveEvent.hostOwnerId === user?.uid ? () => setOverlay("bookingEmail") : undefined}
        onOpenPackResults={liveEvent.hostOwnerId === user?.uid ? () => setOverlay("packResults") : undefined}
      />
    );
  } else if (overlay === "packResults" && editingEvent?.isMajor && editingEvent.hostOwnerId === user?.uid) {
    const liveEvent = (allMyEvents || []).find((e) => e.id === editingEvent.id) || editingEvent;
    content = <PackResultsScreen key={liveEvent.id} ev={liveEvent} onBack={() => setOverlay("eventOverview")} />;
  } else if (overlay === "bookingEmail" && editingEvent?.isMajor && editingEvent.hostOwnerId === user?.uid) {
    const liveEvent = (allMyEvents || []).find((e) => e.id === editingEvent.id) || editingEvent;
    content = <BookingEmailScreen key={liveEvent.id} ev={liveEvent} updateEvent={updateEvent} onBack={() => setOverlay("eventOverview")} />;
  } else if (overlay === "eventSchedule" && editingEvent?.isMajor) {
    const liveEvent = (allMyEvents || []).find((e) => e.id === editingEvent.id) || editingEvent;
    content = <EventScheduleScreen key={liveEvent.id} ev={liveEvent} updateEvent={updateEvent} onBack={() => setOverlay("eventOverview")} />;
  } else if (overlay === "eventEdit" && (activeField || (editingEvent ? editingEvent.isMajor : newEventVenue))) {
    const venueMode = editingEvent ? !!editingEvent.isMajor : newEventVenue;
    content = (
      <EventEditScreen
        key={editingEvent?.id || (venueMode ? "new-venue" : "new-field")}
        field={venueMode ? null : activeField}
        venueMode={venueMode}
        ownerUid={user.uid}
        defaultHostName={profile.organizerName || (allMyEvents || []).find((e) => e.isMajor && e.hostName)?.hostName || profile.name || ""}
        hostLinks={profile.organizerLinks || null}
        payoutsEnabled={!!profile.payoutsEnabled}
        savedPackingLists={Array.isArray(profile.savedPackingLists) ? profile.savedPackingLists : []}
        existing={editingEvent}
        onBack={closeOverlay}
        createEvent={createEvent}
        // Test organizer accounts (admin-set owners.testAccount) stamp every
        // new event testEvent: true, so players never see it; firestore.rules
        // requires the stamp to match the account.
        createMajorEvent={(uid, data, id) => createMajorEvent(uid, { ...data, testEvent: profile?.testAccount === true }, id)}
        updateEvent={updateEvent}
        newEventId={newEventId}
        allFields={allFields}
        onPublished={(ev) => { setPublishedEvent(ev); setOverlay("crewPrompt"); }}
        organizerVerified={profile?.organizerVerified === true}
        organizerLogoUrl={profile?.organizerLogoUrl || null}
      />
    );
  } else if (overlay === "roster" && rosterEvent) {
    content = (
      <RosterScreen
        event={rosterEvent}
        onBack={closeOverlay}
        onOpenCheckIn={openCheckIn}
        banned={banned}
        bannedLoading={bannedLoading}
        banPlayer={banPlayer}
        unbanPlayer={unbanPlayer}
        profile={profile}
      />
    );
  } else if (overlay === "checkIn" && rosterEvent) {
    content = <CheckInScreen event={rosterEvent} onBack={() => setOverlay("roster")} />;
  } else {
    showNav = true;
    if (activeTab === "events") {
      content = eventsHubEl(null);
    } else if (activeTab === "analytics") {
      content = (
        <AnalyticsSuite
          events={allMyEvents}
          eventsLoading={allMyEventsLoading}
          myFields={myFields}
          ui={{ ...ANALYTICS_UI, isDesktop }}
        />
      );
    } else if (activeTab === "roster") {
      content = <RosterHubScreen events={allMyEvents} eventsLoading={allMyEventsLoading} onOpenRoster={openRoster} onOpenCheckIn={openCheckInFor} />;
    } else if (activeTab === "settings") {
      content = (
        <SettingsScreen
          profile={profile}
          user={user}
          updateOwnerName={updateOwnerName}
          updateOrganizerName={updateOrganizerName}
          changePassword={changePassword}
          deleteAccount={deleteAccount}
          setAccountRoles={setAccountRoles}
          isFieldOwner={isFieldOwner}
          isOrganizer={isOrganizer}
          hasFields={hasFields}
          onOpenBilling={() => setOverlay("billing")}
          onOpenPayouts={() => setOverlay("payouts")}
          onOpenYearInReview={() => setOverlay("yearInReview")}
          showYearInReview={ownerHasYearInReview(allMyEvents)}
          onOpenStaff={() => setOverlay("staffManage")}
          onOpenDiscounts={() => setOverlay("discounts")}
          onLogout={handleLogout}
          daylight={daylight}
          onToggleDaylight={toggleDaylight}
        />
      );
    } else {
      content = (
        <DashboardScreen
          profile={profile}
          myFields={myFields}
          myFieldsLoading={myFieldsLoading}
          pendingFields={pendingFields}
          pendingLoading={pendingLoading}
          events={allMyEvents}
          eventsLoading={allMyEventsLoading}
          activity={activity}
          activityLoading={activityLoading}
          onOpenField={openField}
          onOpenClaim={openClaim}
          onOpenPayouts={() => setOverlay("payouts")}
          onOpenBilling={() => setOverlay("billing")}
          onOpenYearInReview={() => setOverlay("yearInReview")}
          onOpenEventsList={() => setActiveTab("events")}
          isFieldOwner={isFieldOwner}
          isOrganizer={isOrganizer}
          onCreateEvent={startNewEvent}
          onOpenRoster={openRoster}
          onOpenCheckIn={openCheckInFor}
          onOpenAnalytics={() => setActiveTab("analytics")}
          onOpenEvent={(ev) => openEventOverview(ev.isMajor ? null : (myFields.find((f) => f.id === ev.fieldId) || myFields[0]), ev)}
          onOpenEventStaff={(ev) => (ev.hostOwnerId === user?.uid ? openEventStaff(ev) : null)}
          onLogout={handleLogout}
        />
      );
    }
  }

  // Desktop Events (2026-12-16): the list on the left, the open event on the right.
  let desktopWide = (showNav && activeTab === "dashboard") || overlay === "eventEdit";
  // Sign-in, terms and setup screens come before any of the real ones.
  const gatesPassed = showNav || ["staffManage", "eventStaff", "field", "fieldEdit", "eventAnalytics", "eventOverview", "roster", "checkIn", "packCheck", "packResults", "bookingEmail", "eventSchedule", "discounts"].includes(overlay);
  if (isDesktop && activeTab === "events" && (showNav || overlay === "eventOverview")) {
    const paneOpen = overlay === "eventOverview";
    content = (
      <div className="h-full flex">
        <div className="h-full flex-shrink-0 relative" style={{ width: "clamp(320px, 30%, 440px)", borderRight: `1px solid ${T.line}` }}>{eventsHubEl(paneOpen ? editingEvent?.id : null)}</div>
        <div className="h-full flex-1 min-w-0 relative">
          {paneOpen ? <div className="h-full relative">{content}</div> : (
            <div className="h-full flex flex-col items-center justify-center text-center px-8" style={{ background: T.void }}>
              <Calendar size={28} color={T.ashFaint} />
              <div className="text-[20px] font-bold uppercase mt-3" style={{ ...cond, color: T.ash }}>Pick an event</div>
              <div className="text-[13px] mt-1" style={{ ...body, color: T.ashDim }}>Its bookings, waivers, pricing and roster open here.</div>
            </div>
          )}
        </div>
      </div>
    );
    desktopWide = true;
  }

  // Desktop roster (2026-12-16): roster on the left, scanner docked on the right.
  // The camera starts only when asked (Start check-in, Start scanning, or the
  // rail's Scan button), and scans show up in the roster as they land.
  if (isDesktop && rosterEvent && (overlay === "roster" || overlay === "checkIn")) {
    const scanning = overlay === "checkIn" || deskScan;
    const stopScan = () => { setDeskScan(false); if (overlay === "checkIn") setOverlay("roster"); };
    content = (
      <div className="h-full flex">
        <div className="h-full flex-1 min-w-0 relative">
          <div className="h-full relative">
            <RosterScreen
              event={rosterEvent}
              onBack={closeOverlay}
              onOpenCheckIn={() => setDeskScan(true)}
              banned={banned}
              bannedLoading={bannedLoading}
              banPlayer={banPlayer}
              unbanPlayer={unbanPlayer}
              profile={profile}
            />
          </div>
        </div>
        <aside aria-label="Scanner" className="h-full flex-shrink-0 relative" style={{ width: "clamp(300px, 28%, 420px)", borderLeft: `1px solid ${T.line}`, background: T.panel }}>
          {scanning ? (
            <CheckInScreen key={rosterEvent.id} event={rosterEvent} onBack={stopScan} />
          ) : (
            <div className="h-full flex flex-col" style={{ padding: "28px 22px" }}>
              <div className="text-[22px] font-bold uppercase leading-none" style={{ ...cond, color: T.ash }}>Scan tickets</div>
              <div className="mt-5 flex items-center justify-center" style={{ aspectRatio: "1 / 1", borderRadius: T.rHero, background: T.void, border: `1px solid ${T.line}` }}>
                <ScanLine size={56} color={T.ashFaint} strokeWidth={1.5} />
              </div>
              <div className="text-[13px] mt-4 text-center" style={{ ...body, color: T.ashDim }}>Turn on this computer's camera to scan tickets here. The roster stays open and updates as players check in.</div>
              <button onClick={() => setDeskScan(true)} className="mt-4 flex items-center justify-center gap-2 text-[14px] font-semibold transition-transform duration-100 active:scale-[0.98]" style={{ ...body, minHeight: 48, borderRadius: 12, background: T.accent, color: T.onAccent }}>
                <ScanLine size={18} strokeWidth={2.2} /> Start scanning
              </button>
            </div>
          )}
        </aside>
      </div>
    );
    desktopWide = true;
  }

  return (
    <div
      className="w-full flex flex-col app-shell-height"
      style={{ background: T.void }}
    >
      <style>{FONTS}</style>
      {profile?.testAccount === true && (
        <div className="px-4 py-1 text-center text-[10px] font-semibold uppercase" style={{ ...mono, background: T.alert, color: T.onAlert, letterSpacing: "0.06em" }}>
          Test account · events are hidden from players
        </div>
      )}
      {isDesktop ? (
        <div className="flex-1 min-h-0 flex">
          <OwnerSideRail active={showNav ? activeTab : null} onNavigate={railNavigate} onScan={handleNavScan} profile={profile} />
          <div className="flex-1 min-w-0 relative desk-content">
            {/* Everything fills the window except short, single-message pages. */}
            {desktopWide || !DESK_NARROW.has(overlay) && gatesPassed ? content : <div className="h-full relative mx-auto" style={{ maxWidth: 900 }}>{content}</div>}
            {needRefresh && <UpdateAvailableToast onRefresh={refreshNow} />}
          </div>
        </div>
      ) : (
      <div className="flex-1 min-h-0 relative">
        {content}
        {showNav && <OwnerBottomNav active={activeTab} onNavigate={setActiveTab} onScan={handleNavScan} />}
        {needRefresh && <UpdateAvailableToast onRefresh={refreshNow} />}
      </div>
      )}
    </div>
  );
}

// What starts a new block in DeskSections (declared up top, filled here once
// every component exists).
DESK_HEADS.push(Eyebrow, SectionHead, MapsEditor, OwnerFeedbackSection);
