import {Show, type JSX} from "solid-js";
import {mobileNav, type MobileTab} from "../state/mobile-nav.ts";
import {staging} from "../state/staging.ts";
import {state} from "../state/state.ts";
import PlaylistSidebar from "./playlists.tsx";
import PlaylistItems from "./playlistItems.tsx";
import Stacker from "./stacker.tsx";
import Staged from "./staged.tsx";
import QueueSidebar from "./queue.tsx";

const ICONS: Record<MobileTab, string> = {
    browse: 'M3 5h13v2H3zM3 10h13v2H3zM3 15h8v2H3zM15 13.5v7l5.5-3.5z',
    stage: 'M12 3 2 8l10 5 10-5zM4.2 11.9 2 13l10 5 10-5-2.2-1.1L12 15.8zM4.2 15.9 2 17l10 5 10-5-2.2-1.1L12 19.8z',
    queue: 'M3 6h12v2H3zM3 11h12v2H3zM3 16h8v2H3zM17 11v8l5-4z',
};

const LABELS: Record<MobileTab, string> = {browse: 'Browse', stage: 'Stage', queue: 'Queue'};

function TabPanel(props: { tab: MobileTab; children: JSX.Element }) {
    return (
        <div
            class="mobile-panel"
            id={`panel-${props.tab}`}
            role="tabpanel"
            hidden={mobileNav.tab() !== props.tab}
        >
            {props.children}
        </div>
    );
}

function Browse() {
    const atTracks = () => mobileNav.browseLevel() === 'tracks' && !!state.selectedPlaylist();

    return (
        <>
            <div class="browse-level" hidden={atTracks()}>
                <PlaylistSidebar onSelect={() => mobileNav.setBrowseLevel('tracks')}/>
            </div>
            <div class="browse-level browse-tracks" hidden={!atTracks()}>
                <div class="browse-bar">
                    <button
                        class="browse-back"
                        aria-label="Back to playlists"
                        onClick={() => mobileNav.setBrowseLevel('playlists')}
                    >
                        ‹
                    </button>
                    <h2>{state.selectedPlaylist()?.name}</h2>
                </div>
                <div class="browse-rules">
                    <Stacker/>
                </div>
                <PlaylistItems/>
            </div>
        </>
    );
}

function TabBar() {
    const count = () => staging.tracks().length;
    return (
        <nav class="tab-bar" role="tablist" aria-label="Sections">
            {(['browse', 'stage', 'queue'] as MobileTab[]).map((t) => (
                <button
                    class="tab-button"
                    role="tab"
                    aria-selected={mobileNav.tab() === t}
                    aria-controls={`panel-${t}`}
                    classList={{active: mobileNav.tab() === t}}
                    onClick={() => mobileNav.setTab(t)}
                >
                    <span class="tab-icon">
                        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                            <path d={ICONS[t]}/>
                        </svg>
                        <Show when={t === 'stage' && count() > 0}>
                            <span class="tab-badge" aria-label={`${count()} staged`}>
                                {count() > 99 ? '99+' : count()}
                            </span>
                        </Show>
                    </span>
                    <span class="tab-label">{LABELS[t]}</span>
                </button>
            ))}
        </nav>
    );
}

export default function MobileMain() {
    return (
        <div class="mobile-main">
            <div class="mobile-panels">
                <TabPanel tab="browse"><Browse/></TabPanel>
                <TabPanel tab="stage"><Staged/></TabPanel>
                <TabPanel tab="queue"><QueueSidebar/></TabPanel>
            </div>
            <Show when={mobileNav.toast()}>
                {(t) => (
                    <div class="mobile-toast" role="status">
                        <span>Added {t().count} to staged</span>
                        <button onClick={() => mobileNav.setTab('stage')}>View</button>
                        <button aria-label="Dismiss" onClick={() => mobileNav.dismissToast()}>×</button>
                    </div>
                )}
            </Show>
            <TabBar/>
        </div>
    );
}
