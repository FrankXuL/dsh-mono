// ---- workspace state (page level) ------------------------------------------
// The host mounts exactly one main-panel entry at a time, and every session
// open from its sidebar reveals the Conversation (layout.selectPanel(null)).
// Switching panels unmounts MonoRoot, so tab state cannot live in component
// state: it lives here, outside React, and survives leaving the panel.
//
// Shape:
//   { tree, active,
//     panes: { [paneId]: { tabs: [{ sessionId, preview }], activeIndex } } }
// T03 wrote panes[paneId] = sessionId | null. paneOf() upgrades that on read,
// so an old in-memory object (or, from T06, a stored one) keeps working.
//
// preview: a transient tab — opening another session in the same pane replaces
// it instead of appending. Double-click or the first message promotes it.

let workspaceState = null;
let hostSelection = null;
const workspaceListeners = new Set();

const emptyPane = () => ({ tabs: [], activeIndex: 0 });

const clampIndex = (index, length) => {
  if (length <= 0) return 0;
  const value = Number.isFinite(index) ? Math.floor(index) : 0;
  return value < 0 ? 0 : value > length - 1 ? length - 1 : value;
};

/** One pane, upgraded from the T03 shape when needed. */
function paneOf(panes, paneId) {
  const pane = panes?.[paneId];
  if (pane !== null && typeof pane === "object" && Array.isArray(pane.tabs)) {
    return { tabs: pane.tabs, activeIndex: clampIndex(pane.activeIndex, pane.tabs.length) };
  }
  const sessionId = typeof pane === "string" && pane !== "" ? pane : null;
  return sessionId === null
    ? emptyPane()
    : { tabs: [{ sessionId, preview: false }], activeIndex: 0 };
}

/** All sessions the layout shows, in pane order (the retain set). */
function paneSessionIds(panes) {
  const ids = [];
  for (const paneId of Object.keys(panes ?? {})) {
    for (const tab of paneOf(panes, paneId).tabs) ids.push(tab.sessionId);
  }
  return ids;
}

// ---- pane edits (pure: pane in, pane out, null when nothing changed) --------
function openTabInPane(pane, sessionId, preview) {
  const index = pane.tabs.findIndex((tab) => tab.sessionId === sessionId);
  // Already open here: focus it. Switching tabs must not touch preview state.
  if (index >= 0) return index === pane.activeIndex ? null : { ...pane, activeIndex: index };
  const tab = { sessionId, preview: preview === true };
  if (tab.preview) {
    // One preview slot per pane: the next open takes the existing slot over.
    const slot = pane.tabs.findIndex((candidate) => candidate.preview);
    if (slot >= 0) {
      const tabs = pane.tabs.slice();
      tabs[slot] = tab;
      return { tabs, activeIndex: slot };
    }
  }
  const tabs = pane.tabs.concat([tab]);
  return { tabs, activeIndex: tabs.length - 1 };
}

function closeTabAt(pane, index) {
  if (index < 0 || index >= pane.tabs.length) return null;
  const tabs = pane.tabs.slice(0, index).concat(pane.tabs.slice(index + 1));
  if (tabs.length === 0) return emptyPane();
  const activeIndex = index < pane.activeIndex ? pane.activeIndex - 1
    : index === pane.activeIndex ? Math.min(index, tabs.length - 1) : pane.activeIndex;
  return { tabs, activeIndex };
}

function promoteTabAt(pane, index) {
  const tab = pane.tabs[index];
  if (tab === undefined || tab.preview !== true) return null;
  const tabs = pane.tabs.slice();
  tabs[index] = { ...tab, preview: false };
  return { tabs, activeIndex: pane.activeIndex };
}

// ---- store -----------------------------------------------------------------
function workspaceGet() { return workspaceState; }

function workspaceSubscribe(listener) {
  workspaceListeners.add(listener);
  return () => { workspaceListeners.delete(listener); };
}

