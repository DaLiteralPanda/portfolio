/** Shared pointer state in hero-local NDC. Read directly in render loops: no smoothing, so objects track tightly. */
/** `presses` counts presses inside the hero, so a click shorter than a frame is never missed. */
export const pointer = { x: 0, y: 0, inside: false, down: false, presses: 0 }

/** Scroll progress through the (tall) hero, 0 at top, 1 when the hero has scrolled away. */
export const heroScroll = { progress: 0 }
