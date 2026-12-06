import {createSignal} from "solid-js";

export type Route = '/' | '/settings' | '/settings/client-id';

const ROUTES: Route[] = ['/', '/settings', '/settings/client-id'];

function readRoute(): Route {
    const path = window.location.hash.replace(/^#/, '') || '/';
    return (ROUTES as string[]).includes(path) ? path as Route : '/';
}

const [route, setRoute] = createSignal<Route>(readRoute());

const sync = () => setRoute(readRoute());
window.addEventListener('hashchange', sync);
window.addEventListener('popstate', sync);

export {route};

export function navigate(to: Route, opts: { replace?: boolean } = {}) {
    if (to === route() && window.location.hash) return;
    const url = window.location.pathname + window.location.search + '#' + to;
    if (opts.replace) window.history.replaceState(null, '', url);
    else window.history.pushState(null, '', url);
    setRoute(to);
}

export const href = (to: Route) => '#' + to;
