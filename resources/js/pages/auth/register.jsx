import InputError from '@/components/common/input-error';
import PasswordInput from '@/components/common/password-input';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import AuthLayout from '@/layouts/auth-layout';
import { useSettings } from '@/lib/pos-store';
import { Head, Link, useForm } from '@inertiajs/react';
import { LoaderCircle } from 'lucide-react';

const labelCls = 'text-xs font-semibold tracking-wide uppercase';
export default function Register() {
    const { storeName } = useSettings();
    const { data, setData, post, processing, errors, reset } = useForm({
        name: '',
        email: '',
        password: '',
        password_confirmation: '',
    });
    const submit = (e) => {
        e.preventDefault();
        post(route('register'), {
            onFinish: () => reset('password', 'password_confirmation'),
        });
    };
    return (
        <AuthLayout title="Create your account" description={`Get started with ${storeName} in a minute`}>
            <Head title="Register" />
            <form className="flex flex-col gap-4" onSubmit={submit}>
                <div className="grid gap-2">
                    <Label htmlFor="name" className={labelCls}>
                        Full name
                    </Label>
                    <Input
                        id="name"
                        type="text"
                        required
                        autoFocus
                        tabIndex={1}
                        autoComplete="name"
                        className="h-10"
                        value={data.name}
                        onChange={(e) => setData('name', e.target.value)}
                        disabled={processing}
                        placeholder="Enter your full name"
                    />
                    <InputError message={errors.name} />
                </div>

                <div className="grid gap-2">
                    <Label htmlFor="email" className={labelCls}>
                        Email
                    </Label>
                    <Input
                        id="email"
                        type="email"
                        required
                        tabIndex={2}
                        autoComplete="email"
                        className="h-10"
                        value={data.email}
                        onChange={(e) => setData('email', e.target.value)}
                        disabled={processing}
                        placeholder="Enter your email"
                    />
                    <InputError message={errors.email} />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                    <div className="grid content-start gap-2">
                        <Label htmlFor="password" className={labelCls}>
                            Password
                        </Label>
                        <PasswordInput
                            id="password"
                            required
                            tabIndex={3}
                            autoComplete="new-password"
                            className="h-10"
                            value={data.password}
                            onChange={(e) => setData('password', e.target.value)}
                            disabled={processing}
                            placeholder="••••••••"
                        />
                        <InputError message={errors.password} />
                    </div>
                    <div className="grid content-start gap-2">
                        <Label htmlFor="password_confirmation" className={labelCls}>
                            Confirm password
                        </Label>
                        <PasswordInput
                            id="password_confirmation"
                            required
                            tabIndex={4}
                            autoComplete="new-password"
                            className="h-10"
                            value={data.password_confirmation}
                            onChange={(e) => setData('password_confirmation', e.target.value)}
                            disabled={processing}
                            placeholder="••••••••"
                        />
                        <InputError message={errors.password_confirmation} />
                    </div>
                </div>

                <Button type="submit" className="mt-1 h-10 w-full" tabIndex={5} disabled={processing}>
                    {processing && <LoaderCircle className="size-4 animate-spin" />}
                    Create account
                </Button>

                <p className="text-muted-foreground text-center text-sm">
                    Already have an account?{' '}
                    <Link href={route('login')} className="text-primary font-medium hover:underline" tabIndex={6}>
                        Sign in instead
                    </Link>
                </p>
            </form>
        </AuthLayout>
    );
}
