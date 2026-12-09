// Read darkness from the composer surface rather than the system color scheme.
const dark = "clamp(0, (0.6 - l) * 8, 1)";

export const winterPalette = `
  --winter-accent-tint: oklch(from var(--winter-accent) 0.84 min(c, 0.07) h);
  --winter-frost-core: oklch(from var(--winter-surface)
    clamp(0.35, l - 0.32 + ${dark} * (0.32 + (0.95 - l) * 0.88), 0.95)
    calc(0.09 - ${dark} * 0.066) calc(236 + ${dark} * 18));
  --winter-snow-core: oklch(from var(--winter-surface)
    clamp(0.4, l - 0.24 + ${dark} * (1.196 - 0.96 * l), 0.98)
    calc(0.078 - ${dark} * 0.063) calc(238 + ${dark} * 10));
  --winter-cap-core: oklch(from var(--winter-surface)
    clamp(0.4, l - 0.125 + ${dark} * (1.081 - 0.96 * l), 0.98)
    calc(0.058 - ${dark} * 0.043) calc(252 - ${dark} * 4));
  --winter-frost-ink: color-mix(in oklab, var(--winter-frost-core) 86%, var(--winter-accent-tint));
  --winter-snow-ink: color-mix(in oklab, var(--winter-snow-core) 94%, var(--winter-accent-tint));
  --winter-cap-ink: color-mix(in oklab, var(--winter-cap-core) 94%, var(--winter-accent-tint));
  --winter-frost-sheen: oklch(from var(--winter-frost-ink) calc(l + 0.035) calc(c * 0.7) calc(h + 48));
  --winter-frost-edge: oklch(from color-mix(in oklab,
    oklch(from var(--winter-surface) 0.75 0.071 251 / calc(1 - ${dark})) 86%,
    color-mix(in oklab, var(--winter-frost-ink) 84%, var(--winter-foreground))) l c h / 1);
  --winter-mist: oklch(from var(--winter-surface) 0 0 0 / calc(0.205 + ${dark} * 0.085));
  --winter-mist-edge: oklch(from var(--winter-surface) 0 0 0 / calc(0.06 + ${dark} * 0.04));
  --winter-edge-mask: oklch(from var(--winter-surface) 0 0 0 / calc(0.11 + ${dark} * 0.09));
  --winter-right-glint: oklch(from var(--winter-surface) 0.9 0.04 245 / calc(${dark} * 0.28));
  /* The blue tint drops out on dark surfaces. Restore alpha after mixing to keep the original shading. */
  --winter-crack-ink: oklch(from color-mix(in oklab,
    oklch(from var(--winter-surface) 0.40 0.18 247 / calc(1 - ${dark})) 86%, var(--winter-frost-ink)) l c h / 1);
  --winter-crack-sheen: oklch(from color-mix(in oklab,
    oklch(from var(--winter-surface) 0.62 0.20 247 / calc(1 - ${dark})) 70%, var(--winter-frost-sheen)) l c h / 1);
  --winter-corner-highlight: oklch(from color-mix(in oklab,
    oklch(from var(--winter-surface) 0.70 0.115 245 / calc(1 - ${dark})) 76%, var(--winter-cap-ink)) l c h / 1);
`;

const cap = 12;
const capInset = "calc(var(--winter-cap-inset, 16px) - 2px)";
const focusOpacity = "--paseo-frost-focus-opacity";
export const snowcapAnimation = "paseo-frost-and-snow-dust-accumulate";
export const initialSnowcapScale = 1.5 / cap;
export const thinSnowcap = { transform: `scaleY(${initialSnowcapScale})`, opacity: 0.46 };

function ink(name: string, opacity: number): string {
  return `color-mix(in oklab, var(--winter-${name}) ${opacity}%, transparent)`;
}

function capGradient(color: string): string {
  const solid = `calc(${capInset} + 4px)`;
  return `linear-gradient(90deg, transparent ${capInset}, ${color} ${solid}, ${color} calc(100% - ${solid}), transparent calc(100% - ${capInset}))`;
}

