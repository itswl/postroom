// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { pushLayer } from '../web/lib/layers.ts';
import { go, hashOf, parseRoute, route, sameRoute } from '../web/lib/state.ts';

// The page's shared module asks the browser for its colour scheme as it loads, and jsdom has no media queries to ask.
vi.hoisted(() => {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener: () => undefined, removeEventListener: () => undefined }));
});

/**
 * The step a sheet or a menu keeps in the browser's history, and what becomes
 * of the address when the step goes. The list writes its filters into the
 * address while its sheet is open, under that step; the walk back that takes
 * the step away must not take the address with it, or every filter is undone
 * the moment the sheet is closed — done with, or walked off on a phone.
 */

/** jsdom walks the history on tasks of its own: let them run. */
const settled = async (): Promise<void> => {
  for (let turn = 0; turn < 3; turn++) await new Promise<void>((resolve) => setTimeout(resolve, 0));
};

/** The inbox with nothing asked of it, as the entry the page stands on: the route is the page's own to move, a replaceState tells it nothing. */
beforeEach(async () => {
  if (history.length > 1) history.go(1 - history.length);
  await settled();
  history.replaceState(null, '', '#/');
  route.value = parseRoute('#/');
});

describe('a layer’s step in the history', () => {
  it('goes, and leaves the address the page wrote under it, when the layer is closed from the page', async () => {
    const close = vi.fn();
    const release = pushLayer(close);
    // A filter switched on while the sheet is open: written into the address, under the step.
    go(hashOf({ place: 'inbox', query: { spam: '1' } }), true);
    expect(location.hash).toBe('#/?spam=1');
    const shown = route.value;

    release();
    await settled();

    expect(close).not.toHaveBeenCalled();
    expect(location.hash).toBe('#/?spam=1');
    expect(history.state?.layer).toBeUndefined();
    // The same route, not a redrawn one: the list does not read again.
    expect(route.value).toBe(shown);
    expect(sameRoute(route.value, parseRoute('#/?spam=1'))).toBe(true);
  });

  it('goes, and leaves the address, when the browser walks the layer off', async () => {
    const close = vi.fn();
    pushLayer(close);
    go('#/?spam=1', true);
    const shown = route.value;

    history.back();
    await settled();

    expect(close).toHaveBeenCalledTimes(1);
    expect(location.hash).toBe('#/?spam=1');
    expect(history.state?.layer).toBeUndefined();
    expect(route.value).toBe(shown);
  });

  it('is just taken away when the address did not move', async () => {
    const done = vi.fn();
    pushLayer(done)();
    await settled();
    expect(location.hash).toBe('#/');
    expect(history.state?.layer).toBeUndefined();
    expect(sameRoute(route.value, parseRoute('#/'))).toBe(true);

    const walked = vi.fn();
    pushLayer(walked);
    history.back();
    await settled();
    expect(walked).toHaveBeenCalledTimes(1);
    expect(location.hash).toBe('#/');
    expect(history.state?.layer).toBeUndefined();
  });

  it('of the outer of two layers stands again when the browser walks the inner one off', async () => {
    const outer = vi.fn();
    const inner = vi.fn();
    const releaseOuter = pushLayer(outer);
    const releaseInner = pushLayer(inner);
    go('#/?spam=1', true);

    history.back();
    await settled();
    expect(inner).toHaveBeenCalledTimes(1);
    expect(outer).not.toHaveBeenCalled();
    expect(location.hash).toBe('#/?spam=1');
    expect(history.state?.layer).toBe(true);

    releaseInner();
    releaseOuter();
    await settled();
    expect(outer).not.toHaveBeenCalled();
    expect(location.hash).toBe('#/?spam=1');
    expect(history.state?.layer).toBeUndefined();
  });

  it('is left where it is once the page has navigated from under it', async () => {
    const close = vi.fn();
    const release = pushLayer(close);
    // A link followed while the layer is open (the phone's menu): a new entry over the step. A fragment navigation
    // fires a popstate of its own before its hashchange, which is not the back gesture.
    history.pushState(null, '', '#/activity');
    window.dispatchEvent(new PopStateEvent('popstate'));
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    await settled();
    expect(close).not.toHaveBeenCalled();
    expect(route.value.place).toBe('activity');

    release();
    await settled();
    expect(close).not.toHaveBeenCalled();
    expect(location.hash).toBe('#/activity');
    expect(history.state?.layer).toBeUndefined();
  });

  it('is given to a place the page goes to while the layer is still open', async () => {
    const close = vi.fn();
    const release = pushLayer(close);
    const length = history.length;
    // A place chosen in the palette: go() from inside its sheet. The destination takes the step's place, so nothing
    // is left to walk back through; the popstate a browser fires for such a move is not taken for the back gesture.
    go('#/agents');
    window.dispatchEvent(new PopStateEvent('popstate'));
    expect(close).not.toHaveBeenCalled();
    expect(location.hash).toBe('#/agents');
    expect(history.state?.layer).toBeUndefined();
    expect(history.length).toBe(length);
    expect(route.value.place).toBe('agents');
    await settled();
    expect(close).not.toHaveBeenCalled();
    expect(location.hash).toBe('#/agents');

    release();
    await settled();
    expect(close).not.toHaveBeenCalled();
    expect(location.hash).toBe('#/agents');
    expect(history.state?.layer).toBeUndefined();
    // Back walks to the entry the step was stood over: where the page was.
    history.back();
    await settled();
    expect(location.hash).toBe('#/');
    expect(route.value.place).toBe('inbox');
  });

  it('stays, as before, under an address written from a sheet that stays open', async () => {
    const close = vi.fn();
    const release = pushLayer(close);
    // The filters sheet writes its filters into the address under the step (a replace), and goes on being shown.
    go('#/?spam=1', true);
    expect(close).not.toHaveBeenCalled();
    expect(history.state?.layer).toBe(true);
    release();
    await settled();
    expect(location.hash).toBe('#/?spam=1');
    expect(history.state?.layer).toBeUndefined();
  });

  it('is stood again for a layer that takes another’s place in the same breath', async () => {
    const menu = vi.fn();
    const composer = vi.fn();
    const length = history.length;
    const releaseMenu = pushLayer(menu);
    // The menu closes, and in the same flush the composer opens: too late to share the menu's step, which is already going.
    releaseMenu();
    const releaseComposer = pushLayer(composer);
    await settled();
    expect(menu).not.toHaveBeenCalled();
    expect(composer).not.toHaveBeenCalled();
    expect(history.state?.layer).toBe(true);
    expect(history.length).toBe(length);
    expect(location.hash).toBe('#/');
    // So the back gesture closes the composer, as it would any sheet, and nothing is left behind.
    history.back();
    await settled();
    expect(composer).toHaveBeenCalledTimes(1);
    expect(location.hash).toBe('#/');
    expect(history.state?.layer).toBeUndefined();
    releaseComposer();
    await settled();
    expect(location.hash).toBe('#/');
  });

  it('is walked off, as before, when the page is back on the entry beneath it', async () => {
    const close = vi.fn();
    const release = pushLayer(close);
    // The address written under the step while the sheet is open: a walk lands on the entry beneath, at the address it had then.
    go('#/?spam=1', true);
    history.back();
    await settled();
    expect(close).toHaveBeenCalledTimes(1);
    expect(location.hash).toBe('#/?spam=1');
    expect(history.state?.layer).toBeUndefined();
    release();
    await settled();
    expect(location.hash).toBe('#/?spam=1');
  });
});
