import { sets } from "./sets/index.js";

// Optional per-card `mnemonic` in the set files. Until real ones exist, every card shows this placeholder
// (delete the constant's text, or set it to "", to hide it on cards that have no mnemonic).
const PLACEHOLDER_MNEMONIC = "red orange yellow blue green violet";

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

function route() {
  if (cleanup) { cleanup(); cleanup = null; }
  const [, view, id] = location.hash.split("/");
  const set = sets.find((s) => s.id === id);
  if (view === "study" && set) return study(set);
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
          <a class="btn small review-btn" href="#/review/${s.id}" aria-label="Review all cards in ${esc(s.title)}" title="Review all">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M9 6h12M9 12h12M9 18h12"/><circle cx="4" cy="6" r="1.4" fill="currentColor" stroke="none"/><circle cx="4" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="4" cy="18" r="1.4" fill="currentColor" stroke="none"/></svg>
          </a>
        </div>`).join("")}
    </div>`;
}

function review(set) {
  document.title = set.title + " – Review";
  app.innerHTML = `
    <div class="topbar"><a href="#/">← Sets</a><h1>${esc(set.title)}</h1><span></span></div>
    <div class="review">
      ${set.cards.map((c) => `<div class="row"><div class="f">${esc(c.front)}</div><div class="b">${esc(c.back)}</div></div>`).join("")}
    </div>`;
}

function study(set) {
  document.title = set.title + " – Study";
  let deck = shuffle(set.cards);

  app.innerHTML = `
    <div class="topbar">
      <a href="#/">← Sets</a>
      <button class="btn small" id="reshuffle">Reshuffle</button>
    </div>
    <div class="study">
      <div class="progress" id="progress"></div>
      <div class="strip" id="strip"></div>
      <div class="nav">
        <button class="btn" id="prev">Previous</button>
        <button class="btn primary" id="next">Next</button>
      </div>
    </div>`;
  const strip = app.querySelector("#strip");
  const progress = app.querySelector("#progress");
  const prev = app.querySelector("#prev");
  const next = app.querySelector("#next");
  let index = 0;

  // One snap slide per card (plus a final "done" slide). The browser does all the swiping.
  function build() {
    strip.innerHTML = deck.map((c) => `
      <div class="slide">
        <button class="card" aria-label="Flashcard. Tap to flip.">
          <div class="face front">${esc(c.front)}</div>
          <div class="face back"><span class="txt">${esc(c.back)}</span>${(c.mnemonic ?? PLACEHOLDER_MNEMONIC) ? `<span class="mnemonic">${esc(c.mnemonic ?? PLACEHOLDER_MNEMONIC)}</span>` : ""}</div>
        </button>
      </div>`).join("") + `
      <div class="slide">
        <div class="done"><h1>Done! 🎉</h1><p>You went through all ${deck.length} cards.</p>
          <button class="btn primary" id="again">Shuffle &amp; restart</button></div>
      </div>`;
    strip.querySelector("#again").onclick = restart;
    strip.scrollLeft = 0;
    index = 0;
    layoutBacks();
    document.fonts?.ready.then(layoutBacks);
    update();
  }

  // Center each answer vertically in whole ruled rows, so text always sits between two lines.
  const ROW = 48, ROWS = 7;
  function layoutBacks() {
    strip.querySelectorAll(".face.back").forEach((face) => {
      face.style.paddingTop = "";
      const lines = Math.max(1, Math.round(face.firstElementChild.offsetHeight / ROW));
      const free = Math.max(0, Math.floor((ROWS - lines) / 2) - 1); // one row above center
      face.style.paddingTop = `${ROW + free * ROW}px`;
    });
  }

  function update() {
    progress.textContent = index < deck.length ? `${index + 1} / ${deck.length}` : `${deck.length} / ${deck.length}`;
    prev.disabled = index === 0;
    next.disabled = index >= deck.length;
    next.textContent = index === deck.length - 1 ? "Finish" : "Next";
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

  prev.onclick = () => slideTo(index - 1);
  next.onclick = () => slideTo(index + 1);
  app.querySelector("#reshuffle").onclick = restart;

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

  build();
}

window.addEventListener("hashchange", route);
route();
