@php
    $symbols = ['USD' => '$', 'PKR' => 'Rs ', 'EUR' => '€', 'GBP' => '£', 'AED' => 'AED ', 'SAR' => 'SAR '];
    $sym = $symbols[$currency] ?? $currency.' ';
    $m = fn ($v) => $sym.number_format((float) $v, 2);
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
        .kpis .value { font-size: 16px; font-weight: bold; margin-top: 2px; }
        table.list { width: 100%; border-collapse: collapse; }
        table.list th { text-align: left; font-size: 10px; color: #6b7280; padding: 5px 6px; border-bottom: 1px solid #e5e7eb; }
        table.list td { padding: 5px 6px; border-bottom: 1px solid #f3f4f6; }
        .r { text-align: right; }
        .total-row td { font-weight: bold; border-top: 1px solid #d1d5db; }
        .footer { margin-top: 24px; font-size: 9px; color: #9ca3af; text-align: center; }
    </style>
</head>
<body>
    <h1>{{ $shop }} — Daily sales report</h1>
    <div class="muted">{{ $day->format('l, d F Y') }}</div>

    <table class="kpis">
        <tr>
            <td><div class="label">Revenue</div><div class="value">{{ $m($total) }}</div></td>
            <td><div class="label">Sales</div><div class="value">{{ $count }}</div></td>
            <td><div class="label">Items sold</div><div class="value">{{ $items }}</div></td>
            <td><div class="label">Average sale</div><div class="value">{{ $m($count ? $total / $count : 0) }}</div></td>
        </tr>
    </table>

    @if ($count === 0)
        <p style="margin-top: 24px;">No sales were recorded on this day.</p>
    @else
        <h2>Summary</h2>
        <table class="list">
            <tr><td>Subtotal</td><td class="r">{{ $m($subtotal) }}</td></tr>
            <tr><td>Discounts</td><td class="r">− {{ $m($discount) }}</td></tr>
            <tr><td>Service charge</td><td class="r">{{ $m($service) }}</td></tr>
            <tr><td>Tax</td><td class="r">{{ $m($tax) }}</td></tr>
            <tr class="total-row"><td>Total revenue</td><td class="r">{{ $m($total) }}</td></tr>
        </table>

        <h2>By payment method</h2>
        <table class="list">
            <tr><th>Method</th><th class="r">Sales</th><th class="r">Amount</th></tr>
            @foreach ($byPayment as $method => $row)
                <tr><td style="text-transform: capitalize;">{{ $method }}</td><td class="r">{{ $row['count'] }}</td><td class="r">{{ $m($row['total']) }}</td></tr>
            @endforeach
        </table>

        <h2>By cashier</h2>
        <table class="list">
            <tr><th>Cashier</th><th class="r">Sales</th><th class="r">Amount</th></tr>
            @foreach ($byCashier as $name => $row)
                <tr><td>{{ $name }}</td><td class="r">{{ $row['count'] }}</td><td class="r">{{ $m($row['total']) }}</td></tr>
            @endforeach
        </table>

        <h2>Top products</h2>
        <table class="list">
            <tr><th>Product</th><th class="r">Qty</th><th class="r">Amount</th></tr>
            @foreach ($topProducts as $p)
                <tr><td>{{ $p->name }}</td><td class="r">{{ (int) $p->qty }}</td><td class="r">{{ $m($p->amount) }}</td></tr>
            @endforeach
        </table>

        <h2>All sales</h2>
        <table class="list">
            <tr><th>Time</th><th>Order</th><th>Cashier</th><th>Customer</th><th>Payment</th><th class="r">Items</th><th class="r">Total</th></tr>
            @foreach ($sales as $s)
                <tr>
                    <td>{{ $s->sold_at->format('H:i') }}</td>
                    <td>#{{ $s->reference }}</td>
                    <td>{{ $s->user->name ?? '—' }}</td>
                    <td>{{ $s->customer_name ?? 'Walk-in' }}</td>
                    <td style="text-transform: capitalize;">{{ $s->payment_method }}</td>
                    <td class="r">{{ $s->items_count }}</td>
                    <td class="r">{{ $m($s->total) }}</td>
                </tr>
            @endforeach
        </table>
    @endif

    <div class="footer">Generated {{ $generatedAt->format('d M Y H:i') }} · {{ $shop }}</div>
</body>
</html>