function workspaceUpdate(updater) {
  const previous = workspaceState;
  if (previous === null) return;
  const next = updater(previous);
  if (next === null || next === undefined || next === previous) return;
  workspaceState = next;
  for (const listener of Array.from(workspaceListeners)) {
    try { listener(); } catch (error) { log("workspace listener failed", String(error)); }
  }
}

/** The one pane every layout starts with. Called during render; no notify. */
function workspaceStart(paneId, sessionId) {
  if (workspaceState !== null) return workspaceState;
  workspaceState = {
    tree: leaf(paneId),
    panes: { [paneId]: sessionId ? { tabs: [{ sessionId, preview: false }], activeIndex: 0 } : emptyPane() },
    active: paneId,
  };
  return workspaceState;
}

/**
 * Install a layout restored from storage before the first paint. Same contract
 * as workspaceStart: render-time, no notify, and never replaces a live state.
 */
function workspaceRestore(state) {
  if (workspaceState !== null || state === null || state === undefined) return workspaceState;
  workspaceState = state;
  return workspaceState;
}

/** Last Session the host showed (retained as mainView), if seen. */
function workspaceHostSelection() { return hostSelection; }

function workspaceNoteHostSelection(sessionId) {
  if (typeof sessionId === "string" && sessionId !== "") hostSelection = sessionId;
}

function workspaceActivePane() { return workspaceState?.active ?? null; }

function workspaceUpdatePane(paneId, change) {
  workspaceUpdate((previous) => {
    if (typeof paneId !== "string") return previous;
    const pane = paneOf(previous.panes, paneId);
    const next = change(pane);
    if (next === null) return previous;
    return { ...previous, panes: { ...previous.panes, [paneId]: next } };
  });
}

function workspaceOpenTab(paneId, sessionId, options) {
  if (typeof sessionId !== "string" || sessionId === "") return;
  const target = typeof paneId === "string" ? paneId : workspaceActivePane();
  if (target === null) return;
  workspaceUpdate((previous) => {
    const pane = paneOf(previous.panes, target);
    const next = openTabInPane(pane, sessionId, options?.preview === true);
    // Focus the pane even when the tab itself was already showing: an open
    // request names the pane it lands in.
    return { ...previous, active: target, panes: { ...previous.panes, [target]: next ?? pane } };
  });
}

function workspaceCloseTab(paneId, index) {
  workspaceUpdatePane(paneId, (pane) => closeTabAt(pane, index));
}

function workspaceActivateTab(paneId, index) {
  workspaceUpdatePane(paneId, (pane) => (
    index === pane.activeIndex || index < 0 || index >= pane.tabs.length
      ? null
      : { tabs: pane.tabs, activeIndex: index }
  ));
}

function workspacePromoteTab(paneId, index) {
  workspaceUpdatePane(paneId, (pane) => promoteTabAt(pane, index));
}

/** Promote every preview tab showing this session (a message was sent). */
function workspacePromoteSession(sessionId) {
  workspaceUpdate((previous) => {
    let changed = false;
    const panes = { ...previous.panes };
    for (const paneId of Object.keys(previous.panes)) {
      const pane = paneOf(previous.panes, paneId);
      const index = pane.tabs.findIndex((tab) => tab.sessionId === sessionId && tab.preview);
      if (index < 0) continue;
      panes[paneId] = promoteTabAt(pane, index) ?? pane;
      changed = true;
    }
    return changed ? { ...previous, panes } : previous;
  });
}

function workspaceSetActivePane(paneId) {
  workspaceUpdate((previous) => (previous.active === paneId ? previous : { ...previous, active: paneId }));
}

/**
 * T09: move keyboard focus to the geometric neighbour. tree.js owns what
 * "neighbour" means; an edge with nothing behind it is a no-op, not a wrap.
 * Returns the pane it activated, or null.
 */
function workspaceMoveFocus(dir) {
  if (dir !== "left" && dir !== "right" && dir !== "up" && dir !== "down") return null;
  const state = workspaceGet();
  if (state === null) return null;
  const paneId = neighborPaneId(state.tree, state.active, dir);
  if (paneId === null) return null;
  workspaceSetActivePane(paneId);
  return paneId;
}

