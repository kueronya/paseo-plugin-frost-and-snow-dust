import { Platform } from "react-native";
import { composerFrost, composerRoot, releaseAttribute, rim } from "./stylesheet";
import { initialSnowcapScale, snowcapAnimation, thinSnowcap } from "./winter-finish";

const STYLE_ID = "paseo-plugin-frost-and-snow-dust";
const STYLE_STATE = Symbol.for(STYLE_ID);

// Only the web entry needs this small subset of the DOM API.
interface WebStyle {
  id: string;
  textContent: string | null;
  remove(): void;
}

interface StyleState {
  style: WebStyle;
  owners: Map<symbol, string>;
  release?: { unmount: () => void; owners: number };
}

interface WebListeners {
  addEventListener(type: string, listener: (event: WebEvent) => void, capture?: boolean): void;
  removeEventListener(type: string, listener: (event: WebEvent) => void, capture?: boolean): void;
}

interface WebDocument extends WebListeners {
  head: { append(style: WebStyle): void } | null;
  body: WebElement | null;
  defaultView: WebView | null;
  getElementById(id: string): WebElement | null;
  createElement(tag: "style"): WebStyle;
  createElement(tag: "div"): WebElement;
  [STYLE_STATE]?: StyleState;
}

interface WebEvent {
  target: WebElement | null;
}

interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface WebAnimation {
  animationName?: string;
  currentTime: number | null;
  effect: { getComputedTiming(): { progress: number | null } } | null;
  readonly finished: Promise<unknown>;
  play(): void;
  cancel(): void;
}

interface WebElement {
  parentElement: WebElement | null;
  isConnected: boolean;
  style: { setProperty(name: string, value: string): void };
  matches(selector: string): boolean;
  closest(selector: string): WebElement | null;
  contains(element: WebElement): boolean;
  querySelector(selector: string): WebElement | null;
  querySelectorAll(selector: string): ArrayLike<WebElement>;
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
  getBoundingClientRect(): Box;
  getAnimations(options: { subtree: boolean }): WebAnimation[];
  animate(
    frames: ReadonlyArray<Record<string, string | number>>,
    options: { duration: number; delay?: number; easing?: string; fill: "both"; pseudoElement?: string },
  ): WebAnimation;
  append(element: WebElement): void;
  remove(): void;
}

interface WebView extends WebListeners {
  getComputedStyle(element: WebElement, pseudo?: string): {
    backgroundColor: string;
    borderRadius: string;
    borderTopLeftRadius: string;
    borderTopRightRadius: string;
    opacity: string;
    transform: string;
  };
  matchMedia(query: string): WebListeners & { matches: boolean };
  MutationObserver: new (callback: (records: WebMutation[]) => void) => {
    observe(target: WebElement, options: {
      subtree: boolean;
      childList: boolean;
      attributeFilter: string[];
    }): void;
    disconnect(): void;
  };
}

interface WebMutation {
  type: "attributes" | "childList";
  target: WebElement;
  addedNodes: ArrayLike<WebElement>;
}

const pendingMessage = '[data-testid="user-message"][aria-busy="true"]';
const workspacePane = '[data-workspace-drop-pane][data-workspace-drop-zone="content"]';
const firstPrompt = '[data-message-id$=":initial-message"]';

interface DraftHandoff {
  id: string;
  pane: WebElement;
  row: WebElement;
}

interface ActiveDrop {
  border: WebElement;
  bounds: Box;
  handoff?: DraftHandoff;
  position(border: WebElement, bounds: Box): void;
  remove(): void;
}

export function mountComposerFrost(): () => void {
  if (Platform.OS !== "web") return () => {};
  const document = Reflect.get(globalThis, "document") as WebDocument | undefined;
  if (!document?.head) return () => {};

  // Paseo can evaluate a separate bundle per connected host in the same renderer.
  const state: StyleState = (document[STYLE_STATE] ??= {
    style: document.createElement("style"),
    owners: new Map(),
  });
  const { style, owners } = state;
  const owner = Symbol();
  if (owners.size === 0) {
    style.id = STYLE_ID;
    style.textContent = composerFrost;
    document.head.append(style);
  } else if (style.textContent !== composerFrost) {
    style.textContent = composerFrost;
  }
  owners.set(owner, composerFrost);
  const release = (state.release ??= { unmount: mountSnowRelease(document), owners: 0 });
  release.owners++;

  return () => {
    if (!owners.delete(owner)) return;
    if (--release.owners === 0) {
      release.unmount();
      delete state.release;
    }
    if (owners.size === 0) {
      style.remove();
      delete document[STYLE_STATE];
      return;
    }

    // A reloaded host may have newer CSS than the other active installations.
    let remainingStyles = "";
    for (const css of owners.values()) remainingStyles = css;
    if (style.textContent !== remainingStyles) style.textContent = remainingStyles;
  };
}

