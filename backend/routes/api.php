<?php

use App\Http\Controllers\Api\CheckoutController;
use App\Http\Controllers\Api\ContentController;
use App\Http\Controllers\Api\EnquiryController;
use App\Http\Controllers\Api\OrderController;
use App\Http\Controllers\Api\PricingController;
use App\Http\Controllers\Api\ShopController;
use App\Http\Controllers\Api\SubscriptionController;
use Illuminate\Support\Facades\Route;

Route::controller(ContentController::class)->group(function () {
    Route::get('services', 'services');
    Route::get('services/{slug}', 'service');
    Route::get('insights', 'insights');
    Route::get('insights/{slug}', 'insight');
    Route::get('work-concepts', 'workConcepts');
    Route::get('industries', 'industries');
    Route::get('team', 'team');
    Route::get('settings', 'settings');
});

Route::controller(PricingController::class)->prefix('pricing')->group(function () {
    Route::get('/', 'index');
    Route::get('packages', 'packages');
    Route::get('addons', 'addons');
    Route::get('bundles', 'bundles');
});

Route::get('shop', [ShopController::class, 'index']);
Route::get('shop/{slug}', [ShopController::class, 'show']);

Route::post('checkout', [CheckoutController::class, 'store'])->middleware('throttle:10,1,checkout');
Route::post('checkout/discount', [CheckoutController::class, 'discount'])->middleware('throttle:10,1,checkout-discount');
Route::get('checkout/{sessionId}', [CheckoutController::class, 'show']);
Route::post('subscribe', [SubscriptionController::class, 'store'])->middleware('throttle:10,1,subscribe');
// Every limit has its own name: without one, Laravel counts all unnamed routes together per visitor.
// Called by Stripe, not the site: authenticated by its signature, so no throttle.
Route::post('stripe/webhook', [CheckoutController::class, 'webhook']);

Route::get('enquiry-options', [EnquiryController::class, 'options']);
Route::post('enquiries', [EnquiryController::class, 'store'])->middleware('throttle:5,1,enquiry');

// The customer's private order page (key from the emailed link) and "email me my links".
Route::get('orders/{reference}', [OrderController::class, 'show'])->middleware('throttle:30,1,order-page');
Route::post('orders/{reference}/pay', [OrderController::class, 'pay'])->middleware('throttle:10,1,order-pay');
Route::post('orders/{reference}/files', [OrderController::class, 'upload'])->middleware('throttle:10,1,order-upload');
Route::get('orders/{reference}/files/{file}', [OrderController::class, 'file'])->whereNumber('file')->middleware('throttle:60,1,order-file');
Route::delete('orders/{reference}/files/{file}', [OrderController::class, 'deleteFile'])->whereNumber('file')->middleware('throttle:20,1,order-file-delete');
Route::post('orders/resend', [OrderController::class, 'resend'])->middleware('throttle:3,1,order-resend');
