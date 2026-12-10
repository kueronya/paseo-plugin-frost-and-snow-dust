import { Platform } from "react-native";
import { activeVoiceOverlay, composerFrost, composerRoot, releaseAttribute, rim, snowDriftAnimation } from "./stylesheet";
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
  installations?: Map<symbol, StyleOwner>;
  release?: { owners: number; refresh?(): void; unmount(): void };
}

interface StyleOwner {
  client: FrostClient;
  serverId?: string;
}

// The subset of Paseo's public client API used to identify a visible conversation.
export interface FrostClient {
  paseo: { hosts: { list(): Promise<{ self: { serverId: string } }> } };
  workspaceLayout(workspaceId: string): WorkspaceLayout;
}

interface WorkspaceLayout {
  get(): LayoutState;
  subscribe(listener: () => void): () => void;
}

interface LayoutState {
  panes: readonly { id: string; kind: string; activeTabId: string | null }[];
  tabs: readonly LayoutTab[];
  focusedPaneId: string | null;
}

interface LayoutTab {
  id: string;
  panelId: string;
  params: Readonly<Record<string, string | number | undefined>>;
}

interface WebListeners {
  addEventListener(type: string, listener: (event: WebEvent) => void, capture?: boolean): void;
  removeEventListener(type: string, listener: (event: WebEvent) => void, capture?: boolean): void;
}

interface WebDocument extends WebListeners {
  head: { append(style: WebStyle): void } | null;
  body: WebElement | null;
  defaultView: WebView | null;
  timeline: { currentTime: number | null };
  getElementById(id: string): WebElement | null;
  createElement(tag: "style"): WebStyle;
  createElement(tag: "div"): WebElement;
  [STYLE_STATE]?: StyleState;
}

interface WebEvent {
  target: WebElement | null;
  animationName?: string;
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
  startTime: number | null;
  effect: { target: WebElement | null; getComputedTiming(): { progress: number | null } } | null;
  readonly finished: Promise<unknown>;
  play(): void;
  cancel(): void;
}

interface WebElement {
  value?: string;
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
  performance: { now(): number };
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
  attributeName: string | null;
  target: WebElement;
  addedNodes: ArrayLike<WebElement>;
}

const pendingMessage = '[data-testid="user-message"][aria-busy="true"]';
const firstPrompt = '[data-message-id$=":initial-message"]';
const newWorkspaceSubmit = '[data-testid="workspace-create-submit"]';
const workspacePrefix = "workspace-deck-entry-";
const panePrefix = "workspace-pane-";
const workspaceEntry = `[data-testid^="${workspacePrefix}"]`;
const workspacePane = `[data-testid^="${panePrefix}"]`;
const explorerPane = '[data-testid="workspace-explorer-sidebar"]';

interface SnowClock {
  cap?: number;
  voicePausedAt?: number;
  near?: number;
  far?: number;
  thin?: boolean;
  firstMessageId?: string;
}

interface DraftSnow {
  clock: SnowClock;
  sent?: DraftHandoff;
}

interface WorkspaceSnow {
  owner: StyleOwner;
  layout: LayoutState;
  drafts: Map<string, DraftSnow>;
  stop(): void;
}

interface ComposerSnow {
  clock: SnowClock;
  key?: string;
  draft?: DraftSnow;
}

interface DraftHandoff {
  id: string;
  workspace: WebElement;
  row: WebElement;
  draft: DraftSnow;
}

interface ActiveDrop {
  // The New workspace composer unmounts. Its snow finishes at the captured bounds.
  border: WebElement | null;
  bounds: Box;
  handoff?: DraftHandoff;
  position(border: WebElement, bounds: Box): void;
  remove(): void;
}