/**
 * Sash commit (T07): replace one split's sizes. The drag preview never gets
 * here — only the released sizes do — so T06 persists once per gesture.
 * Unknown splits and malformed sizes are no-ops, and an unchanged result keeps
 * the previous state object (no listener churn, no write).
 */
function workspaceSetSplitSizes(splitId, sizes) {
  workspaceUpdate((previous) => {
    const tree = setSplitSizes(previous.tree, splitId, sizes);
    return tree === null || tree === previous.tree ? previous : { ...previous, tree };
  });
}

/** Split: the new pane opens empty — it must not copy the neighbour's tabs. */
function workspaceSplit(paneId, newPaneId, dir = "row") {
  if (dir !== "row" && dir !== "column") return;
  workspaceUpdate((previous) => ({
    tree: splitPane(previous.tree, paneId, dir, newPaneId),
    panes: { ...previous.panes, [newPaneId]: emptyPane() },
    active: newPaneId,
  }));
}

// ---- drag-drop: move one tab from one pane to another -----------------------
/**
 * A tab was dropped on another pane. `edge` is left/right/top/bottom for a
 * split, null for a merge. `ontoTabs` says the drop landed on the target's
 * tab strip (a real merge) rather than in its centre (a migration): only a
 * tab-strip merge drops the source leaf when it empties, so a centre drop
 * leaves the source pane visible in its empty state.
 *
 * Three cases, smallest diff wins:
 *  * merge (edge null): open in the target; tab-strip drops collapse an emptied
 *    source, centre drops keep it as an empty pane.
 *  * whole pane onto an edge: tree.js movePane owns reorder-vs-reparent, and a
 *    same-axis reorder keeps every share.
 *  * one tab out of a pane that keeps others: split a fresh cell beside the
 *    target and put just that tab in it — the source keeps its tabs and its
 *    size.
 */
function workspaceMoveTab(fromPaneId, sessionId, toPaneId, edge, newPaneId, ontoTabs = true) {
  if (typeof sessionId !== "string" || sessionId === "" || typeof newPaneId !== "string" || newPaneId === "") return;
  if (typeof fromPaneId !== "string" || typeof toPaneId !== "string" || fromPaneId === toPaneId) return;
  if (edge !== null && EDGE_AXIS[edge] === undefined) return;

  workspaceUpdate((previous) => {
    if (!containsPane(previous.tree, fromPaneId) || !containsPane(previous.tree, toPaneId)) return previous;
    const source = paneOf(previous.panes, fromPaneId);
    const index = source.tabs.findIndex((tab) => tab.sessionId === sessionId);
    if (index < 0) return previous;
    const panes = { ...previous.panes };
    let tree = previous.tree;

    if (edge === null) {
      const target = paneOf(previous.panes, toPaneId);
      panes[toPaneId] = openTabInPane(target, sessionId, false) ?? target;
      const rest = closeTabAt(source, index);
      if (rest.tabs.length === 0 && ontoTabs) {
        tree = removePane(tree, fromPaneId);
        if (tree === null) return previous;
        delete panes[fromPaneId];
      } else {
        panes[fromPaneId] = rest;
      }
      return { ...previous, tree, panes, active: toPaneId };
    }

    // A pane carrying all its tabs moves as a leaf: reordering it inside the
    // same group must keep the existing sizes (tree.js does exactly that).
    if (source.tabs.length === 1) {
      return { ...previous, tree: movePane(tree, fromPaneId, toPaneId, edge), active: fromPaneId };
    }

    tree = splitPane(tree, toPaneId, EDGE_AXIS[edge], newPaneId, EDGE_BEFORE[edge]);
    panes[newPaneId] = { tabs: [{ sessionId, preview: false }], activeIndex: 0 };
    panes[fromPaneId] = closeTabAt(source, index);
    return { ...previous, tree, panes, active: newPaneId };
  });
}

