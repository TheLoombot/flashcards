# Flashcards

Simple, no-build flashcards. Tap to flip, swipe to move on. https://theloombot.github.io/flashcards/

**Sets:** US state capitals · top 50 SAT words · world capitals

## Run

```
python3 -m http.server
```

Open http://localhost:8000.

## Add a set

Create `sets/my-set.js` exporting `{ id, title, description, cards }`, then add it to the array in `sets/index.js`.

Each card is `{ front, back, mnemonic? }`. The existing sets write cards as `[front, back, mnemonic?]` tuples and map them. Card fronts must be unique within a set, since they become URLs.

**Mnemonics** appear as a small scrawled note on the back. Wrap text in `*asterisks*` to underline it. Placement (left or right corner, offset, tilt) is picked deterministically from the mnemonic's text.

## Behavior

- Cards are shuffled every time a set is opened; fronts and backs get a small deterministic "handwriting" wobble seeded by their text.
- The URL follows the current card: `#/study/<set-id>/<card-slug>`. Opening one reshuffles and starts on that card. URLs are case-insensitive. Unknown sets or screens show the home list.
- `#/review/<set-id>` lists every card.

## Keys

← / → move · F flip · R shuffle & restart

## Deploy

GitHub Pages, from the `main` branch root. Every push to `main` rebuilds the site.
