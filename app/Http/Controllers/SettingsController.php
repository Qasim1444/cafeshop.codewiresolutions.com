<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use App\Models\Setting;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Shop-wide settings, saved by the Super Admin on System Settings and shared with every page. */
class SettingsController extends Controller
{
    public function update(Request $request): JsonResponse
    {
        $defaults = config('pos.settings');
        $rules = [];
        foreach ($defaults as $key => $default) {
            $rules[$key] = match (true) {
                is_bool($default) => ['sometimes', 'boolean'],
                is_int($default) || is_float($default) => ['sometimes', 'numeric', 'min:0', 'max:1000000'],
                default => ['sometimes', 'nullable', 'string', 'max:255'],
            };
        }
        $rules = array_merge($rules, [
            'storeName' => ['sometimes', 'required', 'string', 'max:120'],
            'currency' => ['sometimes', 'in:'.implode(',', config('pos.currencies'))],
            'primaryColor' => ['sometimes', 'regex:/^#[0-9a-fA-F]{6}$/'],
            'primaryColor2' => ['sometimes', 'nullable', 'regex:/^#[0-9a-fA-F]{6}$/'],
            'logoType' => ['sometimes', 'in:text,image'],
            'receiptLogoMode' => ['sometimes', 'in:site,custom,none'],
            'defaultPayment' => ['sometimes', 'in:cash,card,wallet'],
            'paperSize' => ['sometimes', 'string', 'max:10'],
            'taxRate' => ['sometimes', 'numeric', 'min:0', 'max:100'],
            'serviceCharge' => ['sometimes', 'numeric', 'min:0', 'max:100'],
            'maxDiscount' => ['sometimes', 'numeric', 'min:0', 'max:100'],
            'graceMinutes' => ['sometimes', 'integer', 'min:0', 'max:240'],
            'shiftStart' => ['sometimes', 'date_format:H:i'],
            // Logos are small resized images (data URLs).
            'logoImage' => ['sometimes', 'nullable', 'string', 'max:1500000', 'regex:/^(data:image\/(png|jpeg|webp|gif|svg\+xml);base64,|$)/'],
            'receiptLogo' => ['sometimes', 'nullable', 'string', 'max:1500000', 'regex:/^(data:image\/(png|jpeg|webp|gif|svg\+xml);base64,|$)/'],
            'exchangeRates' => ['sometimes', 'nullable', 'array'],
            'exchangeRates.*' => ['nullable', 'numeric', 'min:0', 'max:100000000'],
            'receiptFooter' => ['sometimes', 'nullable', 'string', 'max:500'],
            'receiptHeader' => ['sometimes', 'nullable', 'string', 'max:500'],
        ]);

        $data = $request->validate($rules);
        // Keep the JSON types the frontend expects (numbers as numbers).
        foreach ($data as $key => $value) {
            if ((is_int($defaults[$key] ?? null) || is_float($defaults[$key] ?? null)) && is_numeric($value)) {
                $data[$key] = $value + 0;
            }
        }
        Setting::put($data);
        ActivityLog::record('System settings updated', 'info');

        return response()->json(Setting::shop());
    }

    /** Attendance shift time, editable by admins with the "Staff & shift" permission. */
    public function shift(Request $request): JsonResponse
    {
        abort_unless($request->user()->hasPermission('attendance.manage'), 403);
        $data = $request->validate([
            'shiftStart' => ['required', 'date_format:H:i'],
            'graceMinutes' => ['required', 'integer', 'min:0', 'max:240'],
        ]);
        Setting::put(['shiftStart' => $data['shiftStart'], 'graceMinutes' => (int) $data['graceMinutes']]);

        return response()->json(Setting::shop());
    }
}
