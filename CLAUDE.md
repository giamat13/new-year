# New Year Countdown

Static site (plain HTML, CSS and JS, no build step). Live at https://newyear.giamat13.com. A push to `main` deploys it automatically through Cloudflare.

## Rules

- **Every year, forever.** The site must work for any year without edits. Never hardcode a year (such as 2027) or digit shapes in code, text, styles or images. The year always comes from the visitor's clock. Check changes to the year's look with several years, including narrow digits (2111) and wide ones (2040, 2088).
- **Midnight is the peak.** Keep the scene calm before midnight. The aurora, lanterns, willow and snowflake fireworks, and the polished gold year appear only when `body[data-stage="party"]`. Do not add anything as impressive to the countdown. The last ten seconds build up to it, number by number.
- **Painted, never clip art.** New objects must match the painted scenery: detailed art with night light, not emoji-like shapes drawn in code. `assets/boat.webp` and `assets/lantern.webp` are examples.
- **Works offline from `index.html`.** All assets are local. Pages opened as `file://` cannot use images in WebGL, `getImageData` or CSS masks, so draw images on a 2D canvas only.
- Respect `prefers-reduced-motion`: no moving scenery, a still greeting.
- Every action needs a touch way to do it, not only a key.

## Files

- `countdown.js`: clock, stages (`counting`, `final` for the last 10 seconds, `party` for all of January), input, sound, screen wake lock.
- `fireworks.js`: the fireworks canvas. It runs only while something is on screen. Exposes `window.fireworks`.
- `specials.js`: the fireworks that gestures and keys start. `show.js`: the last ten seconds and the midnight show with its music (WebGL2, with `fireworks.js` as the fallback). `tutorial.js`: the tutorial; add a step for every new action.
- `scene.js`: living scenery: lake, light on the snow, aurora, lanterns, boat, smoke, snow. Coordinates in `waters` are pixels of the two paintings in `assets/`. Update them if a painting changes.
- `tools/make_og.py`: share image. A GitHub Action refreshes its year every February 1.
- `archive/<year>/`: frozen design of that year, served by `worker.js` at the root of `<year>.newyear.giamat13.com`.
- `.assetsignore`: files that must not be published. Add new non-site files here.

## Archiving a design (once a year, by hand, only when the user asks)

Do this before replacing the design. `<year>` is the year that design counted down to.

1. Copy `index.html`, `style.css`, the `.js` files (not `worker.js`), `assets/`, `confetti.mp3` and `confetti.png` into `archive/<year>/`.
2. Add `<base href="/archive/<year>/">` to the copied `index.html`, before any link.
3. Add `<year>.newyear.giamat13.com` to `routes` in `wrangler.jsonc`.

## Testing

- Serve with `python -m http.server` and replace `Date` before the page loads to reach any moment, for example `2026-12-31T23:59:58`.
- Block `googletagmanager.com` in tests, so they do not count as visits.
- Look at 1280x720, 390x844 and 844x390.
- Measure frames per second during the midnight show. Many `stroke()` calls are slow on integrated graphics, so draw cached sprites instead.
