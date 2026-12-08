import { useSettings } from '@/lib/pos-store';
import { cn } from '@/lib/utils';
/**
 * The site logo mark set in System Settings: an uploaded image or the text badge.
 * Size it with className (e.g. "size-8"). Pass `settings` to preview unsaved values.
 */
export default function AppLogoIcon({ className, settings }) {
    const saved = useSettings();
    const { logoType, logoImage, logoText, storeName } = settings ?? saved;
    if (logoType === 'image' && logoImage) {
        return <img src={logoImage} alt={storeName} className={cn('size-8 shrink-0 rounded-lg object-contain', className)} />;
    }
    return (
        <span
            className={cn(
                'bg-primary text-primary-foreground relative flex size-8 shrink-0 items-center justify-center rounded-lg text-sm font-extrabold',
                className,
            )}
        >
            {logoText}
            <span className="bg-gold absolute -end-0.5 -top-0.5 size-2.5 rounded-sm" />
        </span>
    );
}