/**
 * T09: close one pane and collapse its split. A non-empty pane merges every
 * tab into a neighbour (left first, then right, then any other leaf) through
 * the same openTabInPane used everywhere, so a duplicate is skipped and a
 * preview keeps its flag. An empty pane just goes. The last pane never does:
 * removePane returns null and the previous state is kept untouched.
 */
function workspaceClosePane(paneId) {
  workspaceUpdate((previous) => {
    if (!containsPane(previous.tree, paneId)) return previous;
    const pane = paneOf(previous.panes, paneId);
    const neighbor = neighborPaneId(previous.tree, paneId, "left")
      ?? neighborPaneId(previous.tree, paneId, "right")
      ?? Object.keys(previous.panes).find((id) => id !== paneId && containsPane(previous.tree, id))
      ?? null;
    // removePane returns null for the last leaf; check it before any tab moves.
    if (neighbor === null || removePane(previous.tree, paneId) === null) return previous;

    const panes = { ...previous.panes };
    if (pane.tabs.length > 0) {
      let target = paneOf(panes, neighbor);
      for (const tab of pane.tabs) {
        target = openTabInPane(target, tab.sessionId, tab.preview) ?? target;
      }
      panes[neighbor] = target;
    }
    const tree = removePane(previous.tree, paneId);
    if (tree === null) return previous;
    delete panes[paneId];
    // Closing a pane the user was not using must not move the active pane:
    // PaneTree focuses the first tab when a pane becomes active, so touching
    // active here would also steal DOM focus from the pane they are in.
    return { ...previous, tree, panes, active: previous.active === paneId ? neighbor : previous.active };
  });
}

