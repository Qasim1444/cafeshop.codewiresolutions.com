import { useSettings } from '@/lib/pos-store';
import AppLogoIcon from './app-logo-icon';
export default function AppLogo() {
    const { storeName } = useSettings();
    return (
        <>
            <AppLogoIcon className="size-8" />
            <div className="ml-1 grid flex-1 text-left text-sm">
                <span className="mb-0.5 truncate leading-none font-semibold">{storeName}</span>
            </div>
        </>
    );
}
