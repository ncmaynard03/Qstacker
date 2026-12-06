import {createSignal, Show} from "solid-js";
import {getClientId, isValidClientId, redirectUri, saveClientId} from "../network/auth.tsx";
import {state} from "../state/state.ts";
import {href, navigate} from "../state/router.ts";
import "../styling/setup.css";

const DASHBOARD_URL = 'https://developer.spotify.com/dashboard';

export default function Setup() {
    const [value, setValue] = createSignal(getClientId());
    const [error, setError] = createSignal('');
    const [copied, setCopied] = createSignal(false);

    const uri = redirectUri();
    const hasExisting = () => isValidClientId(state.clientId());
    const onLocalhost = window.location.hostname === 'localhost';
    const loopbackUrl = window.location.href.replace('//localhost', '//127.0.0.1');

    async function copyUri() {
        try {
            await navigator.clipboard.writeText(uri);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch {
            setError('Copy failed. Select the address and copy it by hand.');
        }
    }

    function save(e: SubmitEvent) {
        e.preventDefault();
        const id = value().trim();
        if (!isValidClientId(id)) {
            setError('A Client ID is 32 characters: digits and the letters a to f.');
            return;
        }
        const firstTime = !hasExisting();
        const changed = saveClientId(id);
        state.setClientId(id);
        if (changed) state.setLoggedIn(false);
        navigate(firstTime ? '/' : '/settings');
    }

    return (
        <div class="setup">
            <div class="setup-card">
                <Show when={hasExisting()}>
                    <a class="back-link" href={href('/settings')}>
                        <span aria-hidden="true">‹</span> Settings
                    </a>
                </Show>
                <h1>Set up qstacker</h1>
                <p>
                    Spotify only allows large corporations to publicly host apps using their API, so you create your own free Spotify app and give qstacker its
                    Client ID. The Client ID and your login stay in this browser and are only sent to Spotify, they are not stored anywhere else.
                </p>

                <Show when={onLocalhost}>
                    <p class="setup-warning">
                        Spotify does not accept localhost as a redirect address. Open this page at{' '}
                        <a href={loopbackUrl}>{loopbackUrl}</a> instead.
                    </p>
                </Show>

                <ol>
                    <li>
                        Open the <a href={DASHBOARD_URL} target="_blank" rel="noopener noreferrer">Spotify developer
                        dashboard</a>, log in and create an app. Name and description can be anything.
                    </li>
                    <li>
                        Add this exact address as a Redirect URI:
                        <div class="setup-uri">
                            <code>{uri}</code>
                            <button type="button" onClick={copyUri}>{copied() ? 'Copied' : 'Copy'}</button>
                        </div>
                    </li>
                    <li>Choose Web API when it asks which APIs you plan to use, accept the terms and save.</li>
                    <li>Open the app's Settings, copy the Client ID and paste it below.</li>
                </ol>

                <p class="setup-note">
                    Spotify requires Premium on the account that owns the app. In development mode,
                    you can share your client ID with up to 5 people by adding them under User Management.
                </p>

                <form class="setup-form" onSubmit={save}>
                    <label for="client-id">Client ID</label>
                    <input
                        id="client-id"
                        type="text"
                        autocomplete="off"
                        spellcheck={false}
                        placeholder="32 character Client ID"
                        value={value()}
                        onInput={(e) => {
                            setValue(e.currentTarget.value);
                            setError('');
                        }}
                    />
                    <Show when={error()}>
                        <p class="setup-error">{error()}</p>
                    </Show>
                    <Show when={hasExisting()}>
                        <p class="setup-note">Changing the Client ID logs you out.</p>
                    </Show>
                    <div class="setup-actions">
                        <button class="primary" type="submit">Save</button>
                        <Show when={hasExisting()}>
                            <button type="button" onClick={() => navigate('/settings')}>Cancel</button>
                        </Show>
                    </div>
                </form>
            </div>
        </div>
    );
}