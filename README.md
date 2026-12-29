# Flashcards

Simple, no-build flashcards. Tap to flip, swipe to move on. https://theloombot.github.io/flashcards/

**Sets:** US state capitals · top 50 SAT words · world capitals · world capitals in reverse (capital → country) · NATO phonetic alphabet · a 5-word test set

## Run

```
python3 -m http.server
```

Open http://localhost:8000.

## Add a set

Create `sets/my-set.js` exporting `{ id, title, description, cards }`, then add it to the array in `sets/index.js`.

Set `quiz: false` on the set to turn off the guess field (good for long answers like definitions).

Each card is `{ front, back, mnemonic?, accept?, image?, id? }`. `accept` is a list of extra answers quiz mode treats as correct (e.g. `["Ivory Coast"]`). `image` makes the front an image instead of text (the flags set); give such cards an `id` so the URL doesn't spell out the answer. Country-name aliases live in `sets/country-aliases.js`. The existing sets write cards as `[front, back, mnemonic?]` tuples and map them. Card fronts must be unique within a set, since they become URLs.

**Mnemonics** appear as a small scrawled note on the back. Wrap text in `*asterisks*` to underline it. Placement (left or right corner, offset, tilt) is picked deterministically from the mnemonic's text.

## Behavior

- Cards are shuffled every time a set is opened; fronts and backs get a small deterministic "handwriting" wobble seeded by their text.
- The URL follows the current card: `#/study/<set-id>/<card-slug>`. Opening one reshuffles and starts on that card. URLs are case-insensitive. Unknown sets or screens show the home list.
- `#/review/<set-id>` lists every card.

## Quiz mode

Every card has a quiet text field underneath; ignore it and nothing changes. Sets with `quiz: false` (the SAT words) have no field at all.

- Type an answer and press Enter (desktop also shows a **Guess** button). A green check or red X pops over the card, then it moves on with the next field already focused, so the mobile keyboard stays up. Esc leaves the field.
- Answers are forgiving: case, accents and punctuation are ignored, "St." = "Saint", and small typos are allowed (more for longer answers). Answers like `Sucre (constitutional); La Paz (...)` accept either city. See `quiz.js`.
- Swiping back to an answered card shows what you typed and its mark; no retries yet.
- At the end, if you guessed at least once you get your score out of the whole deck (unanswered cards count as missed) with **Shuffle and Go Again** and **Redo the ones I missed**. A perfect round gets a celebration and a single shuffle button. If you never guessed, the end screen is unchanged.
- A refresh resumes an in-progress quiz (same order, same answers) via the card in the URL, using `sessionStorage` for this tab only. Opening a set from the home list always starts fresh. The results screen is `#/study/<set-id>/done`.

## Keys

← / → move · F flip · R shuffle & restart (shortcuts are off while typing in a guess field)

## Deploy

GitHub Pages, from the `main` branch root. Every push to `main` rebuilds the site.
