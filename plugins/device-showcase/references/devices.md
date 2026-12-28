# Devices

## What ships

| Device | Finishes | Files in `assets/devices` |
|---|---|---|
| iPhone 18 Pro Max, 78.0 x 163.4 x 8.75 mm, 1320 x 2868 px | black, silver, glacier, burgundy | `phone-<finish>-front`, `-left`, `-right` and one outline for each view |
| MacBook Pro 16 (2026), 355.5 x 244.2 x 16 mm, 3472 x 2266 px | silver, space-black | `mac-<finish>-lid`, `-base` |

They are renders made for this skill from the published dimensions. They are not pictures from Apple, and iPhone, MacBook and the shapes of both belong to Apple. Before a page uses them for advertising, read Apple's current marketing guidelines: they ask for the real screen of the product, among other things.

## The camera

It looks straight ahead from the height of the ground. That is the whole trick: whatever touches the ground touches one straight line, at any rotation, and the page draws that line in CSS. A new object needs the same camera.

`left` shows the phone turned 27 degrees to one side, `right` to the other. The three views share one frame, so they swap without moving.

## A new render

Needs Blender 4.2 or later. A phone takes a few minutes on a recent GPU.

```bash
blender -b --factory-startup --python <skill>/scripts/devices.py -- phone glacier --out renders
blender -b --factory-startup --python <skill>/scripts/devices.py -- mac silver --out renders
```

- Another colour: add it to `FINISHES`, as linear RGB.
- Another angle: change `VIEWS`. The outline of the display comes out with the picture.
- Another model: change `PHONE` or `MAC`, from the specifications of the maker.

`compose.py app` takes the new phones with `--devices renders`. For a MacBook, `compose.py mac silver --renders renders --out DIR` cuts the window in the lid and prints the measures that go in `showcase.css`.

Try `--samples 16 --scale 0.4` first: it shows a wrong shape in seconds.

## Limits

- The phone has no reflections of the page around it. A trace of the studio stays on the glass of a turned one, and nothing on the front one, so its screen keeps its colours.
- The lid turns in CSS as a flat picture. At rest it matches the render. Nearly closed, it has no thickness.
- The keyboard of the MacBook is never seen: the camera is on the ground.
