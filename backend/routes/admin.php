<?php

use App\Http\Controllers\Admin\AccessController;
use App\Http\Controllers\Admin\ActivityController;
use App\Http\Controllers\Admin\MediaController;
use App\Http\Controllers\Admin\SettingsController;
use App\Http\Middleware\LogAdminActivity;
use App\Http\Controllers\Admin\AddonController;
use App\Http\Controllers\Admin\AuthController;
use App\Http\Controllers\Admin\BundleController;
use App\Http\Controllers\Admin\CategoryController;
use App\Http\Controllers\Admin\ContentController;
use App\Http\Controllers\Admin\DashboardController;
use App\Http\Controllers\Admin\DiscountCodeController;
use App\Http\Controllers\Admin\EnquiryController;
use App\Http\Controllers\Admin\OrderController;
use App\Http\Controllers\Admin\PackageController;
use App\Http\Controllers\Admin\PlanController;
use App\Http\Controllers\Admin\ProductController;
use App\Http\Controllers\Admin\SubscriptionController;
use Illuminate\Support\Facades\Route;

Route::get('me', [AuthController::class, 'me']);
Route::post('login', [AuthController::class, 'login'])->middleware('throttle:5,1,admin-login');
Route::post('login/two-factor', [AuthController::class, 'loginCode'])->middleware('throttle:5,1,admin-login-code');
Route::post('forgot-password', [AuthController::class, 'forgotPassword'])->middleware('throttle:3,1,admin-forgot');
Route::post('reset-password', [AuthController::class, 'resetPassword'])->middleware('throttle:5,1,admin-reset');

Route::middleware(['auth', 'auth.session', LogAdminActivity::class])->group(function () {
    Route::post('logout', [AuthController::class, 'logout']);
    Route::patch('profile', [AuthController::class, 'profile']);
    Route::patch('password', [AuthController::class, 'password']);
    Route::post('two-factor', [AuthController::class, 'twoFactorSetup']);
    Route::post('two-factor/confirm', [AuthController::class, 'twoFactorConfirm'])->middleware('throttle:10,1,admin-two-factor');
    Route::delete('two-factor', [AuthController::class, 'twoFactorDisable']);

    Route::middleware('admin.module:settings')->group(function () {
        Route::get('settings', [SettingsController::class, 'show']);
        Route::put('settings', [SettingsController::class, 'update']);
    });
    Route::get('activity', [ActivityController::class, 'index'])->middleware('admin.module:activity');
    Route::middleware('admin.module:media')->group(function () {
        Route::get('media', [MediaController::class, 'index']);
        Route::post('media', [MediaController::class, 'store'])->middleware('throttle:120,1,admin-media'); // one request per file, so a drop of many images needs room
        Route::patch('media/{media}', [MediaController::class, 'update']);
        Route::delete('media/{media}', [MediaController::class, 'destroy']);
    });
    Route::get('dashboard', [DashboardController::class, 'index']);
    Route::get('notifications', [DashboardController::class, 'notifications']);
    Route::get('reference/{type}', [AccessController::class, 'reference'])->whereIn('type', ['services', 'industries', 'pricing-bundles', 'pricing-addons', 'pricing-packages', 'shop-products'])->middleware('admin.module');
    Route::get('role-options', [AccessController::class, 'roleOptions'])->middleware('admin.module:users');

    foreach (['users' => 'User', 'roles' => 'Role'] as $module => $model) {
        $parameter = '{'.strtolower($model).'}';
        Route::prefix($module)->middleware('admin.module:'.$module)->group(function () use ($module, $model, $parameter) {
            Route::get('/', [AccessController::class, $module]);
            Route::post('/', [AccessController::class, 'save'.$model]);
            Route::put($parameter, [AccessController::class, 'save'.$model]);
            Route::delete($parameter, [AccessController::class, 'delete'.$model]);
        });
    }

    Route::middleware('admin.module:enquiries')->group(function () {
        Route::post('enquiries', [EnquiryController::class, 'store']);
        Route::get('enquiries', [EnquiryController::class, 'index']);
        Route::get('enquiries/export', [EnquiryController::class, 'export']);
        Route::get('enquiries/{enquiry}/notes', [EnquiryController::class, 'notes']);
        Route::post('enquiries/{enquiry}/notes', [EnquiryController::class, 'addNote']);
        Route::delete('enquiries/{enquiry}/notes/{note}', [EnquiryController::class, 'deleteNote']);
        Route::match(['put', 'patch'], 'enquiries/{enquiry}', [EnquiryController::class, 'update']);
        Route::delete('enquiries/{enquiry}', [EnquiryController::class, 'destroy']);
    });
    Route::middleware('admin.module:orders')->group(function () {
        Route::get('orders', [OrderController::class, 'index']);
        Route::get('orders/export', [OrderController::class, 'export']);
        Route::get('order-options', [OrderController::class, 'options']);
        Route::post('orders', [OrderController::class, 'store']);
        Route::put('orders/{order}', [OrderController::class, 'update']);
        Route::post('orders/{order}/mark-paid', [OrderController::class, 'markPaid']);
        Route::post('orders/{order}/progress', [OrderController::class, 'progress']);
        Route::post('orders/{order}/cancellation/close', [OrderController::class, 'closeCancellation']);
        Route::post('orders/{order}/files', [OrderController::class, 'upload'])->middleware('throttle:60,1,admin-order-files');
        Route::get('orders/{order}/files/{file}', [OrderController::class, 'file'])->whereNumber('file');
        Route::patch('orders/{order}/files/{file}', [OrderController::class, 'shareFile'])->whereNumber('file');
        Route::delete('orders/{order}/files/{file}', [OrderController::class, 'deleteFile'])->whereNumber('file');
        Route::post('orders/{order}/deliver', [OrderController::class, 'deliver']);
        Route::delete('orders/{order}', [OrderController::class, 'destroy']);
    });

    Route::middleware('admin.module:subscriptions')->group(function () {
        Route::get('subscriptions', [SubscriptionController::class, 'index']);
        Route::get('subscriptions/export', [SubscriptionController::class, 'export']);
    });

    Route::apiResource('shop/products', ProductController::class)->middleware('admin.module:shop-products');
    Route::apiResource('shop/discount-codes', DiscountCodeController::class)->middleware('admin.module:shop-discounts');

    Route::apiResource('pricing/plans', PlanController::class)->middleware('admin.module:pricing-plans');
    Route::prefix('pricing')->group(function () {
        $pricing = [
            'packages' => [PackageController::class, 'package'],
            'addons' => [AddonController::class, 'addon'],
            'bundles' => [BundleController::class, 'bundle'],
            'categories' => [CategoryController::class, 'category'],
        ];
        foreach ($pricing as $module => [$controller, $parameter]) {
            Route::middleware('admin.module:pricing-'.$module)->group(function () use ($module, $controller, $parameter) {
                Route::apiResource($module, $controller);
                if ($module !== 'categories') {
                    Route::patch($module.'/{'.$parameter.'}/price', [$controller, 'price']);
                }
            });
        }
    });

    Route::controller(ContentController::class)
        ->middleware('admin.module')
        ->where(['type' => 'services|insights|work-concepts|industries|team', 'id' => '[0-9]+'])
        ->group(function () {
            Route::get('{type}', 'index');
            Route::post('{type}', 'store');
            Route::post('{type}/reorder', 'reorder');
            Route::get('preview/{type}/{slug}', 'preview')->whereIn('type', ['services', 'insights']);
            Route::get('{type}/{id}', 'show');
            Route::put('{type}/{id}', 'update');
            Route::delete('{type}/{id}', 'destroy');
        });
});
