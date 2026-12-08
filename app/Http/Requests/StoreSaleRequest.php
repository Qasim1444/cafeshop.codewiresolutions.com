<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreSaleRequest extends FormRequest
{
    public const CURRENCIES = ['USD', 'PKR', 'EUR', 'GBP', 'AED', 'SAR'];

    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    public function rules(): array
    {
        return [
            'reference' => ['required', 'string', 'max:32', 'alpha_dash', 'unique:sales,reference'],
            'customer_name' => ['nullable', 'string', 'max:120'],
            'payment_method' => ['required', 'in:cash,card,wallet'],
            'currency' => ['required', 'in:'.implode(',', self::CURRENCIES)],
            'discount_percent' => ['required', 'numeric', 'min:0', 'max:100'],
            'tax_rate' => ['required', 'numeric', 'min:0', 'max:100'],
            'tax_inclusive' => ['required', 'boolean'],
            'service_rate' => ['required', 'numeric', 'min:0', 'max:100'],
            'round_totals' => ['required', 'boolean'],
            'items' => ['required', 'array', 'min:1', 'max:200'],
            'items.*.product_id' => ['nullable', 'integer', 'min:1'],
            'items.*.name' => ['required', 'string', 'max:120'],
            'items.*.sku' => ['nullable', 'string', 'max:40'],
            'items.*.unit_price' => ['required', 'numeric', 'min:0', 'max:1000000'],
            'items.*.quantity' => ['required', 'integer', 'min:1', 'max:10000'],
        ];
    }

    public function messages(): array
    {
        return [
            'reference.unique' => 'This order was already saved.',
            'items.required' => 'The cart is empty.',
        ];
    }
}
