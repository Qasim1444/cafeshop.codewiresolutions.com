<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use App\Models\Approval;
use App\Models\AttendanceRecord;
use App\Models\CashSession;
use App\Models\HeldOrder;
use App\Models\Product;
use App\Models\Purchase;
use App\Services\PosService;
use App\Support\DataCache;
use App\Support\DataResources;
use App\Support\ProductImages;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;

/**
 * JSON API behind the POS pages: /data/{resource}. Permissions come from DataResources;
 * actions that move money or stock go through PosService.
 */
class DataController extends Controller
{
    public function __construct(private PosService $pos) {}

    private function authorizeFor(Request $request, array $def, string $action): void
    {
        abort_unless(DataResources::allows($request->user(), $def[$action] ?? false), 403, 'You do not have permission to do this.');
    }

    public function index(Request $request, string $resource): JsonResponse
    {
        $def = DataResources::get($resource);
        $this->authorizeFor($request, $def, 'read');

        return response()->json($this->rows($def, $resource));
    }

    /**
     * Several lists in one request (?keys=products,categories): a page needs a few lists at once,
     * and one request is much faster than one each. Lists the user may not read come back as null.
     */
    public function batch(Request $request): JsonResponse
    {
        $keys = array_slice(array_unique(array_filter(explode(',', (string) $request->query('keys')))), 0, 25);
        $all = DataResources::all();
        $out = [];
        foreach ($keys as $key) {
            $out[$key] = isset($all[$key]) && DataResources::allows($request->user(), $all[$key]['read'])
                ? $this->rows($all[$key], $key)
                : null;
        }

        return response()->json($out);
    }

    /** Base query; records of a custom module are limited to that module. */
    private function query(array $def)
    {
        return $def['model']::query()->when(isset($def['module_id']), fn ($q) => $q->where('custom_module_id', $def['module_id']));
    }

    /** A list as the pages use it; served from DataCache until anything changes. */
    private function rows(array $def, string $resource): array
    {
        return DataCache::remember($resource, function () use ($def) {
            $query = $this->query($def)->with($def['with'] ?? [])->orderByDesc('id');
            if (isset($def['limit'])) {
                $query->limit($def['limit']);
            }

            return $query->get()->map->toApi()->values()->all();
        });
    }

    public function store(Request $request, string $resource): JsonResponse
    {
        $def = DataResources::get($resource);
        $this->authorizeFor($request, $def, 'create');
        $user = $request->user();

        $result = match ($resource) {
            'orders' => $this->pos->createSale($user, $request->validate([
                'uid' => ['required', 'string', 'max:40'],
                'ref' => ['required', 'string', 'max:32', 'alpha_dash'],
                'items' => ['required', 'array', 'min:1', 'max:200'],
                'items.*.productId' => ['required', 'integer'],
                'items.*.qty' => ['required', 'numeric', 'min:0.001', 'max:100000'],
                'discountPct' => ['nullable', 'numeric', 'min:0', 'max:100'],
                'payment' => ['required', 'in:cash,card,wallet'],
                'customer' => ['nullable', 'string', 'max:120'],
                'terminal' => ['nullable', 'string', 'max:40'],
            ], ['items.required' => 'The cart is empty.'])),
            'returns' => $this->pos->createReturn($user, $request->validate([
                'orderId' => ['required', 'integer', 'exists:sales,id'],
                'items' => ['required', 'array', 'min:1', 'max:200'],
                'items.*.productId' => ['required', 'integer'],
                'items.*.qty' => ['required', 'numeric', 'min:0.001'],
                'reason' => ['nullable', 'string', 'max:500'],
            ])),
            'purchases' => $this->pos->createPurchase($user, $request->validate([
                'supplierId' => ['required', 'integer', 'exists:suppliers,id'],
                'date' => ['required', 'date'],
                'ref' => ['nullable', 'string', 'max:60'],
                'paid' => ['required', 'boolean'],
                'items' => ['required', 'array', 'min:1', 'max:200'],
                'items.*.productId' => ['required', 'integer'],
                'items.*.qty' => ['required', 'numeric', 'min:0.001', 'max:1000000'],
                'items.*.cost' => ['required', 'numeric', 'min:0', 'max:100000000'],
            ])),
            'adjustments' => $this->pos->createAdjustment($user, $request->validate([
                'productId' => ['required', 'integer', 'exists:products,id'],
                'direction' => ['required', 'in:add,remove'],
                'qty' => ['required', 'numeric', 'min:0.001', 'max:1000000'],
                'reason' => ['required', 'string', 'max:60'],
                'note' => ['nullable', 'string', 'max:500'],
            ])),
            'transfers' => $this->pos->createTransfer($user, $request->validate([
                'productId' => ['required', 'integer', 'exists:products,id'],
                'qty' => ['required', 'numeric', 'min:0.001', 'max:1000000'],
                'from' => ['required', 'string', 'max:120', 'different:to'],
                'to' => ['required', 'string', 'max:120'],
                'note' => ['nullable', 'string', 'max:500'],
            ])),
            'cashSessions' => $this->pos->openCash($user, (float) $request->validate([
                'opening' => ['required', 'numeric', 'min:0', 'max:100000000'],
            ])['opening']),
            'attendance' => $this->pos->clockIn((int) $request->validate([
                'employeeId' => ['required', 'integer', 'exists:employees,id'],
            ])['employeeId']),
            'held' => ['row' => $this->hold($request)],
            default => ['row' => $this->createGeneric($request, $resource, $def)],
        };

        DataCache::bump();

        return response()->json($result, 201);
    }

