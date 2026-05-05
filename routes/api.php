<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\AdminAuthController;
use App\Http\Controllers\Api\Crm\CompanyLookupController;
use App\Http\Controllers\Api\Crm\InventoryTypeController;
use App\Http\Controllers\Api\Crm\ImportCommitController;
use App\Http\Controllers\Api\Crm\IntakeController;
use App\Http\Controllers\Api\Crm\OrderIngestController;
use App\Http\Controllers\Api\Crm\PickupByOptionController;
use App\Http\Controllers\Api\Crm\ServiceCatalogController;

/*
|--------------------------------------------------------------------------
| API Routes
|--------------------------------------------------------------------------
|
| Here is where you can register API routes for your application. These
| routes are loaded by the RouteServiceProvider and all of them will
| be assigned to the "api" middleware group. Make something great!
|
*/

Route::middleware('auth:sanctum')->get('/user', function (Request $request) {
    return $request->user();
});

Route::prefix('v1/auth')->group(function () {
    Route::post('/admin/login', [AdminAuthController::class, 'login']);
});
Route::prefix('v1/crm')->group(function () {
    Route::post('/intake', [IntakeController::class, 'store']);
    Route::post('/intake/capture', [IntakeController::class, 'store']);

});
Route::middleware('auth:sanctum')->prefix('v1/crm')->group(function () {
   
    Route::get('/intake/pending', [IntakeController::class, 'pending']);
    Route::get('/intake/pending/{id}', [IntakeController::class, 'show']);
    Route::post('/intake/pending/{id}/discard', [IntakeController::class, 'discard']);
    Route::post('/import/commit', [ImportCommitController::class, 'store']);
    Route::get('/companies/search', [CompanyLookupController::class, 'search']);
    Route::get('/companies', [CompanyLookupController::class, 'index']);
    Route::patch('/companies/{company}', [CompanyLookupController::class, 'update']);
    Route::post('/orders', [OrderIngestController::class, 'store']);
    Route::get('/orders/{order}', [OrderIngestController::class, 'show']);
    Route::patch('/orders/{order}', [OrderIngestController::class, 'update']);
    Route::post('/orders/{order}/certificates', [OrderIngestController::class, 'uploadCertificates']);
    Route::get('/orders/{order}/certificates/{certificateIndex}', [OrderIngestController::class, 'certificate']);

    Route::get('/settings/services', [ServiceCatalogController::class, 'index']);
    Route::post('/settings/services', [ServiceCatalogController::class, 'store']);
    Route::patch('/settings/services/{service}', [ServiceCatalogController::class, 'update']);
    Route::delete('/settings/services/{service}', [ServiceCatalogController::class, 'destroy']);

    Route::get('/settings/inventory-types', [InventoryTypeController::class, 'index']);
    Route::post('/settings/inventory-types', [InventoryTypeController::class, 'store']);
    Route::patch('/settings/inventory-types/{inventoryType}', [InventoryTypeController::class, 'update']);
    Route::delete('/settings/inventory-types/{inventoryType}', [InventoryTypeController::class, 'destroy']);

    Route::get('/settings/pickup-by', [PickupByOptionController::class, 'index']);
    Route::post('/settings/pickup-by', [PickupByOptionController::class, 'store']);
    Route::patch('/settings/pickup-by/{pickupByOption}', [PickupByOptionController::class, 'update']);
    Route::delete('/settings/pickup-by/{pickupByOption}', [PickupByOptionController::class, 'destroy']);
});
