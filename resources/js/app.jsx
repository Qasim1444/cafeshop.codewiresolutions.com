import { createInertiaApp, router } from '@inertiajs/react';
import { resolvePageComponent } from 'laravel-vite-plugin/inertia-helpers';
import { createRoot } from 'react-dom/client';
import '../css/app.css';
import { initializeTheme } from './hooks/use-appearance';
import { getScreenUser, setScreenUser } from './lib/pos-db';
import { applyBranding, settingsStore, syncSettings } from './lib/pos-store';
const appName = () => settingsStore.get().storeName || import.meta.env.VITE_APP_NAME || 'Laravel';
// Brand color from System Settings, applied now and whenever it is saved.
applyBranding();
settingsStore.subscribe(() => applyBranding());
createInertiaApp({
    title: (title) => (title ? `${title} - ${appName()}` : appName()),
    resolve: (name) => resolvePageComponent(`./pages/${name}.jsx`, import.meta.glob('./pages/**/*.jsx')),
    setup({ el, App, props }) {
        // Shop settings come from Laravel with every page (System Settings saves them in MySQL).
        syncSettings(props.initialPage.props.settings);
        setScreenUser(props.initialPage.props.auth?.user?.id);
        router.on('navigate', (e) => {
            syncSettings(e.detail.page.props.settings);
            setScreenUser(e.detail.page.props.auth?.user?.id);
        });
        // Page forms (profile, admins, permissions) also say which user this screen belongs to.
        router.on('before', (e) => {
            if (getScreenUser()) e.detail.visit.headers = { ...e.detail.visit.headers, 'X-User-Id': String(getScreenUser()) };
        });
        // Coming back to a tab: refresh the user's rights (the Super Admin may have changed them),
        // so buttons for blocked actions disappear without a manual reload.
        let checkedAt = Date.now();
        window.addEventListener('focus', () => {
            if (Date.now() - checkedAt < 15000 || !getScreenUser()) return;
            checkedAt = Date.now();
            router.reload({ only: ['auth'] });
        });
        const root = createRoot(el);
        root.render(<App {...props} />);
    },
    progress: {
        color: '#4B5563',
    },
});
// This will set light / dark mode on load...
initializeTheme();