export function mountComposerFrost(client: FrostClient): () => void {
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
  const installation: StyleOwner = { client };
  const installations = (state.installations ??= new Map());
  owners.set(owner, composerFrost);
  installations.set(owner, installation);
  const release = (state.release ??= { owners: 0, unmount: () => {} });
  if (!release.refresh) {
    release.unmount();
    Object.assign(release, mountSnowRelease(document, installations));
  }
  release.owners++;
  void client.paseo.hosts.list().then(({ self }) => {
    if (!owners.has(owner)) return;
    installation.serverId = self.serverId;
    release.refresh?.();
  }, () => {});

  return () => {
    if (!owners.delete(owner)) return;
    installations.delete(owner);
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
    release.refresh?.();
  };
}

function mountSnowRelease(document: WebDocument, installations: Map<symbol, StyleOwner>) {
  const view = document.defaultView;
  const body = document.body;
  if (!view?.MutationObserver || !body) return { refresh() {}, unmount() {} };

  const reducedMotion = view.matchMedia("(prefers-reduced-motion: reduce)");
  const forcedColors = view.matchMedia("(forced-colors: active)");
  const seen = new WeakSet<WebElement>();
  const voiceOrigins = new WeakSet<WebElement>();
  const drops = new Map<WebElement | DraftSnow, ActiveDrop>();
  const stillRidges = new Map<WebElement, WebAnimation>();
  let composerSnow = new WeakMap<WebElement, ComposerSnow>();
  const workspaces = new Map<string, WorkspaceSnow>();
  const agentClocks = new Map<string, SnowClock>();
  let latestComposer: WebElement | null = null;

  function workspaceSnow(key: string, serverId: string, workspaceId: string): WorkspaceSnow | undefined {
    const existing = workspaces.get(key);
    if (existing) return existing;
    const owner = Array.from(installations.values()).find(candidate => candidate.serverId === serverId);
    if (!owner) return;

    const layout = owner.client.workspaceLayout(workspaceId);
    const workspace: WorkspaceSnow = { owner, layout: layout.get(), drafts: new Map(), stop: () => {} };
    workspace.stop = layout.subscribe(() => {
      workspace.layout = layout.get();
      // Paseo retargets the draft's tab to the created agent, including when it is hidden.
      for (const [tabId, draft] of workspace.drafts) {
        const tab = workspace.layout.tabs.find(candidate => candidate.id === tabId);
        if (tab?.panelId === "paseo/draft") continue;
        const agentId = getAgentId(tab);
        if (agentId) agentClocks.set(agentClockKey(serverId, agentId), draft.clock);
        workspace.drafts.delete(tabId);
      }
    });
    workspaces.set(key, workspace);
    return workspace;
  }

  function bindSnowClock(composer: WebElement): ComposerSnow {
    const previous = composerSnow.get(composer);
    const location = readWorkspace(composer);
    const workspace = location && workspaceSnow(location.key, location.serverId, location.workspaceId);
    const tab = workspace && visibleTab(composer, workspace.layout);
    const agentId = getAgentId(tab);
    let binding: ComposerSnow;

    if (agentId && location) {
      const key = agentClockKey(location.serverId, agentId);
      const clock = agentClocks.get(key) ?? (previous?.key === undefined ? previous?.clock : undefined) ?? {};
      agentClocks.set(key, clock);
      binding = { key, clock };
    } else if (tab?.panelId === "paseo/draft" && workspace && location) {
      const key = `${location.key}/draft/${tab.id}`;
      const draft = workspace.drafts.get(tab.id) ?? (previous?.key === key ? previous.draft : undefined) ?? {
        clock: (previous?.key === undefined ? previous?.clock : undefined) ?? {},
      };
      workspace.drafts.set(tab.id, draft);
      binding = { key, clock: draft.clock, draft };
    } else {
      binding = previous ?? { clock: {} };
    }

    composerSnow.set(composer, binding);
    return binding;
  }

  function syncComposerSnow(composer: WebElement): ComposerSnow | undefined {
    if (!composer.isConnected || forcedColors.matches) return;
    const now = document.timeline.currentTime;
    const overlay = composer.querySelector(activeVoiceOverlay);
    if (overlay) {
      if (overlay.getBoundingClientRect().height <= 0) return;
      const binding = bindSnowClock(composer);
      if (now !== null && binding.clock.voicePausedAt === undefined) {
        binding.clock.voicePausedAt = now;
        voiceOrigins.add(composer);
        latestComposer = composer;
      }
      return binding;
    }
    const border = composer.querySelector(rim);
    const surface = border?.parentElement;
    if (!border || !surface || border.getBoundingClientRect().height <= 0) return;
    const binding = bindSnowClock(composer);
    const { clock } = binding;
    if (now !== null && clock.voicePausedAt !== undefined) {
      if (clock.cap !== undefined) clock.cap += now - clock.voicePausedAt;
      delete clock.voicePausedAt;
    }
    if (reducedMotion.matches) {
      if (clock.thin) setThinSnowcap(border, surface);
      return binding;
    }

    // Both layers use the same keyframes, but each belongs to a different element.
    const animations = surface.getAnimations({ subtree: true });
    const buildup = animations.find(a => a.animationName === snowcapAnimation);
    if (buildup && clock.cap === undefined && now !== null && composer.querySelector(newWorkspaceSubmit)) {
      // Start with a visible dusting even on a quick first send. A send resets the clock to zero buildup.
      clock.cap = Math.min(buildup.startTime ?? now, now - 1_000);
    }
    clock.cap = syncAnimation(buildup, clock.cap, now);
    clock.near = syncAnimation(animations.find(a => a.animationName === snowDriftAnimation && a.effect?.target === border), clock.near, now);
    clock.far = syncAnimation(animations.find(a => a.animationName === snowDriftAnimation && a.effect?.target === surface), clock.far, now);
    return binding;
  }

  function syncRestartedSnow(event: WebEvent) {
    if (event.animationName !== snowcapAnimation && event.animationName !== snowDriftAnimation) return;
    const composer = event.target?.closest(composerRoot);
    if (composer) syncComposerSnow(composer);
  }

  function rememberComposer(event: WebEvent) {
    const composer = event.target?.closest?.(composerRoot);
    if (!composer) return;
    latestComposer = composer;
    // The pending row can arrive after the voice bar has closed. A new
    // interaction in the text composer makes subsequent sends ordinary again.
    if (voiceOrigins.has(composer) && !composer.querySelector(activeVoiceOverlay)) voiceOrigins.delete(composer);
    if (!composerSnow.has(composer)) syncComposerSnow(composer);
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
    if (composer.querySelector(newWorkspaceSubmit)) return;

    const id = row.closest(firstPrompt)?.getAttribute("data-message-id");
    const workspace = composer.closest(workspaceEntry);
    const snow = composerSnow.get(composer);
    const draft = snow?.draft;
    if (id && draft && workspace?.contains(row)) {
      const previous = draft.sent;
      if (previous?.id === id && (previous.row.isConnected || drops.has(draft))) return;
      const handoff = { id, workspace, row, draft };
      draft.sent = handoff;
      draft.clock.firstMessageId = id;
      releaseSnow(composer, handoff);
      return;
    }
    if (id && snow?.clock.firstMessageId === id) return;
    releaseSnow(composer);
  }

  function releaseOnWorkspaceLock(editor: WebElement) {
    // On submit, Paseo preserves the New workspace draft, locks the editor and disables Send.
    const composer = editor.closest(composerRoot);
    if (!composer?.querySelector(`${newWorkspaceSubmit}[aria-disabled="true"]`)) return;
    if (composer.querySelector(activeVoiceOverlay)) return;
    if (editor.value?.trim() || composer.querySelector('[data-testid="composer-attachment-tray"]')) {
      releaseSnow(composer);
    }
  }

  function releaseSnow(composer: WebElement, handoff?: DraftHandoff) {
    if (!view || !body || forcedColors.matches) return;
    const clock = syncComposerSnow(composer)?.clock;
    if (!clock) return;
    const now = document.timeline.currentTime ?? view.performance.now();
    if (voiceOrigins.delete(composer) || clock.voicePausedAt !== undefined) {
      resetSnowcap(clock, now);
      return;
    }

    const border = composer.querySelector(rim);
    const surface = border?.parentElement;
    if (!border?.isConnected || !surface || typeof surface.animate !== "function") return;
    const bounds = border.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0) return;

    const { buildup, amount, opacity } = readSnowcap(view, surface);
    if (buildup) {
      buildup.currentTime = 0;
      buildup.play();
      buildup.startTime = now;
    }
    resetSnowcap(clock, now);

    if (reducedMotion.matches || opacity < 0.02) return;
    const anchor = handoff?.draft ?? border;
    drops.get(anchor)?.remove();
    const drop = createDrop(document, view, body, border, bounds, amount);
    if (!drop) return;
    const remove = () => {
      if (drops.get(anchor)?.remove !== remove) return;
      drops.delete(anchor);
      drop.remove();
    };
    const trackedBorder = composer.querySelector(newWorkspaceSubmit) ? null : border;
    drops.set(anchor, { border: trackedBorder, bounds, handoff, position: drop.position, remove });
    void drop.finished.then(remove);
  }

  function resetSnowcap(clock: SnowClock, now: number) {
    clock.cap = now;
    if (clock.voicePausedAt !== undefined) clock.voicePausedAt = now;
    if (reducedMotion.matches) clock.thin = true;
    for (const composer of Array.from(body?.querySelectorAll(composerRoot) ?? [])) {
      if (composerSnow.get(composer)?.clock === clock) syncComposerSnow(composer);
    }
  }

  function setThinSnowcap(border: WebElement, surface: WebElement) {
    if (stillRidges.has(border)) return;
    stillRidges.set(border, surface.animate([thinSnowcap], {
      duration: 0,
      fill: "both",
      pseudoElement: "::before",
    }));
  }

  const observer = new view.MutationObserver((records) => {
    const changedComposers = new Set<WebElement>();
    for (const record of records) {
      if (record.type === "childList") {
        const composer = record.target.closest?.(composerRoot);
        if (composer) changedComposers.add(composer);
        for (const node of Array.from(record.addedNodes)) {
          if (node.matches?.(pendingMessage)) releaseOnPending(node);
          for (const row of Array.from(node.querySelectorAll?.(pendingMessage) ?? [])) releaseOnPending(row);
          if (node.matches?.(composerRoot)) changedComposers.add(node);
          for (const added of Array.from(node.querySelectorAll?.(composerRoot) ?? [])) changedComposers.add(added);
        }
      } else if (record.attributeName === "readonly" && record.target.matches("textarea[data-composer-input][readonly]")) {
        releaseOnWorkspaceLock(record.target);
      } else if (record.target.matches('[aria-selected="true"]')) {
        const pane = record.target.closest(workspacePane) ?? record.target.closest(workspaceEntry);
        for (const composer of Array.from(pane?.querySelectorAll(composerRoot) ?? [])) changedComposers.add(composer);
      } else if (record.target.isConnected && record.target.matches(pendingMessage)) {
        releaseOnPending(record.target);
      }
    }

    for (const composer of changedComposers) syncComposerSnow(composer);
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
      if (!border) continue;
      if (border.closest(composerRoot)?.querySelector(activeVoiceOverlay)) {
        drop.remove();
        continue;
      }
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
    for (const workspace of workspaces.values()) workspace.drafts.clear();
    agentClocks.clear();
    composerSnow = new WeakMap();
  }

  const refresh = () => {
    const activeOwners = new Set(installations.values());
    for (const [key, workspace] of workspaces) {
      if (activeOwners.has(workspace.owner)) continue;
      workspace.stop();
      workspaces.delete(key);
    }
    for (const composer of Array.from(body.querySelectorAll(composerRoot))) syncComposerSnow(composer);
  };

  refresh();
  observer.observe(document.getElementById("root") ?? body, {
    subtree: true, childList: true, attributeFilter: ["aria-busy", "aria-selected", "readonly"],
  });
  document.addEventListener("keydown", rememberComposer, true);
  document.addEventListener("click", rememberComposer, true);
  document.addEventListener("animationstart", syncRestartedSnow, true);
  document.addEventListener("scroll", checkDropPositions, true);
  view.addEventListener("resize", checkDropPositions);
  reducedMotion.addEventListener("change", clearEffects);
  forcedColors.addEventListener("change", clearEffects);
  return {
    refresh,
    unmount() {
      observer.disconnect();
      document.removeEventListener("keydown", rememberComposer, true);
      document.removeEventListener("click", rememberComposer, true);
      document.removeEventListener("animationstart", syncRestartedSnow, true);
      document.removeEventListener("scroll", checkDropPositions, true);
      view.removeEventListener("resize", checkDropPositions);
      reducedMotion.removeEventListener("change", clearEffects);
      forcedColors.removeEventListener("change", clearEffects);
      clearEffects();
      for (const workspace of workspaces.values()) workspace.stop();
      workspaces.clear();
    },
  };
}

