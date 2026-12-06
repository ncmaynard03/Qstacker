import {createEffect, createSignal, For, Match, on, onMount, Show, Switch} from 'solid-js';
import {login, logout, handleCallback, isValidClientId} from './network/auth';
import {spotifyApi} from './network/api.ts';
import {state} from './state/state.ts';
import {reportError} from './network/guard.ts';
import NowPlaying from './components/now-playing.tsx';
import './App.css';
import QueueSidebar from "./components/queue.tsx";
import PlaylistSidebar from "./components/playlists.tsx";
import PlaylistItems from "./components/playlistItems.tsx";
import Stacker from "./components/stacker.tsx";
import Staged from "./components/staged.tsx";
import Setup from "./components/setup.tsx";
import Header from "./components/header.tsx";
import Settings from "./components/settings.tsx";
import {navigate, route} from "./state/router.ts";
import {mobileNav} from "./state/mobile-nav.ts";
import MobileMain from "./components/mobile-main.tsx";

export default function App() {
    const [profile, setProfile] = createSignal<any>(null);

    const hasClientId = () => isValidClientId(state.clientId());

    createEffect(() => {
        if (!hasClientId() && route() !== '/settings/client-id') {
            navigate('/settings/client-id', {replace: true});
        }
    });

    createEffect(on(() => state.loggedIn(), (loggedIn) => {
        if (loggedIn) fetchProfile();
        else setProfile(null);
    }));

    onMount(async () => {
        const params = new URLSearchParams(window.location.search);
        const code = params.get('code');
        const authError = params.get('error');

        if (authError) {
            state.setProblem('login', `Spotify login failed: ${authError}`);
            window.history.replaceState({}, '', import.meta.env.BASE_URL);
        }

        if (code) {
            try {
                await handleCallback(code);
                window.history.replaceState({}, '', import.meta.env.BASE_URL);
                state.setLoggedIn(true);
                state.setAuthExpired(false);
            } catch (e) {
                state.setProblem('login', `Login failed: ${e instanceof Error ? e.message : String(e)}`);
            }
        }
    });

    async function fetchProfile() {
        try {
            const me = await spotifyApi.getMe();
            if (state.loggedIn()) setProfile(me);
        } catch (e) {
            reportError('profile', e);
        }
    }

    function startLogin() {
        state.setProblem('login', null);
        login();
    }

    function handleLogout() {
        logout();
        state.setLoggedIn(false);
    }

    return (
        <>
            <Header
                loggedIn={state.loggedIn()}
                displayName={profile()?.display_name}
                canLogIn={hasClientId()}
                onLogin={startLogin}
                onLogout={handleLogout}
            />
            <Switch>
                <Match when={route() === '/settings/client-id' || !hasClientId()}>
                    <Setup/>
                </Match>
                <Match when={route() === '/settings'}>
                    <Settings/>
                </Match>
                <Match when={route() === '/'}>
                    <Show when={state.authExpired() || Object.keys(state.problems()).length > 0}>
                        <div class={"banners"}>
                            <Show when={state.authExpired()}>
                                <p class={"banner"}>Your Spotify session expired. Log in again.</p>
                            </Show>
                            <For each={Object.entries(state.problems())}>
                                {([, message]) => <p class={"banner"}>{message}</p>}
                            </For>
                        </div>
                    </Show>
                    <Show when={!mobileNav.isMobile()} fallback={<MobileMain/>}>
                        <div class={"main"}>
                            <div class={"sidebar"}>
                                <PlaylistSidebar></PlaylistSidebar>
                            </div>
                            <div class={"center"}>
                                <div class={"center-left"}>
                                    <Stacker></Stacker>
                                    <PlaylistItems></PlaylistItems>
                                </div>
                                <div class={"center-right"}>
                                    <Staged></Staged>
                                </div>
                            </div>
                            <div class={"sidebar"}>
                                <QueueSidebar></QueueSidebar>
                            </div>
                        </div>
                    </Show>
                    <div class={"footer"}>
                        <NowPlaying></NowPlaying>
                    </div>
                </Match>
            </Switch>
        </>
    );
}
