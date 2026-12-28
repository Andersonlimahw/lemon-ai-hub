# Markup

Copy the structure from `examples/index.html`: it is complete, and it opens from the disk. This file explains the parts that change.

## Contents

1. Page and theme
2. The shelf
3. A field with phones
4. A field with a MacBook
5. Header of the site
6. React and Next.js
7. Other objects

## 1. Page and theme

```html
<link rel="stylesheet" href="showcase.css">
<main class="ds" data-device-showcase>…</main>
<script src="showcase.js" defer></script>
```

Set the theme on `.ds`, after `showcase.css`:

| Variable | What it is |
|---|---|
| `--ds-canvas`, `--ds-text`, `--ds-muted` | Background and text outside the fields |
| `--ds-ink`, `--ds-paper` | The two inks of the fields: dark and light |
| `--ds-display`, `--ds-display-weight` | The display type of the site |
| `--ds-line` | Thickness of the line, 0.5rem by default |
| `--ds-radius` | Corners of the action |
| `--ds-gutter`, `--ds-container` | The side margin and the widest content of the site |
| `--ds-header`, `--ds-sticky` | See "Header of the site" |

The names need a heavy type. If the site has none, use its text type at the heaviest weight before you bring in another font.

## 2. The shelf

`.ds-shelf` holds two `.ds-depth`: `far` for the MacBooks and `near` for the phones. Each has one `.ds-lane` with one `.ds-group`. Write each device **once**. The script adds the copies that make the row endless, for any width and any number of devices.

```html
<div class="ds-shelf" aria-hidden="true">
  <div class="ds-depth" data-depth="far"><div class="ds-lane"><div class="ds-group">
    <a class="ds-item" href="#rowcrop" tabindex="-1" draggable="false"><!-- .ds-mac, as in part 4 --></a>
  </div></div></div>
  <div class="ds-depth" data-depth="near"><div class="ds-lane"><div class="ds-group">
    <a class="ds-item" href="#saltline" tabindex="-1" draggable="false">
      <img class="ds-phone" src="img/saltline-turned.webp" alt="" width="1061" height="2076" draggable="false">
    </a>
  </div></div></div>
</div>
```

The shelf is a picture for a mouse or a finger. The keyboard and a screen reader use `.ds-index`, right under it, so every field needs its link there.

`.ds-toggle` is the pause button, and it starts `hidden`. Without it the shelf does not move: motion that starts by itself and lasts more than five seconds needs a way to stop it (WCAG 2.2.2). Its two texts come from `data-pause` and `data-play`, so translate those.

Only apps, or only sites? Leave the other `.ds-depth` out.

## 3. A field with phones

```html
<article class="ds-field" id="saltline" data-kind="phones" data-ink="light" data-drift="left"
         style="--field: #0f4c5c" aria-labelledby="saltline-name">
  <div class="ds-panel">
    <div class="ds-scene" aria-hidden="true">
      <p class="ds-word">Saltline</p>
      <div class="ds-trio">
        <div class="ds-stand" data-place="left"><img class="ds-phone" src="img/saltline-left.webp" alt="" width="1061" height="2076" loading="lazy"></div>
        <div class="ds-stand" data-place="right"><img class="ds-phone" src="img/saltline-right.webp" alt="" width="1061" height="2076" loading="lazy"></div>
        <div class="ds-stand" data-place="front"><img class="ds-phone" src="img/saltline-front.webp" alt="" width="1061" height="2076" loading="lazy"></div>
      </div>
    </div>
    <div class="ds-label"><div class="ds-label-grid">
      <h3 class="ds-name" id="saltline-name">Saltline</h3>
      <div class="ds-text"><p>Knows when the sandbar is dry, and when you should already be back.</p></div>
      <a class="ds-action" href="https://saltline.example">Visit Saltline</a>
    </div></div>
  </div>
</article>
```

- `data-ink`: `dark` or `light`, whichever reads better on `--field`.
- `data-drift`: the side the large name moves to. Alternate it.
- `--word` sets the colour of the large name, if the calculated tone is too strong or too weak.
- The front phone comes last in the HTML, because it stands before the others.
- A brand mark goes inside `.ds-name`, before the text, with `alt=""`.
- Put neighbours directly next to each other inside `.ds-fields`. The next field covers the one before it, and an element between them breaks that.

## 4. A field with a MacBook

Same field with `data-kind="mac"`, and this in place of `.ds-trio`:

```html
<div class="ds-mac"><div class="ds-mac-body">
  <div class="ds-mac-lid">
    <div class="ds-mac-screen" style="--screen: #fbfdf4">
      <div class="ds-mac-view"><img class="ds-mac-page" src="img/rowcrop.webp" alt="" width="1400" height="2707" loading="lazy"></div>
    </div>
    <img class="ds-mac-frame" src="devices/mac-silver-lid.webp" alt="" width="1785" height="1203" loading="lazy">
  </div>
  <img class="ds-mac-base" src="devices/mac-silver-base.webp" alt="" width="2097" height="72" loading="lazy">
</div></div>
```

`--screen` is the colour at the top of the site. It fills the strip on both sides of the camera.

## 5. Header of the site

- `--ds-header`: the height of everything above the showcase, so that the shelf and its index fit in the first window. `check.mjs` says how much is missing.
- `--ds-sticky`: the height of a header that stays on screen. Fields rest under it.
- No parent of the fields may have `overflow: hidden`, `auto` or `scroll`: it cancels `position: sticky`. Use `overflow: clip`.

From 64rem of width up, the fields cover each other. On a phone or a tablet they follow one another.

## 6. React and Next.js

Leave `data-device-showcase` out and mount the element. `mount` returns the function that takes everything back, so it is safe in Strict Mode.

```tsx
"use client";

import { useEffect, useRef, type ReactNode } from "react";
import "./showcase.js";

declare const DeviceShowcase: { mount(root: HTMLElement): () => void };

export function Showcase({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => DeviceShowcase.mount(root.current!), []);
  return <div ref={root} className="ds">{children}</div>;
}
```

Import `showcase.css` from the page and pass the sections as `children`, so they stay on the server. If the list of products changes while the page is open, give `<Showcase>` a new `key`: the copies on the shelf belong to the script, not to React.

## 7. Other objects

The line does not care what stands on it. A book, a box or a tablet takes the place of any phone, on the shelf and in a field:

```html
<div class="ds-stand" data-place="front"><img class="ds-object" style="--size: 80%" src="img/book.webp" alt="" width="1200" height="1600" loading="lazy"></div>
```

- `--size` is its height next to a phone in the same place, so objects keep their real proportion to each other.
- The picture has a transparent background and is cut at the ground: its lowest pixel is what touches the line.
- It is photographed or rendered from the height of the ground, like the devices. Seen from above, it slides off the line.
- It is the real cover or the real thing, never a stand-in.
