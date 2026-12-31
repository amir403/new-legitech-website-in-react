<?php

use App\Http\Controllers\Api\AccountController;
use Illuminate\Support\Facades\Route;

// The customer's account, under /api/account with the session (see bootstrap/app.php).
Route::controller(AccountController::class)->group(function () {
    Route::get('/', 'show');
    Route::post('code', 'code')->middleware('throttle:5,1,account-code');
    Route::post('login', 'login')->middleware('throttle:10,1,account-login');

    Route::middleware('auth:customer')->group(function () {
        Route::post('logout', 'logout');
        Route::patch('profile', 'profile');
        Route::post('orders/{reference}/cancel', 'cancel')->middleware('throttle:10,1,account-cancel');
        Route::post('subscriptions/{reference}/portal', 'portal')->middleware('throttle:10,1,account-portal');
    });
});
