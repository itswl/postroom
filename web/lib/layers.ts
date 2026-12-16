/**
 * What sits over the place, and its step in the browser's history.
 *
 * Sheets and menus sit over the page, and on a phone the way out of one is
 * the back gesture. While any is open, one extra step stands in the
 * browser's history; walking back closes the top one instead of leaving the
 * place. Closed from the page itself, the step is taken away again.
 *
 * The page keeps its address meanwhile: the list writes its filters into it
 * while its sheet is open, under the step. So whichever way the layer goes,
 * done with or walked off, the step goes and the address the page moved to
 * stays: back on the entry beneath, and that entry given the address.
 */
import { hashOf, parseRoute, route, sameRoute } from './state.ts';

const layers: Array<() => void> = [];
/** The step is being taken away by the page: the popstate of that walk is the page's own doing, not a layer walked off. */
let dropping = false;
/** Where the page stands once the step is gone. */
let stood = '';

window.addEventListener('popstate', () => {
  if (dropping) dropping = false;
  else {
    const top = layers.pop();
    if (!top) return;
    // Walked off by the browser: the hashchange of that walk is yet to come, so the route is still where the page stood.
    stood = hashOf(route.value);
    top();
    if (layers.length) history.pushState({ layer: true }, '');
  }
  // The page may have moved on under the layer: the step goes, the address stays.
  if (!sameRoute(parseRoute(location.hash), route.value)) history.replaceState(history.state, '', stood);
});

/** Whether a layer is open: Esc is the top one's to close, and not the page's behind it. */
export const layered = (): boolean => layers.length > 0;

/** Stand a step in the history for as long as a layer is shown; walking back onto it closes the layer through `close`. */
export function pushLayer(close: () => void): () => void {
  if (layers.length === 0) history.pushState({ layer: true }, '');
  layers.push(close);
  return () => {
    const at = layers.lastIndexOf(close);
    if (at < 0) return;
    layers.splice(at, 1);
    // Only while the step is still the current entry: the page may have navigated from under the layer since.
    if (layers.length === 0 && history.state?.layer) {
      dropping = true;
      stood = location.hash;
      history.back();
    }
  };
}