export function winterFinish(input: {
  rim: string;
  capSurface: string;
  snowcap: string;
  upperRightCrystals: string;
  lowerLeftCrystals: string;
  rightEdgeEtch: string;
}): string {
  const { rim, capSurface, snowcap, upperRightCrystals, lowerLeftCrystals, rightEdgeEtch } = input;

  return `
@property ${focusOpacity} {
  syntax: "<number>";
  inherits: false;
  initial-value: 1;
}

@media (forced-colors: none) {
  ${rim}::before,
  ${capSurface}::before {
    ${focusOpacity}: 1;
  }

  ${rim}::before {
    content: "";
    position: absolute;
    inset: -1px;
    border-radius: inherit;
    pointer-events: none;
    opacity: var(${focusOpacity});
    box-shadow: inset 0 0 0 1px ${ink("corner-highlight", 42)};
    background-image:
      radial-gradient(ellipse 52px 44px at 100% 1px, var(--winter-right-glint), transparent),
      radial-gradient(ellipse 42px 18px at calc(100% - 24px) 13px, ${ink("corner-highlight", 80)}, ${ink("corner-highlight", 32)} 38%, transparent 72%),
      radial-gradient(ellipse 36px 17px at 22px calc(100% - 15px), ${ink("corner-highlight", 74)}, ${ink("corner-highlight", 28)} 38%, transparent 72%),
      radial-gradient(ellipse 190px 84px at 100% 0, ${ink("crack-sheen", 82)}, ${ink("crack-ink", 74)} 36%, ${ink("crack-ink", 32)} 76%, transparent),
      radial-gradient(ellipse 150px 88px at 0 100%, ${ink("crack-sheen", 80)}, ${ink("crack-ink", 72)} 36%, ${ink("crack-ink", 30)} 76%, transparent);
    mask-image:
      url("${upperRightCrystals}"),
      url("${rightEdgeEtch}"),
      radial-gradient(ellipse 16px 96px at 100% 0, var(--winter-edge-mask), transparent),
      radial-gradient(ellipse 132px 46px at 100% 0, var(--winter-mist), var(--winter-mist-edge) 42%, transparent),
      url("${lowerLeftCrystals}"),
      radial-gradient(ellipse 12px 78px at 0 100%, var(--winter-edge-mask), transparent),
      radial-gradient(ellipse 108px 50px at 0 100%, var(--winter-mist), var(--winter-mist-edge) 42%, transparent);
    mask-repeat: no-repeat;
    mask-mode: alpha;
    mask-size: min(164px, 44%) 61px, min(96px, 29%) 78px, 100% 100%, 100% 100%, min(111px, 38%) 58px, 100% 100%, 100% 100%;
    mask-position: right top, right top, center, center, left bottom, center, center;
  }

  ${rim}:focus-within::before,
  ${capSurface}:focus-within::before {
    ${focusOpacity}: 0.86;
  }

  /* The cap scales around its bottom edge, with a fixed-resolution mask. */
  ${capSurface}::before {
    --winter-cap-taper: min(34px, 10%);
    content: "";
    position: absolute;
    inset: -${cap}px 0 auto;
    height: ${cap}px;
    pointer-events: none;
    transform-origin: center bottom;
    transform: scaleY(1);
    opacity: var(${focusOpacity});
    clip-path: polygon(
      0 ${cap}px,
      ${capInset} ${cap}px,
      calc(${capInset} + 0.16 * var(--winter-cap-taper)) ${cap - 1.6}px,
      calc(${capInset} + 0.4 * var(--winter-cap-taper)) ${cap - 3.6}px,
      calc(${capInset} + 0.68 * var(--winter-cap-taper)) ${cap - 5.7}px,
      calc(${capInset} + var(--winter-cap-taper)) ${cap - 7.8}px,
      calc(100% - ${capInset} - var(--winter-cap-taper)) ${cap - 7.8}px,
      calc(100% - ${capInset} - 0.68 * var(--winter-cap-taper)) ${cap - 5.7}px,
      calc(100% - ${capInset} - 0.4 * var(--winter-cap-taper)) ${cap - 3.6}px,
      calc(100% - ${capInset} - 0.16 * var(--winter-cap-taper)) ${cap - 1.6}px,
      calc(100% - ${capInset}) ${cap}px,
      100% 100%,
      0 100%
    );
    background-image: ${capGradient(ink("frost-edge", 70))}, ${capGradient(ink("cap-ink", 96))};
    background-size: 100% 2px, 100% 100%;
    background-position: center bottom, center;
    background-repeat: no-repeat;
    mask-image: url("${snowcap}"), url("${snowcap}");
    mask-size: 283px ${cap}px, 211px 10px;
    mask-position: -61px bottom, -137px bottom;
    mask-repeat: repeat-x;
    mask-mode: alpha;
  }
}

/* Paseo's composer uses 26px corners in compact layouts and on primary-touch devices. */
@media (width < 600px), (pointer: coarse) {
  ${capSurface}::before {
    --winter-cap-inset: 26px;
  }
}

@media (forced-colors: none) and (prefers-reduced-motion: no-preference) {
  ${rim}::before,
  ${capSurface}::before {
    transition: ${focusOpacity} 150ms ease-in-out;
  }

  @starting-style {
    ${rim}:focus-within::before,
    ${capSurface}:focus-within::before {
      ${focusOpacity}: 1;
    }
  }

  ${capSurface}::before {
    animation: ${snowcapAnimation} 30s linear both;
  }

  @keyframes ${snowcapAnimation} {
    from {
      transform: ${thinSnowcap.transform};
      opacity: 0;
      animation-timing-function: ease-in-out;
    }
    15% { transform: scaleY(${2.2 / cap}); opacity: calc(var(${focusOpacity}) * 0.84); }
    36% { transform: scaleY(${4.3 / cap}); opacity: var(${focusOpacity}); }
    to { transform: scaleY(1); opacity: var(${focusOpacity}); }
  }
}
`;
}
