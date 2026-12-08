<?php

namespace App\Services;

use App\Mail\DailyReportMail;
use App\Models\DailyReport;
use App\Models\Sale;
use App\Models\SaleItem;
use App\Models\User;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Throwable;

class DailyReportService
{
    /** Build the PDF for one day, store it, and (optionally) email it to every Super Admin. */
    public function generate(Carbon $day, bool $sendMail = true): DailyReport
    {
        $day = $day->copy()->startOfDay();
        $sales = Sale::onDate($day)->with('user:id,name')->orderBy('sold_at')->get();
        $saleIds = $sales->pluck('id');

        $data = [
            'shop' => config('app.name'),
            'day' => $day,
            'currency' => $sales->first()->currency ?? 'USD',
            'count' => $sales->count(),
            'items' => (int) $sales->sum('items_count'),
            'subtotal' => (float) $sales->sum('subtotal'),
            'discount' => (float) $sales->sum('discount'),
            'service' => (float) $sales->sum('service'),
            'tax' => (float) $sales->sum('tax'),
            'total' => (float) $sales->sum('total'),
            'byPayment' => $sales->groupBy('payment_method')->map(fn ($g) => ['count' => $g->count(), 'total' => (float) $g->sum('total')])->sortKeys(),
            'byCashier' => $sales->groupBy(fn ($s) => $s->user->name ?? 'Unknown')->map(fn ($g) => ['count' => $g->count(), 'total' => (float) $g->sum('total')])->sortByDesc('total'),
            'topProducts' => SaleItem::whereIn('sale_id', $saleIds)
                ->selectRaw('name, SUM(quantity) as qty, SUM(line_total) as amount')
                ->groupBy('name')->orderByDesc('qty')->limit(10)->get(),
            'sales' => $sales,
            'generatedAt' => now(),
        ];

        $path = 'reports/daily-'.$day->toDateString().'.pdf';
        Storage::disk('local')->put($path, Pdf::loadView('reports.daily', $data)->setPaper('a4')->output());

        $report = DailyReport::updateOrCreate(
            ['report_date' => $day->toDateString()],
            ['path' => $path, 'sales_count' => $data['count'], 'total' => $data['total']],
        );

        if ($sendMail) {
            $this->email($report);
        }

        return $report;
    }

    private function email(DailyReport $report): void
    {
        $owners = User::where('role', User::ROLE_SUPER_ADMIN)->pluck('email');
        if ($owners->isEmpty()) {
            Log::warning('Daily report not emailed: no Super Admin user exists.', ['date' => $report->report_date->toDateString()]);

            return;
        }
        try {
            Mail::to($owners->all())->send(new DailyReportMail($report));
            $report->update(['emailed_at' => now()]);
        } catch (Throwable $e) {
            // The PDF is still saved and downloadable; only the email failed.
            Log::error('Daily report email failed: '.$e->getMessage(), ['date' => $report->report_date->toDateString()]);
        }
    }
}
