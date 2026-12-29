import { sets } from "./sets/index.js";

const app = document.getElementById("app");
let cleanup = null; // removes listeners of the current view

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const shuffle = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

// --- Seeded "handwriting" variation: the same card text always gets the same wobble ---
function seededRandom(str) {
  let h = 2166136261; // FNV-1a hash of the text -> seed for mulberry32
  for (let k = 0; k < str.length; k++) { h ^= str.charCodeAt(k); h = Math.imul(h, 16777619); }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// Random value in [min, max] on a grid of `inc`
const pick = (rnd, min, max, inc) => min + Math.floor(rnd() * (Math.round((max - min) / inc) + 1)) * inc;
// side: "front" | "back". Returns an inline style string of CSS variables.
function wobble(side, text) {
  const rnd = seededRandom(`${side}:${text}`);
  const sign = () => (rnd() < 0.5 ? -1 : 1);
  if (side === "front") {
    const dx = pick(rnd, -7, 7, 1), dy = pick(rnd, -7, 7, 1);
    const rot = sign() * pick(rnd, 0, 3, 0.01);
    return `--dx:${dx}px;--dy:${dy}px;--rot:${rot.toFixed(2)}deg`;
  }
  // The back sits on ruled lines, so it gets a smaller vertical/angle range to stay between them.
  const dx = pick(rnd, -9, 9, 1), dy = pick(rnd, -3, 3, 1);
  const rot = sign() * pick(rnd, 0, 1.2, 0.01);
  const fs = pick(rnd, 0.97, 1.03, 0.01);
  return `--dx:${dx}px;--dy:${dy}px;--rot:${rot.toFixed(2)}deg;--fs:${fs.toFixed(2)}`;
}

// Mnemonic note: deterministic corner (left/right), margins, height and tilt, seeded by its own text.
function mnemonicStyle(text) {
  const rnd = seededRandom(`mnemonic:${text}`);
  const left = rnd() < 0.5;
  const edge = pick(rnd, 22, 44, 1);
  const bottom = pick(rnd, 58, 74, 1);
  const rot = pick(rnd, -9, -3, 0.01);
  const side = left ? `left:${edge}px;right:auto;text-align:left` : `right:${edge}px;left:auto;text-align:right`;
  return `${side};bottom:${bottom}px;--mrot:${rot.toFixed(2)}deg`;
}

function route() {
  if (cleanup) { cleanup(); cleanup = null; }
  // URLs are case-insensitive: view, set id and card term are all normalized.
  const [, rawView = "", rawId = "", rawTerm = ""] = location.hash.split("/");
  const view = rawView.toLowerCase();
  const set = sets.find((s) => s.id.toLowerCase() === rawId.toLowerCase());
  let term = "";
  try { term = slug(decodeURIComponent(rawTerm)); } catch { /* malformed escape: ignore the term */ }
  if (view === "study" && set) return study(set, term);
  if (view === "review" && set) return review(set);
  home();
}

function home() {
  document.title = "Flashcards";
  app.innerHTML = `
    <h1>Flashcards</h1>
    <div class="list">
      ${sets.map((s) => `
        <div class="set-row">
          <a class="set-link" href="#/study/${s.id}">
            <strong>${esc(s.title)}</strong>
            <span>${s.cards.length} cards</span>
          </a>
          <a class="btn small review-btn" href="#/review/${s.id}" aria-label="Review all cards in ${esc(s.title)}" title="Review all cards in this set">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M9 6h12M9 12h12M9 18h12"/><circle cx="4" cy="6" r="1.4" fill="currentColor" stroke="none"/><circle cx="4" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="4" cy="18" r="1.4" fill="currentColor" stroke="none"/></svg>
          </a>
        </div>`).join("")}
    </div>`;
}

function review(set) {
  document.title = set.title + " – Review";
  app.innerHTML = `
    <div class="topbar"><a class="btn small" href="#/" title="Back to all sets">&lt; Sets</a><h1>${esc(set.title)}</h1><span></span></div>
    <div class="review">
      ${set.cards.map((c) => `<div class="row"><div class="f">${esc(c.front)}</div><div class="b">${esc(c.back)}</div></div>`).join("")}
    </div>`;
}

// URL-friendly form of a card's front text, e.g. "New York" -> "new-york", "Côte d'Ivoire" -> "cote-d-ivoire"
const slug = (text) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function study(set, term) {
  document.title = set.title + " – Study";
  let deck = shuffle(set.cards);

  app.innerHTML = `
    <div class="topbar">
      <a class="btn small" href="#/" title="Back to all sets">&lt; Sets</a>
      <div class="progress" id="progress"></div>
    </div>
    <div class="study">
      <div class="stagewrap" id="stagewrap"><div class="strip" id="strip"></div></div>
      <div class="nav">
        <button class="btn arrow" id="prev" aria-label="Previous card" title="Previous card (←)"><svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6"/></svg></button>
        <button class="btn arrow" id="flip" aria-label="Flip card" title="Flip card (F)"><svg width="46" height="46" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15.194 13.707 3.814 1.86-1.86 3.814"/><path d="M21.798 11A10 5 0 1 0 19 15.57"/></svg></button>
        <button class="btn arrow" id="next" aria-label="Next card" title="Next card (→)"><svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button>
      </div>
    </div>`;
  const strip = app.querySelector("#strip");
  const wrap = app.querySelector("#stagewrap");
  const progress = app.querySelector("#progress");
  const prev = app.querySelector("#prev");
  const next = app.querySelector("#next");
  let index = 0;

  // One snap slide per card (plus a final "done" slide). The browser does all the swiping.
  function build(start = 0) {
    strip.innerHTML = deck.map((c) => `
      <div class="slide">
        <button class="card" aria-label="Flashcard. Tap to flip." title="Flip card (F)">
          <div class="face front"><span class="txt" style="${wobble("front", c.front)}">${esc(c.front)}</span></div>
          <div class="face back"><span class="txt" style="${wobble("back", c.back)}">${esc(c.back)}</span>${c.mnemonic ? `<span class="mnemonic" style="${mnemonicStyle(c.mnemonic)}">${esc(c.mnemonic).replace(/\*(.+?)\*/g, "<u>$1</u>")}</span>` : ""}</div>
        </button>
      </div>`).join("") + `
      <div class="slide">
        <div class="done"><h1>Done! 🎉</h1><p>You went through all ${deck.length} cards.</p>
          <button class="btn primary" id="again" title="Shuffle the deck and start over (R)">Shuffle and Go Again</button></div>
      </div>`;
    strip.querySelector("#again").onclick = restart;
    strip.scrollLeft = start * strip.clientWidth;
    index = start;
    layoutBacks();
    document.fonts?.ready.then(layoutBacks);
    update();
    playShuffle();
  }

  // Shrink any text whose longest word would overflow, then center each answer vertically
  // in whole ruled rows, so text always sits between two lines.
  const cssNum = (n) => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(n));
  function layoutBacks() {
    const ROW = cssNum("--row"), HDR = cssNum("--hdr"), ROWS = cssNum("--rows");
    strip.querySelectorAll(".face").forEach((face) => {
      const txt = face.firstElementChild;
      txt.style.fontSize = "";
      let size = parseFloat(getComputedStyle(txt).fontSize);
      while (txt.scrollWidth > txt.clientWidth + 1 && size > 14) { size -= 1; txt.style.fontSize = `${size}px`; }
      if (!face.classList.contains("back")) return;
      face.style.paddingTop = "";
      const lines = Math.max(1, Math.round(txt.offsetHeight / ROW));
      const free = Math.max(0, Math.floor((ROWS - lines) / 2) - 1); // one row above center
      face.style.paddingTop = `${HDR + free * ROW}px`;
    });
  }

  // Riffle-shuffle animation: a small stack splits into two piles and interleaves, then the real card fades in.
  function playShuffle() {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    wrap.querySelector(".shuffle")?.remove();
    const el = document.createElement("div");
    el.className = "shuffle";
    el.setAttribute("aria-hidden", "true");
    const order = [0, 3, 1, 4, 2, 5]; // interleaved stacking order of the two piles
    el.innerHTML = order.map((n, z) =>
      `<div class="sc ${n < 3 ? "l" : "r"}" style="--i:${n};--y:${-n * 2}px;z-index:${z + 1}"></div>`).join("");
    wrap.append(el);
    strip.classList.add("shuffling");
    setTimeout(() => strip.classList.remove("shuffling"), 780);
    setTimeout(() => el.remove(), 1100);
  }

  function update() {
    progress.textContent = index < deck.length ? `${index + 1} / ${deck.length}` : `${deck.length} / ${deck.length}`;
    prev.disabled = index === 0;
    next.disabled = index >= deck.length;
    // Keep the URL in step with the current card (replaceState: no history spam, no re-render)
    const here = `#/study/${set.id}` + (index < deck.length ? `/${slug(deck[index].front)}` : "");
    if (location.hash !== here) history.replaceState(null, "", here);
  }

  function restart() { deck = shuffle(set.cards); build(); }

  const slideTo = (n) => {
    n = Math.max(0, Math.min(deck.length, n));
    strip.scrollTo({ left: n * strip.clientWidth, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };

  // Track which slide is showing; unflip cards that scrolled out of view.
  let raf = 0;
  strip.addEventListener("scroll", () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const n = Math.round(strip.scrollLeft / strip.clientWidth);
      if (n !== index) {
        strip.querySelectorAll(".card.flipped").forEach((el, _, all) => {
          if (el.closest(".slide") !== strip.children[n]) el.classList.remove("flipped");
        });
        index = n;
        update();
      }
    });
  }, { passive: true });

  // Tap to flip (a drag-scroll never produces a click)
  strip.addEventListener("click", (e) => {
    const el = e.target.closest(".card");
    if (el) el.classList.toggle("flipped");
  });

  const flipCurrent = () => strip.children[index]?.querySelector(".card")?.classList.toggle("flipped");
  app.querySelector("#flip").onclick = flipCurrent;
  prev.onclick = () => slideTo(index - 1);
  next.onclick = () => slideTo(index + 1);

  // Keep the current card in place if the window is resized / rotated
  const onResize = () => { strip.scrollLeft = index * strip.clientWidth; layoutBacks(); };
  window.addEventListener("resize", onResize);

  const onKey = (e) => {
    if (e.key === "ArrowRight") slideTo(index + 1);
    else if (e.key === "ArrowLeft") slideTo(index - 1);
    else if ((e.key === "r" || e.key === "R") && !e.metaKey && !e.ctrlKey && !e.altKey) {
      restart();
    } else if ((e.key === "f" || e.key === "F") && !e.metaKey && !e.ctrlKey && !e.altKey) {
      strip.children[index]?.querySelector(".card")?.classList.toggle("flipped");
    } else if ((e.key === " " || e.key === "Enter") && !e.target.closest("button, a")) {
      e.preventDefault();
      strip.children[index]?.querySelector(".card")?.classList.toggle("flipped");
    }
  };
  document.addEventListener("keydown", onKey);
  cleanup = () => {
    document.removeEventListener("keydown", onKey);
    window.removeEventListener("resize", onResize);
  };

  // Cards are always shuffled fresh; a card named in the URL is just where we start in that new order.
  const startAt = term ? deck.findIndex((c) => slug(c.front) === term) : -1;
  build(Math.max(0, startAt));
}

window.addEventListener("hashchange", route);
route();