function mountSnowRelease(document: WebDocument): () => void {
  const view = document.defaultView;
  const body = document.body;
  if (!view?.MutationObserver || !body) return () => {};

  const reducedMotion = view.matchMedia("(prefers-reduced-motion: reduce)");
  const forcedColors = view.matchMedia("(forced-colors: active)");
  const seen = new WeakSet<WebElement>();
  const draftSends = new WeakMap<WebElement, DraftHandoff>();
  const drops = new Map<WebElement, ActiveDrop>();
  const stillRidges = new Map<WebElement, WebAnimation>();
  let latestComposer: WebElement | null = null;

  function rememberComposer(event: WebEvent) {
    const composer = event.target?.closest?.(composerRoot);
    if (composer) latestComposer = composer;
  }

  function relatedComposer(row: WebElement): WebElement | null {
    if (!latestComposer?.isConnected) return null;
    return composerRegion(row)?.contains(latestComposer) ? latestComposer : null;
  }

  function releaseOnPending(row: WebElement) {
    if (!row.isConnected || seen.has(row)) return;
    const composer = relatedComposer(row);
    if (!composer) return;
    seen.add(row);

    const pane = composer.closest(workspacePane);
    const id = row.closest(firstPrompt)?.getAttribute("data-message-id");
    if (id && pane && row.closest(workspacePane) === pane) {
      const previous = draftSends.get(pane);
      if (previous?.id === id && (previous.row.isConnected || drops.get(pane)?.handoff?.id === id)) return;
      const handoff = { id, pane, row };
      draftSends.set(pane, handoff);
      releaseSnow(composer, handoff);
      return;
    }
    releaseSnow(composer);
  }

  function releaseSnow(composer: WebElement, handoff?: DraftHandoff) {
    const border = composer.querySelector(rim);
    const surface = border?.parentElement;
    if (!border?.isConnected || !surface || forcedColors.matches || !view || !body) return;
    const bounds = border.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0 || typeof surface.animate !== "function") return;

    const { buildup, amount, opacity } = readSnowcap(view, surface);
    if (buildup) {
      buildup.currentTime = 0;
      buildup.play();
    }

    if (reducedMotion.matches) {
      if (!stillRidges.has(border)) {
        stillRidges.set(border, surface.animate([thinSnowcap], {
          duration: 0,
          fill: "both",
          pseudoElement: "::before",
        }));
      }
      return;
    }

    if (opacity < 0.02) return;
    const anchor = handoff?.pane ?? border;
    drops.get(anchor)?.remove();
    const drop = createDrop(document, view, body, border, bounds, amount);
    if (!drop) return;
    const remove = () => {
      if (drops.get(anchor)?.remove !== remove) return;
      drops.delete(anchor);
      drop.remove();
    };
    drops.set(anchor, { border, bounds, handoff, position: drop.position, remove });
    void drop.finished.then(remove);
  }

  const observer = new view.MutationObserver((records) => {
    for (const record of records) {
      if (record.type === "childList") {
        for (const node of Array.from(record.addedNodes)) {
          if (node.matches?.(pendingMessage)) releaseOnPending(node);
          for (const row of Array.from(node.querySelectorAll?.(pendingMessage) ?? [])) releaseOnPending(row);
        }
      } else if (record.target.isConnected && record.target.matches(pendingMessage)) {
        releaseOnPending(record.target);
      }
    }

    checkDropPositions();
    for (const [border, animation] of stillRidges) {
      if (border.isConnected) continue;
      animation.cancel();
      stillRidges.delete(border);
    }
    if (latestComposer && !latestComposer.isConnected) latestComposer = null;
  });

  function checkDropPositions() {
    for (const drop of drops.values()) {
      let border = drop.border;
      let current = border.getBoundingClientRect();
      if (drop.handoff && (!border.isConnected || current.width <= 0 || current.height <= 0)) {
        const successor = draftSuccessor(drop.handoff);
        if (successor) {
          border = successor;
          current = border.getBoundingClientRect();
        }
      }
      if (!border.isConnected || current.width <= 0 || current.height <= 0) {
        drop.remove();
        continue;
      }
      const moved = border !== drop.border || Math.abs(current.top - drop.bounds.top) > 1 ||
        Math.abs(current.left - drop.bounds.left) > 1 || Math.abs(current.width - drop.bounds.width) > 1 ||
        Math.abs(current.height - drop.bounds.height) > 1;
      if (moved && drop.handoff) {
        drop.border = border;
        drop.bounds = current;
        drop.position(border, current);
      } else if (moved) {
        drop.remove();
      }
    }
  }

  function clearEffects() {
    for (const { remove } of drops.values()) remove();
    for (const animation of stillRidges.values()) animation.cancel();
    stillRidges.clear();
  }

  observer.observe(document.getElementById("root") ?? body, {
    subtree: true, childList: true, attributeFilter: ["aria-busy"],
  });
  document.addEventListener("keydown", rememberComposer, true);
  document.addEventListener("click", rememberComposer, true);
  document.addEventListener("scroll", checkDropPositions, true);
  view.addEventListener("resize", checkDropPositions);
  reducedMotion.addEventListener("change", clearEffects);
  forcedColors.addEventListener("change", clearEffects);
  return () => {
    observer.disconnect();
    document.removeEventListener("keydown", rememberComposer, true);
    document.removeEventListener("click", rememberComposer, true);
    document.removeEventListener("scroll", checkDropPositions, true);
    view.removeEventListener("resize", checkDropPositions);
    reducedMotion.removeEventListener("change", clearEffects);
    forcedColors.removeEventListener("change", clearEffects);
    clearEffects();
  };
}

