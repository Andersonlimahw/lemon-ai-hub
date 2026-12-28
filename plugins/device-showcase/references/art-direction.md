# Art direction

## The idea

A shelf in a shop. Things stand on it, on the ground, at their real relative size, and you walk along it. That is why everything touches one line, why nothing floats and why the devices are photographed from the height of the ground.

## Colour

- Each field takes one saturated colour from the brand of its product: the icon, the main button, the first screen. Not a pastel of it.
- Two neighbours must be told apart at a glance. If two brands are both blue, change the order of the products before you change a colour.
- `data-ink` picks the ink: `dark` or `light`, whichever reaches 4.5:1. `check.mjs` measures it.
- The host site stays in the background, the type and the line. Its accent colour is for its own links, never for a field.
- A dark product goes on its bright brand colour. A dark screen on a dark field loses its edge.

## Screens

Choose three for each app:

| Place | What it shows |
|---|---|
| front | The one screen that explains the product without its name |
| left | Another moment, usually a list, in another background colour |
| right | A third moment, usually a result or a detail |

- Take them from the real product, at the same time of day, with believable content.
- Replace people with the demonstration data of the app. Use initials where a face was.
- Leave out debug banners, empty states, cookie bars and half-loaded pictures.
- The camera of the phone is drawn by `compose.py`. Give it a screen without one.
- For a site, keep the sections that look good at a third of their size. `capture.mjs --keep 0,2,4` picks them, and three or four windows of page are enough.

## Words

- The name, one sentence of up to about 14 words, one action. The sentence says what the person gets, in the words the product already uses.
- The action names the place it leads to: "Visit Rowcrop", "Get Saltline on the App Store". Not "Learn more".
- No numbers, awards or quotes that the owner has not confirmed.
- The title of the page speaks about the products together. The two groups are called what they are: "Apps", "Websites".

## Motion

| Moment | What moves |
|---|---|
| The shelf | Two lanes drift at different speeds. A hand can throw them either way |
| Leaving the shelf | The near lane slides further than the far one |
| A field comes in | The front phone rises from behind the line, then the side ones, then they part |
| A MacBook field | The lid opens, the display wakes up, the site scrolls while the field stays |
| The next field | It slides over the last one, line first, and the last one recedes more slowly |

All of it follows the scroll, forwards and backwards, except the drift.

## What already failed

This layout is the second one. The first was rejected, and each cause is worth a look before you change something:

- **Devices set inside the letters of the name.** Clever at one width, unreadable at every other.
- **Every product on the dark background of the site.** Six dark screens became one stain.
- **Flat mock-ups with a drawn bezel.** People see at once that the phone is not a phone.
- **Devices in a grid of cards.** The page turned into a list of features.
- **A row that ends.** With two or three products, a wide window shows the gap within seconds.
- **Reveals that wait for a script.** Somebody who scrolls fast sees empty fields.
