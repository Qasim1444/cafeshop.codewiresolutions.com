import { AppContent } from '@/components/app/app-content';
import { AppHeader } from '@/components/app/app-header';
import { AppShell } from '@/components/app/app-shell';
export default function AppHeaderLayout({ children, breadcrumbs }) {
    return (
        <AppShell>
            <AppHeader breadcrumbs={breadcrumbs} />
            <AppContent>{children}</AppContent>
        </AppShell>
    );
}
