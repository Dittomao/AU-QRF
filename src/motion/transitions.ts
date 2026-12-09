import type { Transition } from 'motion/react';

/** Architectural expo-out easing — fast departure, crisp zero-wobble settle */
export const EASE_ARCHITECTURAL: [number, number, number, number] = [0.22, 1, 0.36, 1];

/** Snappy page cross-transition (never sluggish or floaty) */
export const PAGE_TRANSITION: Transition = {
  duration: 0.2,
  ease: EASE_ARCHITECTURAL,
};

/** Tight, crisp content swap inside cards, tabs, and trackers */
export const PANEL_TRANSITION: Transition = {
  duration: 0.17,
  ease: EASE_ARCHITECTURAL,
};

/** Physically damped spring for shared-element sliding tab indicators (zero bounce) */
export const TAB_INDICATOR_SPRING: Transition = {
  type: 'spring',
  stiffness: 520,
  damping: 38,
  mass: 0.72,
};

/** Crisp modal dialog reveal */
export const MODAL_TRANSITION: Transition = {
  duration: 0.18,
  ease: EASE_ARCHITECTURAL,
};

/** Fast, confident above-the-fold editorial entrance */
export const HERO_ITEM_TRANSITION = (delay = 0): Transition => ({
  duration: 0.24,
  delay,
  ease: EASE_ARCHITECTURAL,
});
