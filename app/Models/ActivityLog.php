<?php

namespace App\Models;

use App\Models\Concerns\ApiShape;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ActivityLog extends Model
{
    use ApiShape {
        toApi as baseApi;
    }

    protected $guarded = ['id'];

    public function toApi(): array
    {
        return $this->baseApi() + ['by' => $this->user?->name];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** Record what happened, by whom (server side, so it can't be faked from the browser). */
    public static function record(string $text, string $kind = 'info'): self
    {
        return self::create(['text' => mb_substr($text, 0, 500), 'kind' => $kind, 'user_id' => auth()->id()]);
    }
}
