# Flashcards

Simple, no-build flashcards. Tap to flip, swipe to move on.

**Sets:** US state capitals · top 50 SAT words · world capitals

## Run

```
python3 -m http.server
```

Open http://localhost:8000.

## Add a set

Create `sets/my-set.js` exporting `{ id, title, description, cards: [{ front, back, mnemonic? }] }`, then add it to `sets/index.js`.

## Deploy

GitHub Pages → deploy from the `main` branch root.

## Keys

← / → move · F flip · R shuffle & restart
