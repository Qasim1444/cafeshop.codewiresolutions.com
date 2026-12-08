<?php

namespace App\Http\Controllers;

use App\Models\DailyReport;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** Super Admin only (route middleware: can:super-admin). */
class DailyReportController extends Controller
{
    public function index(): Response
    {
        $reports = DailyReport::orderByDesc('report_date')->paginate(30)->through(fn (DailyReport $r) => [
            'id' => $r->id,
            'date' => $r->report_date->toDateString(),
            'sales_count' => $r->sales_count,
            'total' => (float) $r->total,
            'emailed_at' => $r->emailed_at?->toDateTimeString(),
        ]);

        return Inertia::render('reports/daily', ['reports' => $reports]);
    }

    public function download(DailyReport $dailyReport): StreamedResponse
    {
        abort_unless(Storage::disk('local')->exists($dailyReport->path), 404, 'Report file is missing.');

        return Storage::disk('local')->download($dailyReport->path, 'daily-report-'.$dailyReport->report_date->toDateString().'.pdf');
    }
}
