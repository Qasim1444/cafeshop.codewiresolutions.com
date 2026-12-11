<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use App\Models\Product;
use App\Models\Setting;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Bell menu: recent shop activity plus low-stock alerts. Read state is kept per user. */
class NotificationController extends Controller
{
    private const KIND = ['sale' => 'order', 'return' => 'payment', 'cash' => 'payment', 'stock' => 'stock', 'product' => 'stock', 'user' => 'user', 'expense' => 'payment'];

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $readAt = $user->notifications_read_at;
        $items = collect();

        $low = (float) Setting::of('lowStockAlert', 10);
        Product::whereRaw('stock <= COALESCE(alert_qty, ?)', [$low])->orderBy('stock')->limit(10)->get()
            ->each(fn (Product $p) => $items->push([
                'id' => "stock-{$p->id}", 'title' => $p->stock <= 0 ? 'Out of stock' : 'Low stock alert',
                'body' => "{$p->name}: ".($p->stock <= 0 ? 'none left' : "only {$p->stock} left"), 'kind' => 'stock',
                'at' => $p->updated_at?->toJSON(), 'unread' => ! $readAt || $p->updated_at > $readAt,
            ]));

        if ($user->hasAnyPermission(['activity_log.view', 'dashboard.view'])) {
            ActivityLog::with('user:id,name')->latest('id')->limit(20)->get()
                ->each(fn (ActivityLog $a) => $items->push([
                    'id' => "log-{$a->id}", 'title' => $a->text, 'body' => $a->user?->name ?? 'System',
                    'kind' => self::KIND[$a->kind] ?? 'system', 'at' => $a->created_at->toJSON(),
                    'unread' => ! $readAt || $a->created_at > $readAt,
                ]));
        }

        return response()->json($items->sortByDesc('at')->values());
    }

    public function markRead(Request $request): JsonResponse
    {
        $request->user()->forceFill(['notifications_read_at' => now()])->save();

        return response()->json(['ok' => true]);
    }
}
