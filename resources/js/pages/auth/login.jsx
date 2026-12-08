import InputError from '@/components/common/input-error';
import PasswordInput from '@/components/common/password-input';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import AuthLayout from '@/layouts/auth-layout';
import { useSettings } from '@/lib/pos-store';
import { Head, Link, useForm } from '@inertiajs/react';
import { LoaderCircle } from 'lucide-react';

const labelCls = 'text-xs font-semibold tracking-wide uppercase';
export default function Login({ status, canResetPassword }) {
    const { storeName } = useSettings();
    const { data, setData, post, processing, errors, reset } = useForm({
        email: '',
        password: '',
        remember: false,
    });
    const submit = (e) => {
        e.preventDefault();
        post(route('login'), {
            onFinish: () => reset('password'),
        });
    };
    return (
        <AuthLayout title="Welcome back" description={`Sign in to your ${storeName} account`}>
            <Head title="Log in" />

            {status && <div className="bg-success/10 text-success mb-6 rounded-lg px-4 py-3 text-sm font-medium">{status}</div>}

            <form className="flex flex-col gap-4" onSubmit={submit}>
                <div className="grid gap-2">
                    <Label htmlFor="email" className={labelCls}>
                        Email
                    </Label>
                    <Input
                        id="email"
                        type="email"
                        required
                        autoFocus
                        tabIndex={1}
                        autoComplete="email"
                        className="h-10"
                        value={data.email}
                        onChange={(e) => setData('email', e.target.value)}
                        placeholder="Enter your email"
                    />
                    <InputError message={errors.email} />
                </div>

                <div className="grid gap-2">
                    <div className="flex items-center justify-between gap-2">
                        <Label htmlFor="password" className={labelCls}>
                            Password
                        </Label>
                        {canResetPassword && (
                            <Link href={route('password.request')} className="text-primary text-sm hover:underline" tabIndex={5}>
                                Forgot password?
                            </Link>
                        )}
                    </div>
                    <PasswordInput
                        id="password"
                        required
                        tabIndex={2}
                        autoComplete="current-password"
                        className="h-10"
                        value={data.password}
                        onChange={(e) => setData('password', e.target.value)}
                        placeholder="••••••••"
                    />
                    <InputError message={errors.password} />
                </div>

                <div className="flex items-center gap-3">
                    <Checkbox id="remember" tabIndex={3} checked={data.remember} onCheckedChange={(v) => setData('remember', v === true)} />
                    <Label htmlFor="remember" className="font-normal">
                        Remember me
                    </Label>
                </div>

                <Button type="submit" className="h-10 w-full" tabIndex={4} disabled={processing}>
                    {processing && <LoaderCircle className="size-4 animate-spin" />}
                    Sign in
                </Button>

                <p className="text-muted-foreground text-center text-sm">
                    New to {storeName}?{' '}
                    <Link href={route('register')} className="text-primary font-medium hover:underline" tabIndex={6}>
                        Create an account
                    </Link>
                </p>
            </form>
        </AuthLayout>
    );
}
