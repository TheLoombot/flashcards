import { sets } from "./sets/index.js";
import { isCorrect } from "./quiz.js";

const app = document.getElementById("app");
let cleanup = null; // removes listeners of the current view

// A card's identity (URL slug, quiz results): `id` if given, else its front text. Image cards use an id so the URL never gives the answer away.
const ck = (c) => c.id ?? c.front;
// Front face content: text, or the card's image (cards with `image` are image-only clues).
const frontHtml = (c) => (c.image ? `<img src="${esc(c.image)}" alt="" draggable="false" loading="lazy" decoding="async">` : esc(c.front));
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
      ${set.cards.map((c) => `<div class="row"><div class="f">${frontHtml(c)}</div><div class="b">${esc(c.back)}</div></div>`).join("")}
    </div>`;
}

// URL-friendly form of a card's front text, e.g. "New York" -> "new-york", "Côte d'Ivoire" -> "cote-d-ivoire"
const slug = (text) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function study(set, term) {
  document.title = set.title + " – Study";
  // Quiz state. results: card front -> { guess, ok }. redo: this round is "the ones I missed".
  // A refresh resumes an in-progress quiz (same order, same answers) if the URL names a card in it.
  const storeKey = `fc-quiz:${set.id}`;
  let deck, results = {}, redo = false;
  // Card order: "shuffle" (default) or "alpha" (A–Z by front). The choice is remembered per set. The last shuffle
  // order is kept, so flipping to A–Z and back restores it instead of reshuffling.
  const orderKey = `fc-order:${set.id}`;
  let order = (() => { try { return localStorage.getItem(orderKey) === "alpha" ? "alpha" : "shuffle"; } catch { return "shuffle"; } })();
  let shuffled = null;
  const byFront = (a, b) => String(a.front).localeCompare(String(b.front), undefined, { sensitivity: "base", numeric: true });
  const arrange = (cards, fresh) => {
    if (order === "alpha") return [...cards].sort(byFront);
    if (fresh || !shuffled) shuffled = shuffle(set.cards);
    const keep = new Set(cards.map(ck));
    return shuffled.filter((c) => keep.has(ck(c)));
  };
  const resumed = (() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(storeKey) || "null");
      const cards = saved?.deck.map((f) => set.cards.find((c) => ck(c) === f));
      if (term && cards?.length && cards.every(Boolean) && (term === "done" || cards.some((c) => slug(ck(c)) === term))) {
        deck = cards; results = saved.results || {}; redo = !!saved.redo;
        const sh = saved.shuffled?.map((f) => set.cards.find((c) => ck(c) === f));
        if (sh?.length && sh.every(Boolean)) shuffled = sh;
        return true;
      }
    } catch { /* corrupt or unavailable storage: start fresh */ }
    try { sessionStorage.removeItem(storeKey); } catch { /* ignore */ }
    return false;
  })();
  if (!resumed) deck = arrange(set.cards, true);
  const guessedCount = () => deck.filter((c) => results[ck(c)]).length;
  const correctCount = () => deck.filter((c) => results[ck(c)]?.ok).length;
  const save = () => {
    try {
      if (guessedCount()) sessionStorage.setItem(storeKey, JSON.stringify({ deck: deck.map(ck), results, redo, shuffled: shuffled?.map(ck) }));
      else sessionStorage.removeItem(storeKey);
    } catch { /* storage unavailable: quiz just won't survive a refresh */ }
  };
  const quizzable = set.quiz !== false; // sets can opt out with `quiz: false`
  let keyboardMode = false; // true while the user is in the typing flow: the next card's field gets focus
  let verdictTimer = 0;

  app.innerHTML = `
    <div class="topbar">
      <a class="btn small" href="#/" title="Back to all sets">&lt; Sets</a>
      <div class="order" role="group" aria-label="Card order">
        <button class="btn small" data-order="shuffle" title="Random order">Shuffle</button><button class="btn small" data-order="alpha" title="Alphabetical order">A–Z</button>
      </div>
      <div class="progress" id="progress"></div>
    </div>
    <div class="study${quizzable ? "" : " noquiz"}">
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
  const touchOnly = matchMedia("(hover: none)");
  const flipBtn = app.querySelector("#flip");
  let doneAt = 0; // when the results screen last appeared
  let index = 0;

  // One snap slide per card (plus a final "done" slide). The browser does all the swiping.
  function build(start = 0) {
    strip.innerHTML = deck.map((c) => `
      <div class="slide">
        <div class="cardbox">
          <button class="card" aria-label="Flashcard. Tap to flip." title="Flip card (F)">
            <div class="face front"><span class="txt" style="${wobble("front", ck(c))}">${frontHtml(c)}</span></div>
            <div class="face back"><span class="txt" style="${wobble("back", c.back)}">${esc(c.back)}</span>${c.mnemonic ? `<span class="mnemonic" style="${mnemonicStyle(c.mnemonic)}">${esc(c.mnemonic).replace(/\*(.+?)\*/g, "<u>$1</u>")}</span>` : ""}</div>
          </button>
        </div>
        ${quizzable ? `<div class="guess">
          <input class="guess-input" type="search" enterkeyhint="go" name="flashcard-guess" autocomplete="off" data-lpignore="true" data-1p-ignore data-form-type="other" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Type your answer" aria-label="Your answer">
          <span class="slot"><button class="btn small guess-btn" type="button" tabindex="-1">Guess</button><span class="mark" role="img"></span></span>
        </div>` : ""}
      </div>`).join("") + `
      <div class="slide"><div class="done" id="done"></div></div>`;
    deck.forEach((c, i) => { if (results[ck(c)]) showAnswered(strip.children[i], results[ck(c)]); });
    strip.scrollLeft = start * strip.clientWidth;
    index = start;
    layoutBacks();
    document.fonts?.ready.then(layoutBacks);
    update();
    playShuffle();
  }

  const CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7"/></svg>';
  const CROSS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

  // A slide whose card has been guessed: show the answer typed and its mark; the field is locked (no retries yet).
  function showAnswered(slide, r) {
    const input = slide.querySelector(".guess-input");
    input.value = r.guess;
    input.readOnly = true;
    slide.querySelector(".guess").classList.remove("has-text");
    slide.querySelector(".guess").classList.add("answered", r.ok ? "ok" : "bad");
    const mark = slide.querySelector(".mark");
    mark.innerHTML = r.ok ? CHECK : CROSS;
    mark.setAttribute("aria-label", r.ok ? "Correct" : "Incorrect");
  }

  function submitGuess(i, keepFocus = true) {
    const c = deck[i], slide = strip.children[i];
    if (!c || !slide || results[ck(c)]) return;
    const input = slide.querySelector(".guess-input");
    const guess = input.value.trim();
    if (!guess) return;
    const r = results[ck(c)] = { guess, ok: isCorrect(guess, c.back, c.accept) };
    save();
    showAnswered(slide, r);
    slide.querySelector(".mark").classList.add("pop"); // animate only on a fresh answer, not when swiping back
    // Hand focus straight to the next card's field so the mobile keyboard stays up.
    const nextInput = strip.children[i + 1]?.querySelector(".guess-input:not([readonly])");
    if (nextInput && keepFocus) nextInput.focus({ preventScroll: true }); else input.blur();
    clearTimeout(verdictTimer);
    // Right: pause on the check, then move on. Wrong: the X shakes by the field, then the card flips over to show the answer, and we linger on it.
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!r.ok) setTimeout(() => { if (index === i) slide.querySelector(".card").classList.add("flipped"); }, calm ? 300 : 750);
    verdictTimer = setTimeout(() => { verdictTimer = 0; if (index === i) slideTo(i + 1); }, r.ok ? (calm ? 500 : 900) : (calm ? 2200 : 2600));
  }

  function renderDone() {
    const done = strip.querySelector("#done");
    const n = deck.length, got = correctCount();
    const again = order === "alpha"
      ? `<button class="btn primary" data-act="again" title="Start over, A–Z (R)">Go Again</button>`
      : `<button class="btn primary" data-act="again" title="Shuffle the whole set and start over (R)">Shuffle and Go Again</button>`;
    if (!guessedCount()) {
      done.innerHTML = `<h1>Done! 🎉</h1><p>You went through all ${n} cards.</p>${again}`;
    } else if (got === n) {
      const bits = Array.from({ length: 40 }, (_, k) => `<i style="left:${Math.round(Math.random() * 100)}%;--d:${(Math.random() * 1.4).toFixed(2)}s;--t:${(2.2 + Math.random() * 1.6).toFixed(2)}s;--h:${Math.round(Math.random() * 360)};--r:${Math.round(Math.random() * 720 - 360)}deg"></i>`).join("");
      done.innerHTML = `<div class="confetti" aria-hidden="true">${bits}</div><div class="trophy" aria-hidden="true">🏆</div><h1>Perfect!</h1><p>${n === 1 ? "You got it right." : `You got all ${n} right.`}</p>${again}`;
    } else {
      done.innerHTML = `<h1>${got} of ${n} correct</h1><p>${n - got} to go. Want another crack at ${n - got === 1 ? "it" : "them"}?</p>
        <div class="done-btns"><button class="btn primary" data-act="redo" title="Go through only the cards you missed">Redo the ones I missed</button>${again.replace("btn primary", "btn")}</div>`;
    }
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
    const order = [0, 3, 1, 4, 2, 5]; // interleaved stacking order of the two piles; n = 5 ends on top
    // The deck is already shuffled, so we know which card lands on top: it is the one at `index`. The other cards
    // in the riffle are random picks from the rest of the deck. Each gets a copy of that card's real front face.
    const others = deck.map((_, i) => i).filter((i) => i !== index);
    for (let i = others.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [others[i], others[j]] = [others[j], others[i]]; }
    const faceOf = (n) => {
      const i = n === 5 ? index : others[n % Math.max(others.length, 1)];
      const face = strip.children[i]?.querySelector(".face.front");
      if (!face) return "";
      const copy = face.cloneNode(true);
      copy.querySelectorAll("img").forEach((im) => im.setAttribute("loading", "eager"));
      return copy.outerHTML;
    };
    el.innerHTML = order.map((n, z) =>
      `<div class="sc ${n < 3 ? "l" : "r"}" style="--i:${n};--y:${(5 - n) * 2}px;z-index:${z + 1}">${faceOf(n)}</div>`).join("");
    wrap.append(el);
    strip.classList.add("shuffling");
    // All cards have landed by ~0.91s (0.8s + the last card's 110ms stagger). Swap in the real card instantly.
    setTimeout(() => {
      strip.style.transition = "none";
      strip.classList.remove("shuffling");
      requestAnimationFrame(() => requestAnimationFrame(() => { el.remove(); strip.style.transition = ""; }));
    }, 930);
  }

  function update() {
    progress.textContent = (index < deck.length ? `${index + 1} / ${deck.length}` : `${deck.length} / ${deck.length}`);
    flipBtn.disabled = index >= deck.length; // nothing to flip on the results screen
    orderBtns.forEach((b) => { b.disabled = index >= deck.length; }); // ...and no reordering a finished round
    if (index >= deck.length) { if (!doneAt) doneAt = performance.now(); renderDone(); } else doneAt = 0;
    prev.disabled = index === 0;
    next.disabled = index >= deck.length;
    // Keep the URL in step with the current card (replaceState: no history spam, no re-render)
    const here = `#/study/${set.id}` + (index < deck.length ? `/${slug(ck(deck[index]))}` : guessedCount() ? "/done" : "");
    if (location.hash !== here) history.replaceState(null, "", here);
  }

  function reset(cards, isRedo) {
    clearTimeout(verdictTimer);
    deck = arrange(cards, true); results = {}; redo = isRedo; save();
    build();
  }
  const restart = () => reset(set.cards, false);
  const redoMissed = () => reset(deck.filter((c) => !results[ck(c)]?.ok), true);

  // Switch between shuffled and A–Z. It starts the round over: same cards (a "missed" round stays that subset),
  // new order, back to the first card, and the answers so far are forgotten.
  const orderBtns = [...app.querySelectorAll(".order [data-order]")];
  const syncOrderUI = () => orderBtns.forEach((b) => { const on = b.dataset.order === order; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });
  function setOrder(mode) {
    if (mode === order || index >= deck.length) return;
    order = mode;
    try { localStorage.setItem(orderKey, mode); } catch { /* remembered for this visit only */ }
    clearTimeout(verdictTimer); verdictTimer = 0;
    deck = arrange(deck, false); results = {};
    save(); syncOrderUI();
    build(0);
  }
  orderBtns.forEach((b) => { b.onclick = () => { b.blur(); setOrder(b.dataset.order); }; }); // blur: Return/letters go back to the card
  syncOrderUI();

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
        if (keyboardMode) strip.children[n]?.querySelector(".guess-input:not([readonly])")?.focus({ preventScroll: true });
      }
    });
  }, { passive: true });

  // Tap to flip (a drag-scroll never produces a click)
  strip.addEventListener("click", (e) => {
    const act = e.target.closest("[data-act]")?.dataset.act;
    if (act === "again") return restart();
    if (act === "redo") return redoMissed();
    if (e.target.closest(".guess-btn")) return submitGuess([...strip.children].indexOf(e.target.closest(".slide")));
    const el = e.target.closest(".card");
    if (el) el.classList.toggle("flipped");
  });
  strip.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.matches(".guess-input")) { e.preventDefault(); submitGuess([...strip.children].indexOf(e.target.closest(".slide"))); }
  });
  strip.addEventListener("input", (e) => {
    if (!e.target.matches(".guess-input")) return;
    e.target.closest(".guess").classList.toggle("has-text", !!e.target.value.trim());
    // Typing into the next card's field while we're still showing the last answer: skip the wait.
    const at = [...strip.children].indexOf(e.target.closest(".slide"));
    if (verdictTimer && at === index + 1) { clearTimeout(verdictTimer); verdictTimer = 0; setTimeout(() => slideTo(at), 50); }
  });
  // Tapping Guess must not take focus from the field (that would drop the keyboard mid-submit)
  let btnDown = 0;
  // Mouse: keep focus in the field when Guess is pressed.
  strip.addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse" && e.target.closest(".guess-btn")) { e.preventDefault(); btnDown = Date.now(); } });
  // Touch: iOS drops the keyboard when a button is tapped, unless touchstart is cancelled. Cancelling it also
  // cancels the click, so we submit from touchend ourselves, exactly like the keyboard's Go key.
  let btnTouch = null;
  strip.addEventListener("touchstart", (e) => {
    const b = e.target.closest?.(".guess-btn");
    if (!b) return;
    e.preventDefault(); btnDown = Date.now(); btnTouch = b;
  }, { passive: false });
  strip.addEventListener("touchend", (e) => {
    const b = btnTouch; btnTouch = null;
    if (!b || !e.target.closest?.(".guess-btn")) return;
    e.preventDefault();
    submitGuess([...strip.children].indexOf(b.closest(".slide")));
  }, { passive: false });
  strip.addEventListener("touchcancel", () => { btnTouch = null; });
  strip.addEventListener("focusin", (e) => {
    if (!e.target.matches(".guess-input")) return;
    keyboardMode = true;
    sync();
  });
  strip.addEventListener("focusout", (e) => {
    if (!e.target.matches(".guess-input") || e.relatedTarget?.matches?.(".guess-input")) return;
    keyboardMode = false;
    setTimeout(sync, 0);
    // Phones: dismissing the keyboard with an unsent answer checks it. (Not when the app itself lost focus.)
    if (touchOnly.matches && Date.now() - btnDown > 600 && document.hasFocus() && !e.target.readOnly && e.target.value.trim()) {
      submitGuess([...strip.children].indexOf(e.target.closest(".slide")), false);
    }
  });

  const flipCurrent = () => strip.children[index]?.querySelector(".card")?.classList.toggle("flipped");
  flipBtn.onclick = flipCurrent;
  prev.onclick = () => slideTo(index - 1);
  next.onclick = () => slideTo(index + 1);

  // Keep the current card in place if the window is resized / rotated
  // Height-only resizes (the mobile keyboard opening/closing) must not snap the strip back mid-slide.
  let lastW = strip.clientWidth;
  const onResize = () => {
    if (strip.clientWidth === lastW) return;
    lastW = strip.clientWidth;
    strip.scrollLeft = index * lastW; layoutBacks();
  };
  window.addEventListener("resize", onResize);

  // Phones: iOS pans the page to re-center a focused field, pushing the card off the top. Two counters:
  // (1) focus the field ourselves with preventScroll, and (2) while it is focused, glue #app to the top of the
  // visual viewport so any pan that still happens carries the content with it. Add ?debug to the URL for a readout.
  const vv = window.visualViewport;
  const appEl = document.getElementById("app");
  const dbg = /[?&]debug\b/.test(location.search) ? document.createElement("pre") : null;
  if (dbg) { dbg.style.cssText = "position:absolute;left:8px;right:8px;top:" + "390px;margin:0;padding:4px;font:12px monospace;background:#000c;color:#0f0;pointer-events:none;z-index:99"; document.body.append(dbg); }
  const sync = () => {
    const f = document.activeElement;
    const typing = touchOnly.matches && f?.matches?.(".guess-input");
    if (typing && vv) {
      appEl.style.transform = vv.offsetTop ? `translateY(${vv.offsetTop}px)` : "";
      if (window.scrollY) window.scrollTo(0, 0);
    } else appEl.style.transform = "";
    if (dbg) {
      const r = f?.getBoundingClientRect?.();
      dbg.textContent = `typing ${!!typing}\nvv.h ${vv?.height|0} vv.top ${vv?.offsetTop|0}\ninner.h ${innerHeight} scrollY ${scrollY|0}\nfield ${r ? r.top|0 : "-"}..${r ? r.bottom|0 : "-"}`;
    }
  };
  vv?.addEventListener("resize", sync);
  vv?.addEventListener("scroll", sync);
  strip.addEventListener("touchend", (e) => {
    const t = e.target;
    if (!touchOnly.matches || !t.matches?.(".guess-input") || t.readOnly || document.activeElement === t) return;
    e.preventDefault(); // we take over focusing, without the scroll
    t.focus({ preventScroll: true });
  }, { passive: false });

  const onKey = (e) => {
    if (e.target.closest?.(".order")) return; // the order toggle keeps its own keys
    if (e.target.matches?.("input")) { if (e.key === "Escape") { e.preventDefault(); e.target.blur(); } return; } // typing a guess: no shortcuts
    if (e.key === "Enter" && index >= deck.length) {
      // Results screen: Return takes the highlighted button. Ignore key-repeat and a Return that's really the tail
      // of the last guess, so an extra tap can't launch a new round by accident.
      if (!e.target.closest?.("button, a") && !e.repeat && performance.now() - doneAt > 800) strip.querySelector("[data-act].primary")?.click();
      e.preventDefault();
      return;
    }
    if (quizzable && e.key === "Enter" && (!e.target.closest?.("button, a") || e.target.closest?.(".card"))) {
      // Return on a card jumps into its guess field (an answered card ignores it, so a stray double-Return can't flip it).
      e.preventDefault();
      if (!e.repeat) strip.children[index]?.querySelector(".guess-input:not([readonly])")?.focus({ preventScroll: true });
      return;
    }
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
    clearTimeout(verdictTimer);
    document.removeEventListener("keydown", onKey);
    window.removeEventListener("resize", onResize);
    vv?.removeEventListener("resize", sync);
    vv?.removeEventListener("scroll", sync);
    appEl.style.transform = ""; dbg?.remove();
  };

  // Cards are always shuffled fresh; a card named in the URL is just where we start in that new order.
  const startAt = resumed && term === "done" ? deck.length : term ? deck.findIndex((c) => slug(ck(c)) === term) : -1;
  build(Math.max(0, startAt));
}

window.addEventListener("hashchange", route);
route();
