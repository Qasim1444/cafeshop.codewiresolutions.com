import HeadingSmall from '@/components/common/heading-small';
import InputError from '@/components/common/input-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import AppLayout from '@/layouts/app-layout';
import SettingsLayout from '@/layouts/settings/layout';
import { Transition } from '@headlessui/react';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import { Camera, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
const breadcrumbs = [
    {
        title: 'Profile settings',
        href: '/settings/profile',
    },
];
export default function Profile({ mustVerifyEmail, status, canChangeEmail }) {
    const { auth } = usePage().props;
    const { data, setData, patch, errors, processing, recentlySuccessful } = useForm({
        name: auth.user.name,
        email: auth.user.email,
    });
    const submit = (e) => {
        e.preventDefault();
        patch(route('profile.update'));
    };
    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Profile settings" />

            <SettingsLayout>
                <ProfilePicture user={auth.user} />

                <div className="space-y-6">
                    <HeadingSmall
                        title="Profile information"
                        description={
                            canChangeEmail ? 'Update your name and email address' : 'Update your name. Your login email is managed by the shop owner.'
                        }
                    />

                    <form onSubmit={submit} className="space-y-6">
                        <div className="grid gap-2">
                            <Label htmlFor="name">Name</Label>

                            <Input
                                id="name"
                                className="mt-1 block w-full"
                                value={data.name}
                                onChange={(e) => setData('name', e.target.value)}
                                required
                                autoComplete="name"
                                placeholder="Full name"
                            />

                            <InputError className="mt-2" message={errors.name} />
                        </div>

                        <div className="grid gap-2">
                            <Label htmlFor="email">Email address</Label>

                            <Input
                                id="email"
                                type="email"
                                className="mt-1 block w-full"
                                value={data.email}
                                onChange={(e) => setData('email', e.target.value)}
                                disabled={!canChangeEmail}
                                required
                                autoComplete="username"
                                placeholder="Email address"
                            />

                            <InputError className="mt-2" message={errors.email} />
                        </div>

                        {mustVerifyEmail && auth.user.email_verified_at === null && (
                            <div>
                                <p className="mt-2 text-sm text-neutral-800">
                                    Your email address is unverified.
                                    <Link
                                        href={route('verification.send')}
                                        method="post"
                                        as="button"
                                        className="rounded-md text-sm text-neutral-600 underline hover:text-neutral-900 focus:ring-2 focus:ring-offset-2 focus:outline-hidden"
                                    >
                                        Click here to re-send the verification email.
                                    </Link>
                                </p>

                                {status === 'verification-link-sent' && (
                                    <div className="mt-2 text-sm font-medium text-green-600">
                                        A new verification link has been sent to your email address.
                                    </div>
                                )}
                            </div>
                        )}

                        <div className="flex items-center gap-4">
                            <Button disabled={processing}>Save</Button>

                            <Transition
                                show={recentlySuccessful}
                                enter="transition ease-in-out"
                                enterFrom="opacity-0"
                                leave="transition ease-in-out"
                                leaveTo="opacity-0"
                            >
                                <p className="text-sm text-neutral-600">Saved</p>
                            </Transition>
                        </div>
                    </form>
                </div>
            </SettingsLayout>
        </AppLayout>
    );
}

/** Profile picture: JPG, PNG or WEBP up to 2 MB, shown in the top bar. */
function ProfilePicture({ user }) {
    const fileRef = useRef(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const initials = user.name
        .split(' ')
        .map((p) => p[0])
        .join('')
        .slice(0, 2)
        .toUpperCase();
    const upload = (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return setError('Use a JPG, PNG or WEBP image.');
        if (file.size > 2 * 1024 * 1024) return setError('The picture must be 2 MB or smaller.');
        setError('');
        setBusy(true);
        router.post(
            route('profile.avatar'),
            { avatar: file },
            {
                forceFormData: true,
                preserveScroll: true,
                onError: (errs) => setError(errs.avatar ?? 'Upload failed'),
                onFinish: () => setBusy(false),
            },
        );
    };
    const remove = () => confirm('Remove your profile picture?') && router.delete(route('profile.avatar.destroy'), { preserveScroll: true });

    return (
        <div className="mb-10 space-y-4">
            <HeadingSmall title="Profile picture" description="Shown in the top bar next to your name" />
            <div className="flex items-center gap-5">
                {user.avatar ? (
                    <img src={user.avatar} alt={user.name} className="size-20 rounded-full object-cover" />
                ) : (
                    <span className="bg-primary text-primary-foreground flex size-20 items-center justify-center rounded-full text-2xl font-semibold">
                        {initials}
                    </span>
                )}
                <div className="flex flex-wrap gap-2">
                    <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={upload} />
                    <Button type="button" variant="outline" disabled={busy} onClick={() => fileRef.current?.click()}>
                        <Camera className="size-4" /> {busy ? 'Uploading…' : user.avatar ? 'Change picture' : 'Upload picture'}
                    </Button>
                    {user.avatar && (
                        <Button type="button" variant="ghost" disabled={busy} onClick={remove}>
                            <Trash2 className="size-4" /> Remove
                        </Button>
                    )}
                </div>
            </div>
            <InputError message={error} />
        </div>
    );
}
