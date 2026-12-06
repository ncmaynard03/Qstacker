import { Show } from "solid-js";
import { state } from "../state/state.ts";
import { href } from "../state/router.ts";
import "../styling/settings.css";

function clearLocalData() {
    if (!window.confirm("Clear all local data? You'll be logged out.")) return;
    Object.keys(localStorage)
        .filter(k => k.startsWith('qstacker_'))
        .forEach(k => localStorage.removeItem(k));
    window.location.replace(window.location.pathname + '#/');
    window.location.reload();
}

function maskId(id: string) {
    return id.length > 8 ? `${id.slice(0, 4)}…${id.slice(-4)}` : id;
}

export default function Settings() {
    return (
        <div class="settings">
            <div class="settings-card">
                <a class="back-link" href={href('/')}>
                    <span aria-hidden="true">‹</span> Back
                </a>
                <h1>Settings</h1>

                <section class="settings-section">
                    <h2>Spotify</h2>
                    <a class="settings-row" href={href('/settings/client-id')}>
                        <div class="settings-row-text">
                            <span class="settings-row-title">Client ID</span>
                            <span class="settings-row-detail">
                                <Show when={state.clientId()} fallback="Not set">
                                    {maskId(state.clientId())}
                                </Show>
                            </span>
                        </div>
                        <span class="settings-row-chevron" aria-hidden="true">›</span>
                    </a>
                </section>

                <section class="settings-section">
                    <h2>Data</h2>
                    <button type="button" class="settings-row settings-row-button" onClick={clearLocalData}>
                        <div class="settings-row-text">
                            <span class="settings-row-title settings-danger">Clear local data</span>
                            <span class="settings-row-detail">You will be logged out and your ClientID will be removed</span>
                        </div>
                    </button>
                </section>
            </div>
        </div>
    );
}
