import {createSignal} from "solid-js";

export const MOBILE_QUERY = '(max-width: 850px)';

export type MobileTab = 'browse' | 'stage' | 'queue';
export type BrowseLevel = 'playlists' | 'tracks';

const KEYS = {
    tab: 'qstacker_mobile_tab',
    level: 'qstacker_browse_level',
};

const TABS: MobileTab[] = ['browse', 'stage', 'queue'];
const TOAST_MS = 4000;

function readTab(): MobileTab {
    const v = localStorage.getItem(KEYS.tab) as MobileTab | null;
    return v && TABS.includes(v) ? v : 'browse';
}

const media = window.matchMedia(MOBILE_QUERY);
const [isMobile, setIsMobile] = createSignal(media.matches);
media.addEventListener('change', (e) => setIsMobile(e.matches));

const [tab, setTabRaw] = createSignal<MobileTab>(readTab());
const [browseLevel, setBrowseLevelRaw] = createSignal<BrowseLevel>(
    localStorage.getItem(KEYS.level) === 'tracks' ? 'tracks' : 'playlists'
);
const [toast, setToast] = createSignal<{ count: number } | null>(null);

let toastTimer: ReturnType<typeof setTimeout> | undefined;

function setTab(next: MobileTab) {
    localStorage.setItem(KEYS.tab, next);
    setTabRaw(next);
    if (next === 'stage') dismissToast();
}

function setBrowseLevel(next: BrowseLevel) {
    localStorage.setItem(KEYS.level, next);
    setBrowseLevelRaw(next);
}

function notifyAdded(count: number) {
    if (!isMobile() || count <= 0 || tab() === 'stage') return;
    clearTimeout(toastTimer);
    setToast(t => ({count: (t?.count ?? 0) + count}));
    toastTimer = setTimeout(() => setToast(null), TOAST_MS);
}

function dismissToast() {
    clearTimeout(toastTimer);
    setToast(null);
}

export const mobileNav = {
    isMobile,
    tab,
    setTab,
    browseLevel,
    setBrowseLevel,
    toast,
    notifyAdded,
    dismissToast,
};
