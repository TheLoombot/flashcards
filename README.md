# Flashcards

Simple static flashcards app. No build step.

- Run locally: `python3 -m http.server` then open http://localhost:8000
- Deploy: push to GitHub, then Settings → Pages → deploy from the `main` branch root.
- Add a set: create `sets/my-set.js` exporting `{ id, title, description, cards: [{front, back}] }`, then import it and add it to the array in `sets/index.js`.

Study mode: tap to flip; swipe (touch, mouse drag, or two-finger trackpad swipe) or use arrow keys to move between cards. Cards are shuffled each session.