// ---- self-check: node src/client/state/workspace.js -------------------------
function workspaceSelfCheck(assert) {
  const tab = (sessionId, preview) => ({ sessionId, preview });

  // T03 shape (one id per pane) upgrades to a tab list.
  assert.deepEqual(paneOf({ a: "s1" }, "a"), { tabs: [tab("s1", false)], activeIndex: 0 });
  assert.deepEqual(paneOf({ a: null }, "a"), emptyPane());
  assert.deepEqual(paneOf({}, "a"), emptyPane());

  // A second session in the same pane replaces the preview instead of appending.
  const one = openTabInPane(emptyPane(), "s1", true);
  assert.deepEqual(one, { tabs: [tab("s1", true)], activeIndex: 0 });
  const two = openTabInPane(one, "s2", true);
  assert.deepEqual(two, { tabs: [tab("s2", true)], activeIndex: 0 });
  // ...but a permanent tab is appended next to it.
  const both = openTabInPane(two, "s3", false);
  assert.deepEqual(both, { tabs: [tab("s2", true), tab("s3", false)], activeIndex: 1 });
  // Switching back to an open session only moves the cursor.
  assert.deepEqual(openTabInPane(both, "s2", true), { tabs: both.tabs, activeIndex: 0 });
  assert.equal(openTabInPane(both, "s3", true), null);

  // Promotion clears the flag once.
  const promoted = promoteTabAt(both, 0);
  assert.deepEqual(promoted, { tabs: [tab("s2", false), tab("s3", false)], activeIndex: 1 });
  assert.equal(promoteTabAt(promoted, 0), null);

  // Closing the active tab picks a neighbour; closing the last keeps the pane.
  assert.deepEqual(closeTabAt(both, 1), { tabs: [tab("s2", true)], activeIndex: 0 });
  assert.deepEqual(closeTabAt(both, 0), { tabs: [tab("s3", false)], activeIndex: 0 });
  assert.deepEqual(closeTabAt(one, 0), emptyPane());

  // activeIndex survives an out-of-range value from a stored layout.
  assert.equal(paneOf({ a: { tabs: [tab("s1", false)], activeIndex: 7 } }, "a").activeIndex, 0);
  assert.equal(paneOf({ a: { tabs: [], activeIndex: 3 } }, "a").activeIndex, 0);

  // The retain set follows every tab of every pane, not just the active ones.
  assert.deepEqual(
    paneSessionIds({ a: { tabs: [tab("s1", false), tab("s2", true)], activeIndex: 0 }, b: "s3" }),
    ["s1", "s2", "s3"],
  );

  // T09: merge (centre drop) empties the source and collapses its leaf.
  workspaceState = {
    tree: makeSplit("row", [leaf("p1"), leaf("p2")], [0.5, 0.5]),
    panes: {
      p1: { tabs: [tab("s1", true)], activeIndex: 0 },
      p2: { tabs: [tab("s2", false)], activeIndex: 0 },
    },
    active: "p1",
  };
  workspaceMoveTab("p1", "s1", "p2", null, "p3");
  assert.deepEqual(workspaceState.tree, leaf("p2"));
  assert.deepEqual(workspaceState.panes, {
    p2: { tabs: [tab("s2", false), tab("s1", false)], activeIndex: 1 },
  });
  assert.equal(workspaceState.active, "p2");

  // T09: a centre drop migrates and leaves the source pane empty; only a
  // tab-strip drop collapses it (the check above). Three panes stay three.
  workspaceState = {
    tree: makeSplit("row", [leaf("p1"), leaf("p2"), leaf("p3")], [1 / 3, 1 / 3, 1 / 3]),
    panes: {
      p1: { tabs: [tab("s1", true)], activeIndex: 0 },
      p2: { tabs: [tab("s2", false)], activeIndex: 0 },
      p3: emptyPane(),
    },
    active: "p1",
  };
  workspaceMoveTab("p1", "s1", "p2", null, "p4", false);
  assert.deepEqual(workspaceState.tree.children.map((child) => child.paneId), ["p1", "p2", "p3"]);
  assert.deepEqual(workspaceState.panes.p1, emptyPane());
  assert.deepEqual(workspaceState.panes.p2.tabs, [tab("s2", false), tab("s1", false)]);

  // T09: a whole pane moved along its own axis reorders and keeps the shares.
  workspaceState = {
    tree: makeSplit("row", [leaf("p1"), leaf("p2")], [0.7, 0.3]),
    panes: {
      p1: { tabs: [tab("s1", false)], activeIndex: 0 },
      p2: { tabs: [tab("s2", false)], activeIndex: 0 },
    },
    active: "p1",
  };
  workspaceMoveTab("p2", "s2", "p1", "left", "p3");
  assert.deepEqual(workspaceState.tree.children.map((child) => child.paneId), ["p2", "p1"]);
  // Shares travel with their panes: p2 kept 0.3, p1 kept 0.7.
  assert.deepEqual(workspaceState.tree.sizes, [0.3, 0.7]);
  assert.equal(workspaceState.active, "p2");
  assert.equal(workspaceState.panes.p3, undefined);

  // T09: one tab dragged out of a multi-tab pane makes a pane for that tab
  // alone; the source keeps its own tabs and both panes stay.
  workspaceState = {
    tree: makeSplit("row", [leaf("p1"), leaf("p2")], [0.5, 0.5]),
    panes: {
      p1: { tabs: [tab("s1", false), tab("s2", false)], activeIndex: 0 },
      p2: { tabs: [tab("s3", false)], activeIndex: 0 },
    },
    active: "p1",
  };
  workspaceMoveTab("p1", "s1", "p2", "right", "p3");
  assert.deepEqual(workspaceState.tree.children.map((child) => child.paneId), ["p1", "p2", "p3"]);
  assert.deepEqual(workspaceState.panes.p3.tabs, [tab("s1", false)]);
  assert.deepEqual(workspaceState.panes.p1.tabs, [tab("s2", false)]);

  // T09: closing a pane merges into the left neighbour, preview flag included.
  workspaceState = {
    tree: makeSplit("row", [leaf("p1"), leaf("p2")], [0.5, 0.5]),
    panes: {
      p1: { tabs: [tab("s1", false)], activeIndex: 0 },
      p2: { tabs: [tab("s2", true), tab("s3", false)], activeIndex: 1 },
    },
    active: "p1",
  };
  workspaceClosePane("p2");
  assert.deepEqual(workspaceState.tree, leaf("p1"));
  assert.deepEqual(workspaceState.panes, {
    p1: { tabs: [tab("s1", false), tab("s2", true), tab("s3", false)], activeIndex: 2 },
  });
  assert.equal(workspaceState.active, "p1");

  // T09: an empty pane collapses without inventing a tab.
  workspaceState = {
    tree: makeSplit("row", [leaf("p1"), leaf("p2")], [0.5, 0.5]),
    panes: { p1: { tabs: [tab("s1", false)], activeIndex: 0 }, p2: emptyPane() },
    active: "p2",
  };
  workspaceClosePane("p2");
  assert.deepEqual(workspaceState.tree, leaf("p1"));
  assert.deepEqual(workspaceState.panes, { p1: { tabs: [tab("s1", false)], activeIndex: 0 } });
  assert.equal(workspaceState.active, "p1");

  // T09b: closing a pane that is not active keeps active (and so focus) put.
  // p2's left neighbour is p3, so the old unconditional "active: neighbour"
  // would have jumped active to p3 — the reported bug.
  workspaceState = {
    tree: makeSplit("row", [leaf("p1"), leaf("p3"), leaf("p2")], [0.5, 0.25, 0.25]),
    panes: {
      p1: { tabs: [tab("s1", false)], activeIndex: 0 },
      p3: emptyPane(),
      p2: emptyPane(),
    },
    active: "p1",
  };
  workspaceClosePane("p2");
  assert.deepEqual(workspaceState.tree.children.map((child) => child.paneId), ["p1", "p3"]);
  assert.equal(workspaceState.active, "p1");

  // T10: split takes the axis, so "down" nests a column instead of a row.
  workspaceState = {
    tree: leaf("p1"),
    panes: { p1: { tabs: [tab("s1", false)], activeIndex: 0 } },
    active: "p1",
  };
  workspaceSplit("p1", "p2", "column");
  assert.equal(workspaceState.tree.dir, "column");
  assert.deepEqual(workspaceState.tree.children.map((child) => child.paneId), ["p1", "p2"]);
  assert.deepEqual(workspaceState.panes.p2, emptyPane());
  assert.equal(workspaceState.active, "p2");

  // T09: focus follows geometry; an edge with no neighbour behind it is a no-op.
  workspaceState = {
    tree: makeSplit("row", [leaf("p1"), leaf("p2")], [0.5, 0.5]),
    panes: { p1: emptyPane(), p2: emptyPane() },
    active: "p1",
  };
  assert.equal(workspaceMoveFocus("right"), "p2");
  assert.equal(workspaceState.active, "p2");
  assert.equal(workspaceMoveFocus("left"), "p1");
  assert.equal(workspaceMoveFocus("left"), null);
  assert.equal(workspaceState.active, "p1");
  console.log("  ok workspace state checks");
}

const isDirectWorkspaceRun = typeof process !== "undefined"
  && typeof window === "undefined"
  && typeof document === "undefined"
  && /(^|[\\/])workspace\.js$/.test(process.argv?.[1] ?? "");

if (isDirectWorkspaceRun) {
  // In the bundle, tree.js runs first and its declarations are plain globals.
  // A direct run has to reproduce that: evaluate tree.js, expose the handful
  // of helpers this module calls, then run the checks against the real tree.
  Promise.all([import("node:assert/strict"), import("node:fs/promises"), import("node:path")])
    .then(async ([{ default: assert }, fs, path]) => {
      const url = path.join(path.dirname(process.argv[1]), "..", "layout", "tree.js");
      const source = await fs.readFile(url, "utf8");
      new Function(source + "\n;Object.assign(globalThis, { leaf, makeSplit, splitPane, movePane, removePane, neighborPaneId, containsPane, EDGE_AXIS, EDGE_BEFORE });")();
      workspaceSelfCheck(assert);
    })
    .catch((error) => {
      console.error(error);
      process.exitCode = 1;
    });
}
