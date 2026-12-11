import { btn, Card, Field, inputCls, Page } from '@/components/pos/kit';
import { Link, useForm } from '@inertiajs/react';
import { ArrowLeft, KeyRound, LayoutGrid, Link2 } from 'lucide-react';
import { useState } from 'react';

/** Same rule as the server: small letters, numbers and dashes. */
const slugify = (v) =>
    v
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[^\w\s-]/g, '')
        .trim()
        .replace(/[\s_-]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 50);

/**
 * Create or edit a module (Super Admin). Name, slug and sidebar group; records get ready-made
 * fields (title, details, amount, date). The slug is fixed once created: it is the page address
 * and part of the permission names.
 */
export default function ModuleForm({ module, groups }) {
    const isEdit = Boolean(module);
    const { data, setData, post, put, processing, errors } = useForm({
        name: module?.name ?? '',
        slug: module?.slug ?? '',
        group: module?.group ?? 'Custom modules',
        description: module?.description ?? '',
    });
    const [slugTouched, setSlugTouched] = useState(isEdit);
    const slug = data.slug || slugify(data.name);
    const key = `custom_${slug.replaceAll('-', '_')}`;

    const setName = (v) => {
        setData((d) => ({ ...d, name: v, slug: slugTouched ? d.slug : slugify(v) }));
    };
    const submit = (e) => {
        e.preventDefault();
        if (isEdit) put(`/modules/${module.id}`);
        else post('/modules');
    };
    const err = (k) => errors[k] && <span className="text-destructive block text-xs">{errors[k]}</span>;

    return (
        <Page
            title={isEdit ? `Edit ${module.name}` : 'New module'}
            description={
                isEdit ? 'Change the name, group or description.' : 'It appears in the sidebar and on the Permissions page as soon as you save.'
            }
            actions={
                <Link href="/modules" className={btn.outline}>
                    <ArrowLeft className="size-4" /> Back to modules
                </Link>
            }
        >
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
                <Card className="p-5 sm:p-6">
                    <form onSubmit={submit} className="space-y-5" noValidate>
                        <Field label="Module name *">
                            <input
                                className={inputCls}
                                maxLength={80}
                                value={data.name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="e.g. Repairs"
                                autoFocus
                                required
                            />
                            {err('name')}
                        </Field>

                        <Field
                            label="Slug *"
                            hint={
                                isEdit
                                    ? "The slug can't be changed: it is the page address and part of the permission names."
                                    : 'Small letters, numbers and dashes. Filled in from the name; you can change it now, not later.'
                            }
                        >
                            <div className="flex">
                                <span className="border-input bg-muted text-muted-foreground inline-flex items-center rounded-s-lg border border-e-0 px-3 font-mono text-sm">
                                    /m/
                                </span>
                                <input
                                    className={`${inputCls} rounded-s-none font-mono`}
                                    maxLength={50}
                                    value={data.slug}
                                    disabled={isEdit}
                                    onChange={(e) => {
                                        setSlugTouched(true);
                                        setData('slug', slugify(e.target.value));
                                    }}
                                    placeholder="repairs"
                                />
                            </div>
                            {err('slug')}
                        </Field>

                        <Field label="Sidebar group" hint="Modules with the same group are listed together in the sidebar.">
                            <input
                                className={inputCls}
                                list="module-groups"
                                maxLength={60}
                                value={data.group}
                                onChange={(e) => setData('group', e.target.value)}
                            />
                            <datalist id="module-groups">
                                {groups.map((g) => (
                                    <option key={g} value={g} />
                                ))}
                            </datalist>
                            {err('group')}
                        </Field>

                        <Field label="Description">
                            <textarea
                                rows={3}
                                maxLength={255}
                                className={`${inputCls} h-auto py-2`}
                                value={data.description}
                                onChange={(e) => setData('description', e.target.value)}
                                placeholder="What this module is for (shown on its page)"
                            />
                            {err('description')}
                        </Field>

                        <div className="flex justify-end gap-2 pt-2">
                            <Link href="/modules" className={btn.outline}>
                                Cancel
                            </Link>
                            <button type="submit" className={btn.primary} disabled={processing || !data.name.trim()}>
                                {processing ? 'Saving…' : isEdit ? 'Save module' : 'Create module'}
                            </button>
                        </div>
                    </form>
                </Card>

                {/* Live preview of what gets created */}
                <Card className="h-fit space-y-4 p-5">
                    <p className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">Preview</p>
                    <div className="flex items-center gap-3">
                        <span className="bg-primary/10 text-primary flex size-10 items-center justify-center rounded-lg">
                            <LayoutGrid className="size-5" />
                        </span>
                        <div className="min-w-0">
                            <p className="truncate font-semibold">{data.name || 'Module name'}</p>
                            <p className="text-muted-foreground truncate text-xs">Sidebar → {data.group || 'Custom modules'}</p>
                        </div>
                    </div>
                    <p className="flex items-center gap-2 text-sm">
                        <Link2 className="text-muted-foreground size-4 shrink-0" />
                        <span className="truncate font-mono text-xs">/m/{slug || '…'}</span>
                    </p>
                    <div className="text-sm">
                        <p className="mb-1.5 flex items-center gap-2">
                            <KeyRound className="text-muted-foreground size-4" /> Permissions
                        </p>
                        <ul className="text-muted-foreground space-y-0.5 ps-6 font-mono text-xs">
                            {['view', 'create', 'edit', 'delete'].map((a) => (
                                <li key={a} className="truncate">
                                    {slug ? `${key}.${a}` : `….${a}`}
                                </li>
                            ))}
                        </ul>
                    </div>
                    <p className="text-muted-foreground border-border border-t pt-3 text-xs">
                        Records have: <span className="text-foreground font-medium">Title, Details, Amount, Date</span>. Admins can use it until you
                        untick it on the Permissions page.
                    </p>
                </Card>
            </div>
        </Page>
    );
}