function composerRegion(row: WebElement): WebElement | null {
  for (let region = row.parentElement; region; region = region.parentElement) {
    if (region.querySelector(composerRoot)) return region;
  }
  return null;
}

function draftSuccessor(handoff: DraftHandoff): WebElement | null {
  const { pane, id } = handoff;
  if (!pane.isConnected) return null;
  if (!handoff.row.isConnected) {
    const replacement = Array.from(pane.querySelectorAll('[data-testid="user-message"]')).find((row) =>
      row.closest(firstPrompt)?.getAttribute("data-message-id") === id,
    );
    if (!replacement) return null;
    handoff.row = replacement;
  }
  const region = composerRegion(handoff.row);
  if (!region || !pane.contains(region) || handoff.row.getBoundingClientRect().height <= 0) return null;
  return Array.from(region.querySelectorAll(rim)).find((border) =>
    border.querySelector("[data-composer-input]") && border.getBoundingClientRect().height > 0,
  ) ?? null;
}

function readSnowcap(view: WebView, surface: WebElement) {
  const buildup = surface.getAnimations({ subtree: true }).find((animation) => animation.animationName === snowcapAnimation);
  const { transform, opacity } = view.getComputedStyle(surface, "::before");
  const scale = transform.startsWith("matrix(") ? Number(transform.split(",")[3]) : NaN;
  const amount = Number.isFinite(scale)
    ? Math.min(1, Math.max(0, (scale - initialSnowcapScale) / (1 - initialSnowcapScale)))
    : (buildup?.effect?.getComputedTiming().progress ?? 0);
  return { buildup, amount, opacity: Number(opacity) };
}

function createDrop(
  document: WebDocument,
  view: WebView,
  body: WebElement,
  border: WebElement,
  bounds: Box,
  amount: number,
) {
  const style = view.getComputedStyle(border);
  const leftInset = parseFloat(style.borderTopLeftRadius) || 0;
  const rightInset = parseFloat(style.borderTopRightRadius) || 0;
  const width = bounds.width - leftInset - rightInset;
  if (width <= 0) return null;

  const layer = document.createElement("div");
  const headroom = 6;
  const position = (target: WebElement, box: Box) => {
    layer.style.setProperty("top", `${box.top - headroom}px`);
    layer.style.setProperty("left", `${box.left}px`);
    layer.style.setProperty("width", `${box.width}px`);
    layer.style.setProperty("height", `${box.height + headroom}px`);
    layer.style.setProperty("--release-height", `${box.height + headroom}px`);
    layer.style.setProperty("border-radius", view.getComputedStyle(target).borderRadius);
    layer.style.setProperty("color", view.getComputedStyle(target, "::after").backgroundColor);
  };
  layer.setAttribute(releaseAttribute, "");
  layer.setAttribute("aria-hidden", "true");
  position(border, bounds);
  body.append(layer);

  const count = Math.round(5 + amount * 24);
  const cell = width / count;
  const animations: WebAnimation[] = [];
  for (let index = 0; index < count; index++) {
    const clump = document.createElement("div");
    const drift = (Math.random() - 0.5) * 32;
    const spin = (Math.random() - 0.5) * 66;
    const midFall = 0.24 + Math.random() * 0.44;
    const fadeInset = 6 + Math.random() * 6;
    const x = leftInset + cell * (index + Math.random() * 0.55);
    clump.style.setProperty("left", `${(x / bounds.width) * 100}%`);
    clump.style.setProperty("width", `${Math.min(cell * 0.85, (3 + 31 * amount) * (0.38 + Math.random() * 0.62))}px`);
    clump.style.setProperty("height", `${(2 + 7 * amount) * (0.7 + Math.random() * 0.3)}px`);
    clump.style.setProperty("--release-texture-offset", `${-index * 17}px`);
    layer.append(clump);
    animations.push(clump.animate([
      { transform: "translate3d(0, 0, 0)", opacity: 0.88 },
      { transform: `translate3d(${drift * 0.3}px, calc(var(--release-height) * ${midFall}), 0) rotate(${spin * 0.5}deg)`, opacity: 0.88, offset: 0.58 },
      { transform: `translate3d(${drift * 0.8}px, calc(var(--release-height) - ${fadeInset}px), 0) rotate(${spin * 0.85}deg)`, opacity: 0.88, offset: 0.87 },
      { transform: `translate3d(${drift}px, calc(var(--release-height) + 6px), 0) rotate(${spin}deg)`, opacity: 0 },
    ], { duration: 490 + Math.random() * 155, delay: Math.random() * 65, easing: "ease-in", fill: "both" }));
  }

  return {
    finished: Promise.allSettled(animations.map((animation) => animation.finished)),
    position,
    remove() {
      layer.remove();
      for (const animation of animations) animation.cancel();
    },
  };
}
