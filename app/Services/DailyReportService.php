<?php

namespace App\Services;

use App\Mail\DailyReportMail;
use App\Models\CashSession;
use App\Models\Customer;
use App\Models\DailyReport;
use App\Models\Expense;
use App\Models\Product;
use App\Models\Purchase;
use App\Models\Sale;
use App\Models\SaleReturn;
use App\Models\Setting;
use App\Models\User;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Throwable;

class DailyReportService
{
    /** Build the PDF for one day (sales, returns, profit, expenses, purchases, cash, stock), store it, and email it to every Super Admin. */
    public function generate(Carbon $day, bool $sendMail = true): DailyReport
    {
        $day = $day->copy()->startOfDay();
        $next = $day->copy()->addDay();
        $settings = Setting::shop();
        $sales = Sale::onDate($day)->counted()->with('items')->orderBy('sold_at')->get();
        $items = $sales->flatMap->items;
        $returns = SaleReturn::whereBetween('created_at', [$day, $next])->get();
        $expenses = Expense::with('category')->whereDate('date', $day)->get();
        $purchases = Purchase::with('supplier')->whereDate('date', $day)->get();
        $low = (float) $settings['lowStockAlert'];

        $total = (float) $sales->sum('total');
        $tax = (float) $sales->sum('tax');
        $refunds = (float) $returns->sum('amount');
        $cogs = (float) $items->sum(fn ($i) => $i->cost * $i->quantity);
        $spent = (float) $expenses->sum('amount');

        $data = [
            'shop' => $settings['storeName'] ?: config('app.name'),
            'day' => $day,
            // Amounts are stored in USD and shown in the shop currency chosen in System Settings.
            'currency' => $settings['currency'],
            'rate' => self::rate($settings),
            'count' => $sales->count(),
            'items' => round((float) $items->sum('quantity'), 3),
            'subtotal' => (float) $sales->sum('subtotal'),
            'discount' => (float) $sales->sum('discount'),
            'service' => (float) $sales->sum('service'),
            'tax' => $tax,
            'total' => $total,
            'refunds' => $refunds,
            'returnsCount' => $returns->count(),
            'netSales' => $total - $refunds,
            'cogs' => $cogs,
            'grossProfit' => $total - $tax - $cogs,
            'expensesTotal' => $spent,
            'netProfit' => $total - $tax - $cogs - $refunds - $spent,
            'byPayment' => $sales->groupBy('payment_method')->map(fn ($g) => ['count' => $g->count(), 'total' => (float) $g->sum('total')])->sortKeys(),
            'byCashier' => $sales->groupBy(fn ($s) => $s->cashier ?: 'Unknown')->map(fn ($g) => ['count' => $g->count(), 'total' => (float) $g->sum('total')])->sortByDesc('total'),
            'topProducts' => $items->groupBy('name')->map(fn ($g, $name) => (object) ['name' => $name, 'qty' => $g->sum('quantity'), 'amount' => $g->sum('line_total')])
                ->sortByDesc('qty')->take(10)->values(),
            'returns' => $returns,
            'expenses' => $expenses,
            'purchases' => $purchases,
            'cashSessions' => CashSession::where('opened_at', '<', $next)->where(fn ($q) => $q->whereNull('closed_at')->orWhere('closed_at', '>=', $day))->orderBy('opened_at')->get(),
            'newCustomers' => Customer::whereBetween('created_at', [$day, $next])->count(),
            'lowStock' => Product::whereRaw('stock <= COALESCE(alert_qty, ?)', [$low])->orderBy('stock')->limit(25)->get(),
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

    /** 1 USD in the shop currency (System Settings rate, else the default rate). */
    public static function rate(array $settings): float
    {
        $code = $settings['currency'];
        $rate = (float) ($settings['exchangeRates'][$code] ?? config('pos.default_rates')[$code] ?? 1);

        return $code === config('pos.base_currency') || $rate <= 0 ? 1.0 : $rate;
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
