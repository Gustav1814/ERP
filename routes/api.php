<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\Crm\CompanyLookupController;
use App\Http\Controllers\Api\Crm\InventoryTypeController;
use App\Http\Controllers\Api\Crm\ImportCommitController;
use App\Http\Controllers\Api\Crm\IntakeController;
use App\Http\Controllers\Api\Crm\OrderIngestController;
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

Route::prefix('v1/crm')->group(function () {
    Route::post('/intake', [IntakeController::class, 'store']);
    Route::post('/intake/capture', [IntakeController::class, 'store']);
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

    Route::get('/settings/services', [ServiceCatalogController::class, 'index']);
    Route::post('/settings/services', [ServiceCatalogController::class, 'store']);
    Route::patch('/settings/services/{service}', [ServiceCatalogController::class, 'update']);
    Route::delete('/settings/services/{service}', [ServiceCatalogController::class, 'destroy']);

    Route::get('/settings/inventory-types', [InventoryTypeController::class, 'index']);
    Route::post('/settings/inventory-types', [InventoryTypeController::class, 'store']);
    Route::patch('/settings/inventory-types/{inventoryType}', [InventoryTypeController::class, 'update']);
    Route::delete('/settings/inventory-types/{inventoryType}', [InventoryTypeController::class, 'destroy']);
});
