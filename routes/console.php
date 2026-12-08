<?php

use App\Models\User;
use App\Services\DailyReportService;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Artisan::command('pos:daily-report {--date= : Day to report (Y-m-d), defaults to yesterday} {--no-mail : Save the PDF without emailing it}', function (DailyReportService $service) {
    try {
        $day = $this->option('date') ? Carbon::createFromFormat('Y-m-d', $this->option('date'))->startOfDay() : today()->subDay();
    } catch (Throwable) {
        $this->error('Use --date=YYYY-MM-DD');

        return 1;
    }
    $report = $service->generate($day, ! $this->option('no-mail'));
    $this->info("Report for {$day->toDateString()}: {$report->sales_count} sales, total {$report->total}, saved to {$report->path}".($report->emailed_at ? ', emailed.' : '.'));

    return 0;
})->purpose('Generate the daily sales PDF and email it to the Super Admin');

Artisan::command('pos:make-super-admin {email}', function (string $email) {
    $user = User::where('email', $email)->first();
    if (! $user) {
        $this->error("No user with email {$email}. Register the account first.");

        return 1;
    }
    $user->forceFill(['role' => User::ROLE_SUPER_ADMIN])->save();
    $this->info("{$user->name} is now the Super Admin.");

    return 0;
})->purpose('Give an existing user the Super Admin role');

// Every night at midnight: report for the day that just ended.
Schedule::command('pos:daily-report')->dailyAt('00:00')->withoutOverlapping();
