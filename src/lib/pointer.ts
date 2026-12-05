/** Shared pointer state in hero-local NDC. Read directly in render loops: no smoothing, so objects track tightly. */
/** `presses` counts presses inside the hero, so a click shorter than a frame is never missed. */
export const pointer = { x: 0, y: 0, inside: false, down: false, presses: 0 }

/** Scroll progress through the (tall) hero, 0 at top, 1 when the hero has scrolled away. */
export const heroScroll = { progress: 0 }

/** Phones: how fast the beach→dive handoff catches up with the scroll (1/s; ~90% in 0.3 s), so a quick flick
 * still plays the transition instead of jumping. Used by Hero.tsx and Dive.tsx. */
export const HANDOFF_EASE = 8
