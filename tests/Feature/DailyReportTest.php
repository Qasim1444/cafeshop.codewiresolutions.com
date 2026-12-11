<?php

namespace Tests\Feature;

use App\Mail\DailyReportMail;
use App\Models\DailyReport;
use App\Models\Expense;
use App\Models\Sale;
use App\Models\User;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class DailyReportTest extends TestCase
{
    use RefreshDatabase;

    private function saleOn(string $datetime, User $cashier, float $total): Sale
    {
        $sale = Sale::create([
            'reference' => (string) random_int(1000, 999999), 'user_id' => $cashier->id, 'payment_method' => 'cash',
            'currency' => 'USD', 'subtotal' => $total, 'total' => $total, 'items_count' => 1, 'sold_at' => $datetime,
        ]);
        $sale->items()->create(['name' => 'Cola', 'unit_price' => $total, 'quantity' => 1, 'line_total' => $total]);

        return $sale;
    }

    public function test_command_at_2359_builds_todays_pdf_and_emails_super_admins(): void
    {
        Storage::fake('local');
        Mail::fake();
        $this->travelTo('2026-12-08 23:59:00');
        $owner = User::factory()->superAdmin()->create();
        $cashier = User::factory()->create();
        $this->saleOn('2026-12-07 23:30:00', $cashier, 99); // yesterday: not in today's report
        $this->saleOn('2026-12-08 10:00:00', $cashier, 20);
        $this->saleOn('2026-12-08 23:58:00', $cashier, 5.5);
        Expense::create(['date' => '2026-12-08', 'amount' => 3, 'method' => 'cash']);

        $this->artisan('pos:daily-report')->assertSuccessful();

        $report = DailyReport::sole();
        $this->assertSame('2026-12-08', $report->report_date->toDateString());
        $this->assertSame(2, $report->sales_count);
        $this->assertEquals(25.5, (float) $report->total);
        $this->assertNotNull($report->emailed_at);
        Storage::disk('local')->assertExists('reports/daily-2026-12-08.pdf');
        $this->assertStringStartsWith('%PDF', Storage::disk('local')->get('reports/daily-2026-12-08.pdf'));
        Mail::assertSent(DailyReportMail::class, fn ($m) => $m->hasTo($owner->email) && ! $m->hasTo($cashier->email));
    }

    public function test_report_is_still_saved_when_there_is_no_super_admin(): void
    {
        Storage::fake('local');
        Mail::fake();

        $this->artisan('pos:daily-report', ['--date' => '2026-12-01'])->assertSuccessful();

        $this->assertNull(DailyReport::sole()->emailed_at);
        Mail::assertNothingSent();
    }

    public function test_report_is_emailed_at_2359_and_rebuilt_quietly_after_midnight(): void
    {
        $events = collect(app(Schedule::class)->events())->filter(fn ($e) => str_contains($e->command, 'pos:daily-report'));

        $this->assertSame(['59 23 * * *', '5 0 * * *'], $events->pluck('expression')->values()->all());
        $this->assertStringContainsString('--no-mail', $events->last()->command);
    }

    public function test_only_super_admin_can_list_and_download_reports(): void
    {
        Storage::fake('local');
        Storage::disk('local')->put('reports/daily-2026-12-08.pdf', '%PDF-test');
        $report = DailyReport::create(['report_date' => '2026-12-08', 'path' => 'reports/daily-2026-12-08.pdf', 'sales_count' => 1, 'total' => 5]);

        $this->get('/reports/daily')->assertRedirect('/login');
        $this->actingAs(User::factory()->create())->get('/reports/daily')->assertForbidden();
        $this->actingAs(User::factory()->create())->get("/reports/daily/{$report->id}/download")->assertForbidden();

        $owner = User::factory()->superAdmin()->create();
        $this->actingAs($owner)->get('/reports/daily')->assertOk();
        $this->actingAs($owner)->get("/reports/daily/{$report->id}/download")->assertOk()->assertDownload('daily-report-2026-12-08.pdf');
    }
}
