# Regenerating the mockups

These HTML files and Python generators produced the PNGs in this package. They are included so the screens can be rebuilt later; they are **not** the app.

The final product is an iPhone app. Code comes later, in a separate phase, using Cursor. Do not treat this `source/` folder as a codebase to ship.

## Layout

- `html/` — static 393-pt-wide mockups (`v3-*.html` for Hub screens, `v5-*.html` for Node and Crew, plus `v5-today-full-scroll.html`).
- `src/` — generators. `build_v5.py` imports `build_v4.py` as a library; v4 mockups themselves are **not** part of the final design set.

## How to render

From a machine with Python 3, Playwright, Chromium or Chrome, and Pillow:

```bash
python3 -m venv .venv
.venv/bin/pip install playwright pillow
# Playwright needs a Chromium build; this project also accepts system Chrome.
.venv/bin/python src/build_v3.py
.venv/bin/python src/render_v3.py
.venv/bin/python src/build_v5.py
.venv/bin/python src/render_v5.py
```

Renders are 393×852 pt at 3× (1179×2556 px), except the taller full-scroll screens. Output paths in the scripts still point at the original workspace (`png/` next to `html/`). Adjust `ROOT` in `build.py` if you unpack this folder elsewhere.

The canonical Today full-scroll PNG in `../01-today/02-today-full-scroll.png` was re-rendered from the v3 Today layout with the v5 live Node tab. Use `html/v5-today-full-scroll.html` for that screen.