function syncAnimation(animation: WebAnimation | undefined, startedAt: number | undefined, now: number | null) {
  if (!animation) return startedAt;
  const start = startedAt ?? animation.startTime ?? now;
  if (start !== null && (animation.startTime === null || Math.abs(animation.startTime - start) > 0.001)) {
    animation.startTime = start;
  }
  return start ?? undefined;
}

function readWorkspace(composer: WebElement) {
  // Stock Paseo labels the workspace wrapper and desktop panes independently of the chat history.
  const key = composer.closest(workspaceEntry)?.getAttribute("data-testid")?.slice(workspacePrefix.length);
  const divider = key?.indexOf(":") ?? -1;
  if (!key || divider <= 0 || divider === key.length - 1) return;
  return { key, serverId: key.slice(0, divider), workspaceId: key.slice(divider + 1) };
}

function visibleTab(composer: WebElement, layout: LayoutState): LayoutTab | undefined {
  const paneId = composer.closest(workspacePane)?.getAttribute("data-testid")?.slice(panePrefix.length);
  const explorer = !paneId && composer.closest(explorerPane);
  // A compact sheet takes tab focus while the main pane's own composer stays mounted.
  const pane = layout.panes.find(candidate => explorer
    ? candidate.kind === "explorer"
    : candidate.id === (paneId ?? layout.focusedPaneId));
  return layout.tabs.find(tab => tab.id === pane?.activeTabId);
}

