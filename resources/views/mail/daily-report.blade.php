<!DOCTYPE html>
<html>
<body style="font-family: Arial, sans-serif; color: #1f2937; line-height: 1.5;">
    <p>Hello,</p>
    <p>
        Here is the daily sales report for <strong>{{ config('app.name') }}</strong>
        for <strong>{{ $report->report_date->format('l, d M Y') }}</strong>.
    </p>
    <p>
        Sales: <strong>{{ $report->sales_count }}</strong><br>
        Total: <strong>{{ number_format((float) $report->total, 2) }}</strong>
    </p>
    <p>The full report is attached as a PDF.</p>
    <p style="color: #6b7280; font-size: 12px;">Sent automatically every night at midnight.</p>
</body>
</html>
