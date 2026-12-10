import { distantSnow, lowerLeftCrystals, nearSnow, rightEdgeEtch, snowcap, upperRightCrystals } from "./textures";
import { winterFinish, winterPalette } from "./winter-finish";

export const composerRoot = '[data-testid="message-input-root"]';
export const releaseAttribute = "data-paseo-frost-release";
export const snowDriftAnimation = "paseo-frost-and-snow-dust-drift";
const inlineRoot = `:where(${composerRoot}:not(:has([data-testid="composer-fullscreen"])))`;
// EditingTextInput adds one web wrapper compared with read-only composer text.
const editorPath = `* > * > * > [data-composer-input]`;
const readOnlyPath = `* > * > [data-testid="composer-readonly-content"]`;
const composerBody = `${inlineRoot} :has(> * > ${editorPath}, > * > ${readOnlyPath})`;
// The editor stays mounted. Its adjacent overlay wrapper gains a child only
// while Paseo shows the dictation or realtime voice controls.
const voiceBar = "+ :last-child:not(:empty)";
export const activeVoiceOverlay = `${composerBody} ${voiceBar}`;
const rimParent = `${composerBody}:not(:has(${voiceBar}))`;
export const rim = `${rimParent} > :has(> ${editorPath}, > ${readOnlyPath})`;

export const composerFrost = `
${rimParent} {
  --winter-foreground: var(--colors-foreground, #1a1a1e);
  --winter-surface: var(--colors-surface1, #fafafa);
  --winter-accent: var(--colors-accent, #7a9ac4);
  ${winterPalette}
}

${winterFinish({ rim, capSurface: rimParent, snowcap, upperRightCrystals, lowerLeftCrystals, rightEdgeEtch })}

@media (prefers-reduced-motion: no-preference) and (forced-colors: none) {
  [${releaseAttribute}] {
    position: fixed;
    z-index: 10;
    overflow: hidden;
    pointer-events: none;
  }

  [${releaseAttribute}] > div {
    position: absolute;
    top: 0;
    background: currentColor;
    mask-image: radial-gradient(ellipse at 50% 72%, black 47%, transparent 73%), url("${snowcap}");
    mask-position: center, var(--release-texture-offset) bottom;
    mask-size: 100% 100%, 80px 100%;
    mask-repeat: no-repeat, repeat-x;
    mask-composite: intersect;
    pointer-events: none;
  }

  ${rim}::after,
  ${rimParent}::after {
    content: "";
    position: absolute;
    inset-inline: 8px;
    bottom: calc(100% - 1px);
    height: clamp(42px, 11svh, 82px);
    background-color: var(--winter-snow-ink);
    mask-image: linear-gradient(transparent, black 9px, black calc(100% - 6px), transparent), var(--snow-pattern);
    mask-size: 100% 100%, var(--snow-tile-width) var(--snow-tile-height);
    mask-position: center, 50% var(--snow-offset);
    mask-repeat: no-repeat, repeat;
    mask-composite: intersect;
    pointer-events: none;
    opacity: var(--snow-opacity);
    animation: ${snowDriftAnimation} var(--snow-duration) steps(var(--snow-half-steps)) var(--snow-delay) infinite;
  }

  ${rimParent}::after {
    --snow-pattern: url("${distantSnow}");
    --snow-tile-width: 299px;
    --snow-tile-height: 103px;
    --snow-offset: 14px;
    --snow-duration: 30s;
    --snow-half-steps: 300;
    --snow-delay: -5s;
    --snow-drift: -12px;
    --snow-opacity: 0.66;
  }

  ${rim}::after {
    --snow-pattern: url("${nearSnow}");
    --snow-tile-width: 379px;
    --snow-tile-height: 137px;
    --snow-offset: 31px;
    --snow-duration: 22s;
    --snow-half-steps: 220;
    --snow-delay: -2.4s;
    --snow-drift: 15px;
    --snow-opacity: 0.93;
  }

  /* The fade stays fixed at the edges while each pattern moves down one full tile. */
  @keyframes ${snowDriftAnimation} {
    from { mask-position: center, 50% var(--snow-offset); }
    50% { mask-position: center, calc(50% + var(--snow-drift)) calc(var(--snow-offset) + var(--snow-tile-height) / 2); }
    to { mask-position: center, 50% calc(var(--snow-offset) + var(--snow-tile-height)); }
  }
}
`;
