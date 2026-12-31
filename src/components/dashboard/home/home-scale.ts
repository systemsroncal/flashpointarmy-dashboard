/**
 * The Figma frame has a 1534px content width. `--u` is one Figma pixel, scaled to the
 * available width by a container query so proportions hold on smaller laptops.
 */
export const HOME_SCALE_SX = {
  "--u": { xs: "0.9px", lg: "clamp(0.7px, calc(100cqw / 1534), 1px)" },
} as const;

/** Figma length. */
export const u = (n: number) => `calc(${n} * var(--u))`;

/** Figma font size with a legibility floor. */
export const f = (n: number, min = 11) => `max(${min}px, calc(${n} * var(--u)))`;

export const FONT = {
  inter: "var(--font-home-inter, var(--font-barlow)), system-ui, sans-serif",
  poppins: "var(--font-home-poppins, var(--font-barlow)), system-ui, sans-serif",
  roboto: "var(--font-home-roboto, var(--font-barlow)), system-ui, sans-serif",
  serif: "var(--font-home-serif), Georgia, serif",
} as const;