    public function update(Request $request, string $resource, int $id): JsonResponse
    {
        $def = DataResources::get($resource);
        $this->authorizeFor($request, $def, 'edit');
        $user = $request->user();

        $result = match ($resource) {
            'orders' => $this->pos->editSale($user, $id, $request->validate([
                'items' => ['present', 'array', 'max:200'],
                'items.*.productId' => ['required', 'integer'],
                'items.*.qty' => ['required', 'numeric', 'min:0', 'max:100000'],
                'payment' => ['required', 'in:cash,card,wallet'],
                'customer' => ['nullable', 'string', 'max:120'],
                'reason' => ['required', 'string', 'max:500'],
            ], ['reason.required' => 'Write why the sale is being corrected.'])),
            'purchases' => $this->markPaid(Purchase::findOrFail($id)),
            'cashSessions' => $this->closeCash($request, $id),
            'attendance' => $this->pos->clockOut(AttendanceRecord::findOrFail($id)),
            'approvals' => ['row' => $this->decide($request, $id)],
            default => ['row' => $this->updateGeneric($request, $resource, $def, $id)],
        };
        DataCache::bump();

        return response()->json($result);
    }

    public function destroy(Request $request, string $resource, int $id): JsonResponse
    {
        $def = DataResources::get($resource);
        $this->authorizeFor($request, $def, 'delete');
        $user = $request->user();

        // Deletes that move stock (or keep the record, like a voided sale) have their own action.
        $special = match ($resource) {
            'orders' => $this->pos->voidSale($user, $id, $request->validate(
                ['reason' => ['required', 'string', 'max:500']], ['reason.required' => 'Write why the sale is being voided.'],
            )['reason']),
            'purchases' => $this->pos->deletePurchase($user, $id),
            'adjustments' => $this->pos->undoAdjustment($user, $id),
            default => null,
        };
        if ($special) {
            DataCache::bump();

            return response()->json($special);
        }

        $row = $this->query($def)->findOrFail($id);
        $label = $def['label'] ?? Str::headline(Str::singular($resource));
        DB::transaction(function () use ($row, $resource, $label) {
            $name = $row->name ?? $row->title ?? $row->ref ?? "#{$row->id}";
            $row->delete();
            if ($row instanceof Product) {
                ProductImages::forget($row->image);
            }
            ActivityLog::record("{$label} deleted: {$name}", $this->kindFor($resource));
        });

        DataCache::bump();

        return response()->json(['deleted' => $id]);
    }

    /** Super Admin: empty the activity log. */
    public function clearActivity(Request $request): JsonResponse
    {
        abort_unless($request->user()->isSuperAdmin(), 403);
        ActivityLog::query()->delete();
        ActivityLog::record('Activity log cleared', 'info');

        return response()->json(['cleared' => true]);
    }

    /* ------------------------------------------------------------------ Generic */

    /** Validate only the fields this resource accepts (anything else in the request is ignored). */
    private function validated(array $def, array $input, ?int $id): array
    {
        $rules = ($def['rules'])($id);
        $fields = array_unique(array_map(fn ($k) => Str::before($k, '.'), array_keys($rules)));

        return Validator::make(array_intersect_key($input, array_flip($fields)), $rules)->validate();
    }

