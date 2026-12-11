@php
    $symbols = ['USD' => '$', 'PKR' => 'Rs ', 'EUR' => '€', 'GBP' => '£', 'AED' => 'AED ', 'SAR' => 'SAR '];
    $sym = $symbols[$currency] ?? $currency.' ';
    // Stored in USD; shown in the shop currency.
    $m = fn ($v) => ((float) $v < 0 ? '− ' : '').$sym.number_format(abs((float) $v) * $rate, 2);
    $q = fn ($v) => rtrim(rtrim(number_format((float) $v, 3), '0'), '.');
@endphp
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <title>Daily report {{ $day->toDateString() }}</title>
    <style>
        * { font-family: DejaVu Sans, sans-serif; }
        body { font-size: 11px; color: #1f2937; margin: 0; }
        h1 { font-size: 20px; margin: 0; }
        h2 { font-size: 13px; margin: 22px 0 8px; padding-bottom: 4px; border-bottom: 1px solid #e5e7eb; }
        .muted { color: #6b7280; }
        .kpis { width: 100%; border-collapse: separate; border-spacing: 6px; margin: 14px -6px 0; }
        .kpis td { background: #f3f4f6; border-radius: 6px; padding: 10px; width: 25%; }
        .kpis .label { color: #6b7280; font-size: 10px; }
        .kpis .value { font-size: 15px; font-weight: bold; margin-top: 2px; }
        table.list { width: 100%; border-collapse: collapse; }
        table.list th { text-align: left; font-size: 10px; color: #6b7280; padding: 5px 6px; border-bottom: 1px solid #e5e7eb; }
        table.list td { padding: 5px 6px; border-bottom: 1px solid #f3f4f6; }
        .r { text-align: right; }
        .neg { color: #b91c1c; }
        .pos { color: #047857; }
        .total-row td { font-weight: bold; border-top: 1px solid #d1d5db; }
        .footer { margin-top: 24px; font-size: 9px; color: #9ca3af; text-align: center; }
    </style>
</head>
<body>
    <h1>{{ $shop }} — Daily report</h1>
    <div class="muted">{{ $day->format('l, d F Y') }} · amounts in {{ $currency }}</div>

    <table class="kpis">
        <tr>
            <td><div class="label">Sales revenue</div><div class="value">{{ $m($total) }}</div></td>
            <td><div class="label">Orders</div><div class="value">{{ $count }}</div></td>
            <td><div class="label">Refunds</div><div class="value neg">{{ $m($refunds) }}</div></td>
            <td><div class="label">Net profit</div><div class="value {{ $netProfit < 0 ? 'neg' : 'pos' }}">{{ $m($netProfit) }}</div></td>
        </tr>
        <tr>
            <td><div class="label">Items sold</div><div class="value">{{ $q($items) }}</div></td>
            <td><div class="label">Average sale</div><div class="value">{{ $m($count ? $total / $count : 0) }}</div></td>
            <td><div class="label">Expenses</div><div class="value">{{ $m($expensesTotal) }}</div></td>
            <td><div class="label">New customers</div><div class="value">{{ $newCustomers }}</div></td>
        </tr>
    </table>

    <h2>Money summary</h2>
    <table class="list">
        <tr><td>Subtotal</td><td class="r">{{ $m($subtotal) }}</td></tr>
        <tr><td>Discounts</td><td class="r">{{ $m(-$discount) }}</td></tr>
        <tr><td>Service charge</td><td class="r">{{ $m($service) }}</td></tr>
        <tr><td>Tax collected</td><td class="r">{{ $m($tax) }}</td></tr>
        <tr class="total-row"><td>Sales revenue</td><td class="r">{{ $m($total) }}</td></tr>
        <tr><td>Refunds ({{ $returnsCount }})</td><td class="r">{{ $m(-$refunds) }}</td></tr>
        <tr class="total-row"><td>Net sales</td><td class="r">{{ $m($netSales) }}</td></tr>
        <tr><td>Cost of goods sold</td><td class="r">{{ $m(-$cogs) }}</td></tr>
        <tr><td>Gross profit (excl. tax)</td><td class="r">{{ $m($grossProfit) }}</td></tr>
        <tr><td>Expenses</td><td class="r">{{ $m(-$expensesTotal) }}</td></tr>
        <tr class="total-row"><td>Net profit</td><td class="r {{ $netProfit < 0 ? 'neg' : 'pos' }}">{{ $m($netProfit) }}</td></tr>
    </table>

    @if ($count)
        <h2>By payment method</h2>
        <table class="list">
            <tr><th>Method</th><th class="r">Orders</th><th class="r">Amount</th></tr>
            @foreach ($byPayment as $method => $row)
                <tr><td style="text-transform: capitalize;">{{ $method }}</td><td class="r">{{ $row['count'] }}</td><td class="r">{{ $m($row['total']) }}</td></tr>
            @endforeach
        </table>

        <h2>By cashier</h2>
        <table class="list">
            <tr><th>Cashier</th><th class="r">Orders</th><th class="r">Amount</th></tr>
            @foreach ($byCashier as $name => $row)
                <tr><td>{{ $name }}</td><td class="r">{{ $row['count'] }}</td><td class="r">{{ $m($row['total']) }}</td></tr>
            @endforeach
        </table>

        <h2>Top products</h2>
        <table class="list">
            <tr><th>Product</th><th class="r">Qty</th><th class="r">Amount</th></tr>
            @foreach ($topProducts as $p)
                <tr><td>{{ $p->name }}</td><td class="r">{{ $q($p->qty) }}</td><td class="r">{{ $m($p->amount) }}</td></tr>
            @endforeach
        </table>
    @else
        <p style="margin-top: 18px;">No sales were recorded on this day.</p>
    @endif

    @if ($returns->isNotEmpty())
        <h2>Returns &amp; refunds</h2>
        <table class="list">
            <tr><th>Time</th><th>Order</th><th>Items</th><th>Reason</th><th class="r">Refund</th></tr>
            @foreach ($returns as $r)
                <tr>
                    <td>{{ $r->created_at->format('H:i') }}</td>
                    <td>#{{ $r->invoice_no }}</td>
                    <td>{{ collect($r->items)->map(fn ($i) => $q($i['qty']).' × '.$i['name'])->join(', ') }}</td>
                    <td>{{ $r->reason ?: '—' }}</td>
                    <td class="r">{{ $m($r->amount) }}</td>
                </tr>
            @endforeach
        </table>
    @endif

    @if ($expenses->isNotEmpty())
        <h2>Expenses</h2>
        <table class="list">
            <tr><th>Category</th><th>Paid with</th><th>Description</th><th class="r">Amount</th></tr>
            @foreach ($expenses as $e)
                <tr>
                    <td>{{ $e->category->name ?? '—' }}</td>
                    <td style="text-transform: capitalize;">{{ $e->method }}</td>
                    <td>{{ $e->description ?: '—' }}</td>
                    <td class="r">{{ $m($e->amount) }}</td>
                </tr>
            @endforeach
        </table>
    @endif

    @if ($purchases->isNotEmpty())
        <h2>Purchases received</h2>
        <table class="list">
            <tr><th>Supplier</th><th>Invoice</th><th>Status</th><th class="r">Total</th></tr>
            @foreach ($purchases as $p)
                <tr>
                    <td>{{ $p->supplier->name ?? '—' }}</td>
                    <td>{{ $p->ref ?: '—' }}</td>
                    <td>{{ $p->paid ? 'Paid' : 'Unpaid' }}</td>
                    <td class="r">{{ $m($p->total) }}</td>
                </tr>
            @endforeach
        </table>
    @endif

    @if ($cashSessions->isNotEmpty())
        <h2>Cash register</h2>
        <table class="list">
            <tr><th>Opened</th><th>Closed</th><th class="r">Opening</th><th class="r">Expected</th><th class="r">Counted</th><th class="r">Difference</th></tr>
            @foreach ($cashSessions as $c)
                <tr>
                    <td>{{ $c->opened_at->format('d M H:i') }} · {{ $c->opened_by }}</td>
                    <td>{{ $c->closed_at ? $c->closed_at->format('d M H:i').' · '.$c->closed_by : 'Still open' }}</td>
                    <td class="r">{{ $m($c->opening) }}</td>
                    <td class="r">{{ $c->expected !== null ? $m($c->expected) : '—' }}</td>
                    <td class="r">{{ $c->counted !== null ? $m($c->counted) : '—' }}</td>
                    <td class="r {{ ($c->difference ?? 0) < 0 ? 'neg' : '' }}">{{ $c->difference !== null ? $m($c->difference) : '—' }}</td>
                </tr>
            @endforeach
        </table>
    @endif

    @if ($lowStock->isNotEmpty())
        <h2>Low stock — reorder soon</h2>
        <table class="list">
            <tr><th>Product</th><th>SKU</th><th class="r">In stock</th></tr>
            @foreach ($lowStock as $p)
                <tr><td>{{ $p->name }}</td><td>{{ $p->sku }}</td><td class="r {{ $p->stock <= 0 ? 'neg' : '' }}">{{ $q($p->stock) }} {{ $p->unit }}</td></tr>
            @endforeach
        </table>
    @endif

    @if ($count)
        <h2>All orders</h2>
        <table class="list">
            <tr><th>Time</th><th>Invoice</th><th>Cashier</th><th>Customer</th><th>Payment</th><th>Status</th><th class="r">Items</th><th class="r">Total</th></tr>
            @foreach ($sales as $s)
                <tr>
                    <td>{{ $s->sold_at->format('H:i') }}</td>
                    <td>#{{ $s->invoice_no ?? $s->reference }}</td>
                    <td>{{ $s->cashier ?? '—' }}</td>
                    <td>{{ $s->customer_name ?? 'Walk-in' }}</td>
                    <td style="text-transform: capitalize;">{{ $s->payment_method }}</td>
                    <td style="text-transform: capitalize;">{{ $s->status }}</td>
                    <td class="r">{{ $s->items_count }}</td>
                    <td class="r">{{ $m($s->total) }}</td>
                </tr>
            @endforeach
        </table>
    @endif

    <div class="footer">Generated {{ $generatedAt->format('d M Y H:i') }} · {{ $shop }}</div>
</body>
</html>
