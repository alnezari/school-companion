import type { Transition } from "motion/react";

/** Taym's Smooth motion language. All durations are in seconds. */
export const DUR = { fast: 0.12, base: 0.23, slow: 0.32 };
export const EASE_OUT = [0.165, 0.84, 0.44, 1] as const;
export const EASE_MOVE = [0.645, 0.045, 0.355, 1] as const;
export const SMOOTH = {
  duration: DUR.base,
  ease: EASE_OUT,
} satisfies Transition;
export const QUICK = {
  duration: DUR.fast,
  ease: EASE_OUT,
} satisfies Transition;
export const SPRING = {
  spatial: {
    type: "spring",
    stiffness: 400,
    damping: 40,
    mass: 1,
  } as Transition,
  gentle: {
    type: "spring",
    stiffness: 330,
    damping: 35,
    mass: 1,
  } as Transition,
  follow: {
    type: "spring",
    stiffness: 620,
    damping: 48,
    mass: 1,
  } as Transition,
  bouncy: {
    type: "spring",
    stiffness: 360,
    damping: 26,
    mass: 1,
  } as Transition,
  effect: {
    type: "spring",
    stiffness: 400,
    damping: 42,
    mass: 1,
  } as Transition,
  hero: { type: "spring", stiffness: 220, damping: 28, mass: 1 } as Transition,
};
export const TAP = { scale: 0.98 };
/** Subtle entrances; bounded stagger so the last card never waits for the list. */
export const enter = (i = 0) => ({
  initial: { opacity: 0, y: 6 },
  animate: { opacity: 1, y: 0 },
  transition: { ...SMOOTH, delay: Math.min(i, 3) * 0.02 } as Transition,
});
