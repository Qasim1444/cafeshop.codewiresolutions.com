<?php

/*
| Default shop settings (System Settings page). Saved values live in the `settings` table
| and are merged over these. Amounts are in the base currency (USD).
*/
return [
    'base_currency' => 'USD',

    'currencies' => ['USD', 'PKR', 'EUR', 'GBP', 'AED', 'SAR'],

    // 1 USD in each currency, used until the Super Admin sets rates in System Settings.
    'default_rates' => ['USD' => 1, 'PKR' => 280, 'EUR' => 0.92, 'GBP' => 0.79, 'AED' => 3.67, 'SAR' => 3.75],

    // Daily sales PDF for the Super Admin: built and emailed at this time for the current day.
    'daily_report_at' => env('POS_DAILY_REPORT_AT', '23:59'),

    'settings' => [
        'storeName' => '1$ Shop',
        'logoText' => '1$',
        'logoType' => 'text',
        'logoImage' => '',
        'primaryColor' => '#e04a2f',
        'primaryColor2' => '',
        'currency' => 'USD',
        'exchangeRates' => null,
        'taxRate' => 8,
        'taxInclusive' => false,
        'serviceCharge' => 0,
        'defaultPayment' => 'cash',
        'allowDiscounts' => true,
        'maxDiscount' => 20,
        'roundTotals' => false,
        'holdOrders' => true,
        'requireCustomer' => false,
        'autoPrint' => true,
        'paperSize' => '80mm',
        'showLogo' => true,
        'receiptLogoMode' => 'site',
        'receiptLogo' => '',
        'receiptFooter' => 'Thank you for shopping with us!',
        'scanSound' => true,
        'barcodeScanner' => true,
        'cashDrawer' => true,
        'lowStockAlert' => 10,
        'allowNegativeStock' => false,
        'businessAddress' => '',
        'businessPhone' => '',
        'businessEmail' => '',
        'taxNumber' => '',
        'receiptHeader' => '',
        'showTaxBreakdown' => true,
        'showCashier' => true,
        'posShowImages' => true,
        'posConfirmClear' => true,
        // Attendance
        'shiftStart' => '09:00',
        'graceMinutes' => 15,
    ],
];
