import { btn, Card, Empty, Page } from '@/components/pos/kit';
import { notificationStore, useNotifications } from '@/lib/pos-store';
import { cn } from '@/lib/utils';
import { Check, Trash2 } from 'lucide-react';

export default function Notifications() {
    const items = useNotifications();
    const set = (fn) => notificationStore.set((s) => ({ items: fn(s.items) }));
    return (
        <Page
            title="Notifications"
            actions={
                items.some((n) => n.unread) && (
                    <button type="button" className={btn.outline} onClick={() => set((xs) => xs.map((n) => ({ ...n, unread: false })))}>
                        <Check className="size-4" /> Mark all read
                    </button>
                )
            }
        >
            <Card>
                {items.length ? (
                    <ul className="divide-border divide-y">
                        {items.map((n) => (
                            <li key={n.id} className={cn('flex items-start gap-3 px-5 py-4', n.unread && 'bg-primary/5')}>
                                <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', n.unread ? 'bg-primary' : 'bg-transparent')} />
                                <div className="min-w-0 flex-1">
                                    <p className="font-medium">{n.title}</p>
                                    <p className="text-muted-foreground text-sm">{n.body}</p>
                                    <p className="text-muted-foreground mt-1 text-xs">{n.time}</p>
                                </div>
                                {n.unread && (
                                    <button
                                        type="button"
                                        className={btn.icon}
                                        onClick={() => set((xs) => xs.map((x) => (x.id === n.id ? { ...x, unread: false } : x)))}
                                        aria-label="Mark read"
                                    >
                                        <Check className="size-4" />
                                    </button>
                                )}
                                <button
                                    type="button"
                                    className={btn.danger}
                                    onClick={() => set((xs) => xs.filter((x) => x.id !== n.id))}
                                    aria-label="Delete"
                                >
                                    <Trash2 className="size-4" />
                                </button>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <Empty>You're all caught up.</Empty>
                )}
            </Card>
        </Page>
    );
}
