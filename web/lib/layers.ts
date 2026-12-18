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
 *
 * A navigation from under a layer (a link followed while it is open, a walk
 * the page starts itself) is neither: it fires a popstate of its own, at
 * another address than the one the step was stood over, which is how it is
 * told from a walk, and its step is left where it is. A place gone to through
 * `go()` as the layer closes (the palette's choice, the phone's menu) takes
 * the step's place instead, so that no step is left under it.
 *
 * One layer often takes another's place in the same breath (the composer
 * opens as the menu it came from closes). The step is then let go and stood
 * again, so the new layer has one of its own: the two are never left to
 * share a step that is already going.
 */
import { hashOf, parseRoute, route, sameRoute } from './state.ts';

const layers: Array<() => void> = [];
/** The step is being taken away by the page, and the popstate of that walk is yet to come: it is the page's own doing, not a layer walked off. */
let dropping = false;
/** Where the page stands once the step is gone. */
let stood = '';
/**
 * The address of the entry the step was stood over, which is where a walk off
 * the step lands.
 */
let beneath = '';

/** Stand a step over the entry the page is on. */
function stand(): void {
  beneath = location.href;
  history.pushState({ layer: true }, '');
}

window.addEventListener('popstate', () => {
  const gone = dropping;
  dropping = false;
  if (!gone) {
    /**
     * Not every popstate is a walk off the step. A fragment navigation fires
     * one too, before its hashchange: a link followed while the layer is open
     * (the phone's menu), or `go()` from inside a sheet. By then the page is
     * at another address, since a navigation is what moves it; a walk lands
     * where the page stood when the step was stood. The step of a layer the
     * page went on from under is left where it is, to go with the layer's
     * release, and the navigation is the page's own to finish.
     */
    if (!layers.length || location.href !== beneath) return;
    // Walked off by the browser: the hashchange of that walk is yet to come, so the route is still where the page stood.
    const top = layers.pop()!;
    stood = hashOf(route.value);
    top();
    // One still open beneath it keeps a step of its own.
    if (layers.length) stand();
  }
  // The page may have moved on under the layer: the step goes, the address stays.
  if (!sameRoute(parseRoute(location.hash), route.value)) history.replaceState(history.state, '', stood);
  // A layer stood since the step was let go, too late to share it (see the head of the file): it has one again.
  if (gone && layers.length) stand();
});

/** Whether a layer is open: Esc is the top one's to close, and not the page's behind it. */
export const layered = (): boolean => layers.length > 0;

/**
 * Whether the page stands on a layer's step, with the layer on its way out: a
 * place the page goes to from there (`go`, in state.ts) takes the step's
 * place. A step left under the new place would be walked back onto later as
 * an entry that shows nothing new, and the release below would find no step
 * of its own to take away.
 */
export const onStep = (): boolean => layers.length > 0 && Boolean(history.state?.layer);

/** Stand a step in the history for as long as a layer is shown; walking back onto it closes the layer through `close`. */
export function pushLayer(close: () => void): () => void {
  // While a step is going, the layer registered now is given one when that walk lands (the popstate above).
  if (layers.length === 0 && !dropping) stand();
  layers.push(close);
  return () => {
    const at = layers.lastIndexOf(close);
    if (at < 0) return;
    layers.splice(at, 1);
    // Only while the step is still the current entry: the page may have navigated from under the layer since. A step already going needs no second walk.
    if (layers.length === 0 && !dropping && history.state?.layer) {
      dropping = true;
      stood = location.hash;
      history.back();
    }
  };
}
