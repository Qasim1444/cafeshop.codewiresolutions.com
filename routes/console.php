<?php

use App\Models\User;
use App\Services\DailyReportService;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rules\Password;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Artisan::command('pos:daily-report {--date= : Day to report (Y-m-d), defaults to today} {--no-mail : Save the PDF without emailing it}', function (DailyReportService $service) {
    try {
        $day = $this->option('date') ? Carbon::createFromFormat('Y-m-d', $this->option('date'))->startOfDay() : today();
    } catch (Throwable) {
        $this->error('Use --date=YYYY-MM-DD');

        return 1;
    }
    $report = $service->generate($day, ! $this->option('no-mail'));
    $this->info("Report for {$day->toDateString()}: {$report->sales_count} sales, total {$report->total}, saved to {$report->path}".($report->emailed_at ? ', emailed.' : '.'));

    return 0;
})->purpose('Generate the daily sales PDF and email it to the Super Admin');

// One-time setup: create the shop owner's Super Admin account (asks for name, email and password).
Artisan::command('pos:create-super-admin', function () {
    if (User::where('role', User::ROLE_SUPER_ADMIN)->exists()) {
        $this->error('A Super Admin already exists. Use "Forgot password" on the login page to recover access.');

        return 1;
    }

    $data = [
        'name' => trim((string) $this->ask('Name')),
        'email' => strtolower(trim((string) $this->ask('Email'))),
        'password' => (string) $this->secret('Password (min 8 characters)'),
        'password_confirmation' => (string) $this->secret('Confirm password'),
    ];

    $validator = Validator::make($data, [
        'name' => ['required', 'string', 'max:120'],
        'email' => ['required', 'email', 'max:255', 'unique:users,email'],
        'password' => ['required', 'confirmed', Password::defaults()],
    ]);
    if ($validator->fails()) {
        foreach ($validator->errors()->all() as $error) {
            $this->error($error);
        }

        return 1;
    }

    $user = new User(['name' => $data['name'], 'email' => $data['email'], 'password' => $data['password']]);
    $user->forceFill(['role' => User::ROLE_SUPER_ADMIN, 'is_active' => true, 'email_verified_at' => now()])->save();

    $this->info("Super Admin {$user->name} created. Log in at /login with {$user->email}.");

    return 0;
})->purpose('Create the first Super Admin account (only when none exists)');

// Every night at 23:59 (app timezone): today's report, emailed to the Super Admin.
// Needs the server cron: * * * * * php artisan schedule:run
Schedule::command('pos:daily-report')->dailyAt(config('pos.daily_report_at'))->withoutOverlapping();
// Just after midnight: rebuild yesterday's PDF (no email) so sales made after 23:59 are included in the stored copy.
Schedule::command('pos:daily-report --no-mail', ['--date' => today()->subDay()->toDateString()])->dailyAt('00:05')->withoutOverlapping();
