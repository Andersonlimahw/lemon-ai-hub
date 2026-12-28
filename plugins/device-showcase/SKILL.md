---
name: "device-showcase"
description: "Builds a product page around real devices: an endless shelf of iPhones and MacBooks, then one full field of colour per product, with parallax, fields that slide over each other and a laptop that opens and scrolls its site. Ships the devices, CSS, script, capture, checks and film. Use for an apps page, portfolio, product showcase or device mockups. Também: vitrine de apps, página de aplicativos, portfólio, mockup de iPhone ou MacBook, parallax, rolagem infinita."
---

# Device showcase

A page where the products do the talking. At the top, a shelf of devices goes by at two speeds and never ends. Below, each product has the whole window to itself, on its own colour, standing on one thick line.

Open `examples/index.html` before anything else. It is the target: four invented products, made with the steps below.

`<skill>` is the folder of this file. Run the Node scripts **from the project**, because they use its Playwright.

## What you need first

- The products: name, one sentence each, address, and whether each is an app (iPhone) or a site (MacBook).
- A way to reach the real screens: a running app, a simulator, a public address or files from the owner.
- The site that receives the page: its fonts, its background, the height of its header and whether that header stays on screen.

If the screens do not exist, stop and ask for them. A drawn interface inside a real device tells people the product looks like that.

## Steps

1. **Decide the direction.** Read [references/art-direction.md](references/art-direction.md). Give each product a colour from its own brand and choose three screens for each app. The host site keeps its type, its background and its line.

2. **Take the screens.**
   ```bash
   node <skill>/scripts/capture.mjs https://site.example rowcrop.png               # tall page for the MacBook
   node <skill>/scripts/capture.mjs https://app.example/today front.png --phone    # one screen for the iPhone
   ```
   A native app gives its own screenshots: 1320 x 2868 px, from a 6.9-inch simulator. Look at every screen before you use it. Real names, faces, e-mails and numbers do not go on a public page.

3. **Put them in the devices.**
   ```bash
   python3 <skill>/scripts/compose.py app saltline front.png left.png right.png --finish silver --out public/showcase
   cwebp -q 84 -resize 1400 0 rowcrop.png -o public/showcase/rowcrop.webp
   ```
   Finishes: `black`, `silver`, `glacier`, `burgundy`. The MacBook needs no mounting: the page goes behind its lid in CSS. Copy `mac-<finish>-lid.webp` and `mac-<finish>-base.webp` from `assets/devices`, in `silver` or `space-black`.

4. **Write the page.** Copy `assets/showcase.css` and `assets/showcase.js` into the project and follow [references/markup.md](references/markup.md), which also covers React, headers and the theme. Change the theme variables, not the geometry.

5. **Check it, then look at it.**
   ```bash
   node <skill>/scripts/check.mjs http://localhost:3000/apps --out showcase-check
   node <skill>/scripts/check.mjs http://localhost:3000/apps --out showcase-check-webkit --browser webkit
   ```
   Fix every `FAIL`. Then open `desktop.png` and `phone.png` and compare them with the example. A pass says the page works. Only looking says whether the right screen is on the right device, and whether anybody would want to scroll.

6. **Film it, if somebody will share it.**
   ```bash
   node <skill>/scripts/film.mjs http://localhost:3000/apps showcase.mp4 --zoom 1.25
   ```

## What makes it work

- **One line, one ground.** Every device stands on the same thick line, at every size. A floating device breaks the page.
- **One colour for each field, full width.** No cards, no gradients, no shadows drawn in CSS. The renders bring their own light.
- **One name, one sentence, one action.** The name is large under the line, and again behind the devices, one tone away from the field.
- **The front screen explains the product alone.** The side ones differ from it in colour, or the three become one dark mass.
- **Scrolling moves the scene.** Nothing in a field starts by itself or waits for a script. The shelf does start by itself, so it has a pause button.
- **Without motion, the page is complete.** Reduced motion and older browsers get the same devices, in their final place.

## When it is the wrong tool

- One product: use a single field and leave the shelf out.
- More than about eight products: show the best ones here and link to a list. Each field takes a whole window.
- Products without a screen, such as books, courses or services: the shelf, the line and the fields still work, with the real object in place of the device. See "Other objects" in [references/markup.md](references/markup.md).

## More

- [references/art-direction.md](references/art-direction.md): colour, screens, words, and what already failed.
- [references/markup.md](references/markup.md): HTML, theme, header, React, other objects.
- [references/devices.md](references/devices.md): dimensions, a new finish or angle, and the limits of the renders.
