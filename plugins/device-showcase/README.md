# device-showcase

A product page where the products do the talking. An endless shelf of iPhones and MacBooks at the top. Then one full field of colour for each product, with phones that rise from the line, fields that slide over each other and a laptop that opens and scrolls its site.

![The example page: phones and laptops on a shelf, and two of the product fields](examples/preview.webp)

Open [`examples/index.html`](examples/index.html) in a browser to see it move. The four products in it are invented.

## Install

```bash
npx skills add https://github.com/Andersonlimahw/lemon-ai-hub/tree/main/plugins/device-showcase --global --yes
```

In Claude Code:

```text
/plugin marketplace add Andersonlimahw/lemon-ai-hub
/plugin install device-showcase@lemon-ai-hub
```

Then ask for what you want:

> Build an apps page for my three products with device-showcase. Two are iPhone apps, one is a site.

> Monta uma vitrine dos meus apps com a skill device-showcase.

## What is inside

| Part | What it does |
|---|---|
| `assets/showcase.css` | Layout, devices and motion. The theme is one block of variables |
| `assets/showcase.js` | The endless shelf: pause, drag, throw. 7 KB, no dependency |
| `assets/devices` | iPhone 18 Pro Max in four finishes and three angles, MacBook Pro 16 in two |
| `scripts/capture.mjs` | Takes the real screens: one for the phone, a tall page for the laptop |
| `scripts/compose.py` | Puts those screens into the phones, in perspective |
| `scripts/check.mjs` | 18 checks in a real browser, and one picture of each layout to look at |
| `scripts/film.mjs` | Films the page while it scrolls, frame by frame |
| `scripts/devices.py` | Renders the devices again in Blender, for another colour or angle |

The page needs no build step and no framework. The motion follows the scroll in CSS, so a browser without scroll timelines, and anybody who asks for less motion, gets the same page standing still.

## Needs

- Node 20 and Playwright in the project, for `capture`, `check` and `film`
- Python 3.10 with Pillow and NumPy, for `compose`
- ffmpeg, for `film`
- Blender 4.2, only for a new device render

## Development

```bash
python3 -m unittest discover -s plugins/device-showcase/tests
node plugins/device-showcase/scripts/check.mjs plugins/device-showcase/examples/index.html
```

## Credits

The devices are renders made for this skill from published dimensions. iPhone and MacBook are trademarks of Apple Inc., which has no part in this project.