function getAgentId(tab: LayoutTab | undefined): string | undefined {
  const agentId = tab?.params.agentId;
  return tab?.panelId === "paseo/agent" && typeof agentId === "string" && agentId ? agentId : undefined;
}

function agentClockKey(serverId: string, agentId: string): string {
  return `${serverId}/agent/${agentId}`;
}

function composerRegion(row: WebElement): WebElement | null {
  for (let region = row.parentElement; region; region = region.parentElement) {
    if (region.querySelector(composerRoot)) return region;
  }
  return null;
}

function draftSuccessor(handoff: DraftHandoff): WebElement | null {
  const { workspace, id } = handoff;
  if (!workspace.isConnected) return null;
  if (!handoff.row.isConnected || handoff.row.getBoundingClientRect().height <= 0) {
    const replacement = Array.from(workspace.querySelectorAll('[data-testid="user-message"]')).find((row) =>
      row.closest(firstPrompt)?.getAttribute("data-message-id") === id && row.getBoundingClientRect().height > 0,
    );
    if (!replacement) return null;
    handoff.row = replacement;
  }
  const region = composerRegion(handoff.row);
  if (!region || !workspace.contains(region) || handoff.row.getBoundingClientRect().height <= 0) return null;
  return Array.from(region.querySelectorAll(rim)).find((border) =>
    border.querySelector("[data-composer-input]") && border.getBoundingClientRect().height > 0,
  ) ?? null;
}

function findSnowcapBuildup(surface: WebElement) {
  return surface.getAnimations({ subtree: true }).find((animation) => animation.animationName === snowcapAnimation);
}

function readSnowcap(view: WebView, surface: WebElement) {
  const buildup = findSnowcapBuildup(surface);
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
