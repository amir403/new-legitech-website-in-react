<?php

use App\Http\Controllers\Admin\AccessController;
use App\Http\Controllers\Admin\AddonController;
use App\Http\Controllers\Admin\AuthController;
use App\Http\Controllers\Admin\BundleController;
use App\Http\Controllers\Admin\CategoryController;
use App\Http\Controllers\Admin\ContentController;
use App\Http\Controllers\Admin\DashboardController;
use App\Http\Controllers\Admin\EnquiryController;
use App\Http\Controllers\Admin\OrderController;
use App\Http\Controllers\Admin\PackageController;
use Illuminate\Support\Facades\Route;

Route::get('me', [AuthController::class, 'me']);
Route::post('login', [AuthController::class, 'login'])->middleware('throttle:5,1');

Route::middleware(['auth', 'auth.session'])->group(function () {
    Route::post('logout', [AuthController::class, 'logout']);
    Route::patch('profile', [AuthController::class, 'profile']);
    Route::patch('password', [AuthController::class, 'password']);
    Route::get('dashboard', [DashboardController::class, 'index']);
    Route::get('notifications', [DashboardController::class, 'notifications']);
    Route::get('reference/{type}', [AccessController::class, 'reference'])->whereIn('type', ['services', 'industries', 'pricing-bundles', 'pricing-addons', 'pricing-packages'])->middleware('admin.module');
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
        Route::match(['put', 'patch'], 'enquiries/{enquiry}', [EnquiryController::class, 'update']);
        Route::delete('enquiries/{enquiry}', [EnquiryController::class, 'destroy']);
    });
    Route::middleware('admin.module:orders')->group(function () {
        Route::get('orders', [OrderController::class, 'index']);
        Route::get('order-options', [OrderController::class, 'options']);
        Route::post('orders', [OrderController::class, 'store']);
        Route::put('orders/{order}', [OrderController::class, 'update']);
        Route::delete('orders/{order}', [OrderController::class, 'destroy']);
    });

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
            Route::get('{type}/{id}', 'show');
            Route::put('{type}/{id}', 'update');
            Route::delete('{type}/{id}', 'destroy');
        });
});
