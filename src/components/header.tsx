import {Show} from "solid-js";
import {href, route} from "../state/router.ts";
import SvgIcon from "./svg-icon.tsx";
import "../styling/header.css";

const LOGO = `${import.meta.env.BASE_URL}logo.svg`;

export default function Header(props: {
    loggedIn: boolean;
    displayName?: string;
    canLogIn: boolean;
    onLogin: () => void;
    onLogout: () => void;
}) {
    const inSettings = () => route().startsWith('/settings');

    return (
        <header class="header">
            <a class="header-brand" href={href('/')} title="Home" aria-label="qstacker home">
                <img class="header-logo" src={LOGO} alt=""/>
                <span class="header-name" aria-hidden="true">stacker</span>
            </a>
            <div class="header-actions">
                <Show when={props.loggedIn && props.displayName}>
                    <span class="header-user">{props.displayName}</span>
                </Show>
                <a
                    class="header-button"
                    classList={{active: inSettings()}}
                    href={href('/settings')}
                    aria-current={inSettings() ? 'page' : undefined}
                >
                    <SvgIcon name="settings"/>
                    <span class="header-button-label">Settings</span>
                </a>
                <Show
                    when={props.loggedIn}
                    fallback={
                        <button class="primary" onClick={props.onLogin} disabled={!props.canLogIn}>
                            Log in
                        </button>
                    }
                >
                    <button onClick={props.onLogout}>Log out</button>
                </Show>
            </div>
        </header>
    );
}