    private function createGeneric(Request $request, string $resource, array $def): array
    {
        $data = $this->validated($def, $request->all(), null);
        $model = $def['model'];
        if ($resource === 'products') {
            $data['image'] = ProductImages::store($data['image'] ?? null);
        }
        if ($resource === 'approvals') {
            $data += ['requestedBy' => $request->user()->name, 'status' => 'pending'];
        }
        $columns = $model::fromApi($data);
        if (in_array($resource, ['expenses', 'approvals'], true) || isset($def['module_id'])) {
            $columns['user_id'] = $request->user()->id; // who recorded it
        }
        if (isset($def['module_id'])) {
            $columns['custom_module_id'] = $def['module_id'];
        }
        $row = $model::create($columns);
        ActivityLog::record(($def['label'] ?? Str::headline(Str::singular($resource))).' added: '.($row->name ?? $row->title ?? "#{$row->id}"), $this->kindFor($resource));

        return $row->fresh($def['with'] ?? [])->toApi();
    }

    private function updateGeneric(Request $request, string $resource, array $def, int $id): array
    {
        $row = $this->query($def)->findOrFail($id);
        // Partial updates are allowed: missing fields keep their current value.
        $data = $this->validated($def, array_merge($row->toApi(), $request->all()), $id);
        if ($resource === 'products' && ($data['image'] ?? null) !== $row->image) {
            $new = ProductImages::store($data['image'] ?? null);
            ProductImages::forget($row->image);
            $data['image'] = $new;
        }
        $row->update($def['model']::fromApi($data));
        ActivityLog::record(($def['label'] ?? Str::headline(Str::singular($resource))).' updated: '.($row->name ?? "#{$row->id}"), $this->kindFor($resource));

        return $row->fresh($def['with'] ?? [])->toApi();
    }

    private function kindFor(string $resource): string
    {
        return match ($resource) {
            'products', 'categories', 'brands', 'units', 'variations' => 'product',
            'expenses', 'expenseCategories' => 'expense',
            'customers', 'suppliers', 'employees' => 'user',
            default => 'info',
        };
    }

    /* ------------------------------------------------------------------ Special cases */

    private function hold(Request $request): array
    {
        $d = $request->validate([
            'ref' => ['required', 'string', 'max:32', 'alpha_dash'],
            'items' => ['required', 'array', 'min:1', 'max:200'],
            'items.*.id' => ['required', 'integer'],
            'items.*.qty' => ['required', 'numeric', 'min:0.001'],
            'discount' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'customer' => ['nullable', 'string', 'max:120'],
            'payment' => ['nullable', 'in:cash,card,wallet'],
            'total' => ['nullable', 'numeric', 'min:0'],
        ]);
        $row = HeldOrder::updateOrCreate(['ref' => $d['ref']], [
            'items' => $d['items'], 'discount' => $d['discount'] ?? 0, 'customer' => $d['customer'] ?? null,
            'payment' => $d['payment'] ?? null, 'total' => $d['total'] ?? 0, 'user_id' => $request->user()->id,
        ]);

        return $row->toApi();
    }

    private function closeCash(Request $request, int $id): array
    {
        $d = $request->validate([
            'counted' => ['required', 'numeric', 'min:0', 'max:100000000'],
            'note' => ['nullable', 'string', 'max:500'],
        ]);

        return $this->pos->closeCash($request->user(), CashSession::findOrFail($id), (float) $d['counted'], $d['note'] ?? null);
    }

    private function markPaid(Purchase $purchase): array
    {
        $purchase->update(['paid' => true]);
        ActivityLog::record("Purchase #{$purchase->id} marked paid", 'stock');

        return ['row' => $purchase->load('items')->toApi()];
    }

    private function decide(Request $request, int $id): array
    {
        $d = $request->validate(['status' => ['required', 'in:approved,rejected'], 'note' => ['nullable', 'string', 'max:1000']]);
        $row = Approval::findOrFail($id);
        abort_if($row->status !== 'pending', 422, 'This request was already decided.');
        $row->update($d + ['decided_at' => now(), 'decided_by' => $request->user()->name]);
        ActivityLog::record("Request {$d['status']}: {$row->title}", 'info');

        return $row->toApi();
    }
}
