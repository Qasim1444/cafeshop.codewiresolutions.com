<?php

namespace App\Mail;

use App\Models\DailyReport;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Attachment;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class DailyReportMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(public DailyReport $report) {}

    public function envelope(): Envelope
    {
        return new Envelope(subject: config('app.name').' daily report – '.$this->report->report_date->format('d M Y'));
    }

    public function content(): Content
    {
        return new Content(view: 'mail.daily-report');
    }

    public function attachments(): array
    {
        return [
            Attachment::fromStorageDisk('local', $this->report->path)
                ->as('daily-report-'.$this->report->report_date->toDateString().'.pdf')
                ->withMime('application/pdf'),
        ];
    }
}
