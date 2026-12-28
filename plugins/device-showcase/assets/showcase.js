/*
 * device-showcase: the part CSS cannot do. No dependency and no build step.
 *
 *   <script src="showcase.js" defer></script>
 *
 * mounts every [data-device-showcase]. In a framework, leave that attribute out,
 * import this file for its side effect and mount the element yourself:
 *
 *   const unmount = DeviceShowcase.mount(element);
 *
 * Without this script the page is complete, with a shelf that stands still.
 */
(() => {
  "use strict";

  /** A press that travels less than this, in pixels, is a click on a device. */
  const CLICK_SLOP = 6;

  /** The far lane follows the hand more slowly than the near one. */
  const FOLLOW = { near: 1, far: 0.55 };

  /** The fastest throw, in pixels per millisecond. */
  const TOP_SPEED = 4;

  /** A lane waits before its first lap, so the hand moves it far from there and can pull it back. */
  const LAPS = 100;

  /** The row reaches this many windows, so it still covers one after the parallax. */
  const REACH = 1.25;

  /**
   * The endless shelf. CSS moves each lane by the width of one group and starts
   * again. This measures the group and adds the copies that hide the seam, the
   * pause button, dragging in either direction, and rest while off screen. With
   * reduced motion there is no animation, so there is nothing to control.
   */
  function mountShelf(shelf, toggle, signal) {
    const depths = [...shelf.querySelectorAll(".ds-depth")];
    const hold = { paused: false, away: false, dragging: false };
    const drag = { id: 0, x: 0, travel: 0, speed: 0, time: 0 };
    let settle = 0;

    function fill() {
      for (const depth of depths) {
        const lane = depth.querySelector(".ds-lane");
        const group = lane.querySelector(".ds-group:not([data-copy])");
        const width = group.getBoundingClientRect().width;
        if (!width) continue;
        const copy = () => {
          const clone = group.cloneNode(true);
          clone.dataset.copy = "";
          return clone;
        };
        // The row starts at --first, so these reach back to the left edge of the window.
        const first = parseFloat(getComputedStyle(depth).marginInlineStart);
        const before = Math.max(1, Math.ceil(first / width));
        const place = () => [...lane.children].indexOf(group);
        while (place() < before) group.before(copy());
        const needed = place() + 1 + Math.ceil((shelf.clientWidth * REACH) / width);
        while (lane.children.length < needed) lane.append(copy());
        depth.style.setProperty("--before", place());
        depth.style.setProperty("--items", group.children.length);
        depth.style.setProperty("--lap", `${width}px`);
      }
      shelf.dataset.endless = "";
    }

    /** The running animation of each lane, with what turns pixels into time. */
    function lanes() {
      return depths.flatMap((depth) => {
        const lane = depth.querySelector(".ds-lane");
        const animation = lane.getAnimations().find((entry) => entry.animationName === "ds-drift");
        if (!animation) return [];
        const { duration } = animation.effect.getComputedTiming();
        const distance = lane.firstElementChild.getBoundingClientRect().width;
        return [{ animation, duration, rate: (FOLLOW[depth.dataset.depth] * duration) / distance }];
      });
    }

    function apply() {
      const still = hold.paused || hold.away || hold.dragging;
      for (const { animation } of lanes()) {
        if (still) animation.pause();
        else animation.play();
      }
    }

    /** Moves every lane by a distance in pixels. The row wraps by itself. */
    function push(pixels) {
      for (const { animation, duration, rate } of lanes()) {
        const time = Number(animation.currentTime) - pixels * rate;
        animation.currentTime = LAPS * duration + (time % duration);
      }
    }

    function onPointerDown(event) {
      if (event.button !== 0 || hold.dragging || lanes().length === 0) return;
      cancelAnimationFrame(settle);
      for (const { animation } of lanes()) animation.updatePlaybackRate(1);
      Object.assign(drag, { id: event.pointerId, x: event.clientX, travel: 0, speed: 0, time: event.timeStamp });
      hold.dragging = true;
      apply();
    }

    function onPointerMove(event) {
      if (!hold.dragging || event.pointerId !== drag.id) return;
      // Released outside the window, where nobody could tell.
      if (event.buttons === 0) return onPointerEnd(event);
      const step = event.clientX - drag.x;
      drag.travel += Math.abs(step);
      drag.speed = Math.min(Math.max(step / Math.max(event.timeStamp - drag.time, 1), -TOP_SPEED), TOP_SPEED);
      drag.x = event.clientX;
      drag.time = event.timeStamp;
      // The pointer is captured only once it is a drag, so a click still lands.
      if (drag.travel > CLICK_SLOP) shelf.setPointerCapture(event.pointerId);
      push(step);
    }

    function onPointerEnd(event) {
      if (!hold.dragging || event.pointerId !== drag.id) return;
      hold.dragging = false;
      apply();
      const rested = event.timeStamp - drag.time > 80;
      if (hold.paused || rested || drag.speed === 0 || event.type !== "pointerup") return;

      // The throw: it starts at the speed of the hand and settles to the usual pace.
      const start = performance.now();
      const thrown = lanes().map(({ animation, rate }) => ({ animation, extra: -drag.speed * rate - 1 }));
      const tick = (now) => {
        const left = Math.exp(-(now - start) / 420);
        for (const { animation, extra } of thrown) animation.updatePlaybackRate(left > 0.01 ? 1 + extra * left : 1);
        if (left > 0.01) settle = requestAnimationFrame(tick);
      };
      settle = requestAnimationFrame(tick);
    }

    // A sideways wheel or trackpad gesture moves the shelf, not the page.
    function onWheel(event) {
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY) || lanes().length === 0) return;
      event.preventDefault();
      push(-event.deltaX);
    }

    function onClick(event) {
      if (drag.travel <= CLICK_SLOP) return;
      event.preventDefault();
      event.stopPropagation();
    }

    fill();
    matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", apply, { signal });
    shelf.addEventListener("pointerdown", onPointerDown, { signal });
    shelf.addEventListener("pointermove", onPointerMove, { signal });
    // The hand may leave the shelf before it lets go.
    window.addEventListener("pointerup", onPointerEnd, { signal });
    window.addEventListener("pointercancel", onPointerEnd, { signal });
    // The browser would drag the link or the picture away instead.
    shelf.addEventListener("dragstart", (event) => event.preventDefault(), { signal });
    shelf.addEventListener("wheel", onWheel, { passive: false, signal });
    shelf.addEventListener("click", onClick, { capture: true, signal });

    toggle.addEventListener(
      "click",
      () => {
        hold.paused = !hold.paused;
        toggle.toggleAttribute("data-paused", hold.paused);
        toggle.textContent = hold.paused ? toggle.dataset.play : toggle.dataset.pause;
        apply();
      },
      { signal },
    );
    toggle.hidden = false;

    const size = new ResizeObserver(fill);
    size.observe(shelf);
    const view = new IntersectionObserver(([entry]) => {
      hold.away = !entry.isIntersecting;
      apply();
    });
    view.observe(shelf);

    signal.addEventListener("abort", () => {
      cancelAnimationFrame(settle);
      size.disconnect();
      view.disconnect();
      for (const copy of shelf.querySelectorAll("[data-copy]")) copy.remove();
      delete shelf.dataset.endless;
      toggle.hidden = true;
      toggle.removeAttribute("data-paused");
      toggle.textContent = toggle.dataset.pause;
    });
  }

  /** Measures each name in ems, so the one behind the devices is as wide as its field. */
  function fitNames(root) {
    const probe = document.createElement("p");
    probe.className = "ds-word";
    probe.style.cssText =
      "display: block; visibility: hidden; inline-size: max-content; font-size: 100px; translate: none; animation: none";
    root.append(probe);
    for (const field of root.querySelectorAll(".ds-field")) {
      probe.textContent = field.querySelector(".ds-name").textContent.trim();
      field.style.setProperty("--name-width", (probe.getBoundingClientRect().width / 100).toFixed(3));
    }
    probe.remove();
  }

  /**
   * A field stays in place while the next one slides over it, so a control can be
   * on screen and still be covered. When the keyboard reaches a covered control,
   * the page goes to its field.
   */
  function uncoverFocus(event) {
    const target = event.target;
    const field = target.closest(".ds-field");
    if (!field || !target.matches(":focus-visible")) return;
    requestAnimationFrame(() => {
      const box = target.getBoundingClientRect();
      const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      if (!top || !(target.contains(top) || top.contains(target))) {
        field.scrollIntoView({ block: "start", behavior: "instant" });
      }
    });
  }

  const mounted = new WeakMap();

  /** Starts one showcase. Returns the function that takes everything back. */
  function mount(root) {
    if (mounted.has(root)) return mounted.get(root);
    const controller = new AbortController();
    const { signal } = controller;
    const shelf = root.querySelector(".ds-shelf");
    const toggle = root.querySelector(".ds-toggle");
    // Motion that nobody can stop is not an option, so without the button the shelf stands still.
    if (shelf && toggle) mountShelf(shelf, toggle, signal);
    else if (shelf) console.error("device-showcase: the shelf needs a .ds-toggle button to move.");
    fitNames(root);
    document.fonts.ready.then(() => {
      if (!signal.aborted) fitNames(root);
    });
    root.addEventListener("focusin", uncoverFocus, { signal });

    const unmount = () => {
      controller.abort();
      mounted.delete(root);
    };
    mounted.set(root, unmount);
    return unmount;
  }

  globalThis.DeviceShowcase = { mount };

  if (typeof document === "undefined") return;
  const start = () => document.querySelectorAll("[data-device-showcase]").forEach(mount);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
