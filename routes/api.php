<?php

use App\Http\Controllers\Api\Admin\NotificationScenariosController;
use App\Http\Controllers\Api\Admin\ActivityLogsController as AdminActivityLogsController;
use App\Http\Controllers\Api\Admin\RolesController as AdminRolesController;
use App\Http\Controllers\Api\Admin\UsersController as AdminUsersController;
use App\Http\Controllers\Api\AdminAuthController;
use App\Http\Controllers\Api\AuthLogoutController;
use App\Http\Controllers\Api\AuthMeController;
use App\Http\Controllers\Api\AuthPasswordController;
use App\Http\Controllers\Api\CompanyPortal\PortalAuthController;
use App\Http\Controllers\Api\CompanyPortal\PortalCompanyController;
use App\Http\Controllers\Api\CompanyPortal\PortalDashboardController;
use App\Http\Controllers\Api\CompanyPortal\PortalOrdersController;
use App\Http\Controllers\Api\FcmTokenController;
use App\Http\Controllers\Api\UserNotificationsController;
use App\Http\Controllers\Api\FirebaseConfigController;
use App\Http\Controllers\Api\WorkspaceThemeController;
use App\Http\Controllers\Api\Crm\AccountManagerController;
use App\Http\Controllers\Api\Crm\AiReportingController;
use App\Http\Controllers\Api\Crm\CompanyLookupController;
use App\Http\Controllers\Api\Crm\CompanyPortalSettingsController;
use App\Http\Controllers\Api\Crm\AdminDashboardController;
use App\Http\Controllers\Api\Crm\DockDashboardController;
use App\Http\Controllers\Api\Crm\DashboardSummaryController;
use App\Http\Controllers\Api\Crm\DeviceController;
use App\Http\Controllers\Api\Crm\ImportCommitController;
use App\Http\Controllers\Api\Crm\IndustryTypeController;
use App\Http\Controllers\Api\Crm\IntakeController;
use App\Http\Controllers\Api\Crm\ItadDashboardController;
use App\Http\Controllers\Api\Crm\InventoryTypeController;
use App\Http\Controllers\Api\Crm\MarketplaceDashboardController;
use App\Http\Controllers\Api\Crm\MarketplaceListedTypeOptionController;
use App\Http\Controllers\Api\Crm\MarketplaceListingStatusOptionController;
use App\Http\Controllers\Api\Crm\MarketplacePkStatusOptionController;
use App\Http\Controllers\Api\Crm\MarketplacePendingOrdersController;
use App\Http\Controllers\Api\Crm\MarketplaceProcessedRowsController;
use App\Http\Controllers\Api\Crm\MarketplaceReturnsRowsController;
use App\Http\Controllers\Api\Crm\NextStepOptionController;
use App\Http\Controllers\Api\Crm\OrderIngestController;
use App\Http\Controllers\Api\Crm\OrdersListController;
use App\Http\Controllers\Api\Crm\PrebuiltReportController;
use App\Http\Controllers\Api\Crm\ReportQueryController;
use App\Http\Controllers\Api\Crm\PickupByOptionController;
use App\Http\Controllers\Api\Crm\ReturnsTrackingController;
use App\Http\Controllers\Api\Crm\ServiceCatalogController;
use App\Http\Controllers\Api\Crm\SettingsCatalogController;
use App\Permissions\ErpOrderDetailEditPermissions;
use App\Permissions\ErpOrderViewPermissions;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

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

Route::prefix('v1/company-portal/auth')->group(function () {
    Route::post('/login', [PortalAuthController::class, 'login']);
    Route::middleware(['auth:sanctum', 'company_portal'])->group(function () {
        Route::get('/me', [PortalAuthController::class, 'me']);
        Route::post('/logout', [PortalAuthController::class, 'logout']);
    });
});

Route::middleware(['auth:sanctum', 'company_portal'])->prefix('v1/company-portal')->group(function () {
    Route::get('/dashboard', [PortalDashboardController::class, 'show']);
    Route::get('/company', [PortalCompanyController::class, 'show']);
    Route::get('/orders', [PortalOrdersController::class, 'index']);
    Route::get('/orders/{order}/certificates/{certificateIndex}/link', [PortalOrdersController::class, 'certificateLink'])
        ->whereNumber('order')
        ->whereNumber('certificateIndex');
    Route::get('/orders/{order}', [PortalOrdersController::class, 'show']);
});

Route::prefix('v1/auth')->group(function () {
    Route::get('/firebase-config', [FirebaseConfigController::class, 'show']);
    Route::post('/admin/login', [AdminAuthController::class, 'login']);
    Route::middleware('auth:sanctum')->get('/me', [AuthMeController::class, 'show']);
    Route::middleware('auth:sanctum')->post('/logout', [AuthLogoutController::class, 'store']);
    Route::middleware('auth:sanctum')->post('/change-password', [AuthPasswordController::class, 'change']);
    Route::middleware('auth:sanctum')->put('/fcm-token', [FcmTokenController::class, 'update']);
    Route::middleware('auth:sanctum')->delete('/fcm-token', [FcmTokenController::class, 'destroy']);
    Route::middleware('auth:sanctum')->get('/notifications', [UserNotificationsController::class, 'index']);
    Route::middleware('auth:sanctum')->get('/notifications/unread-count', [UserNotificationsController::class, 'unreadCount']);
    Route::middleware('auth:sanctum')->post('/notifications/mark-all-read', [UserNotificationsController::class, 'markAllRead']);
    Route::middleware('auth:sanctum')->patch('/notifications/{userNotification}/read', [UserNotificationsController::class, 'markRead']);
    Route::middleware('auth:sanctum')->delete('/notifications/{userNotification}', [UserNotificationsController::class, 'destroy']);
});

Route::prefix('v1')->group(function () {
    Route::get('/workspace/theme', [WorkspaceThemeController::class, 'show']);
    Route::middleware('auth:sanctum')->patch('/workspace/theme', [WorkspaceThemeController::class, 'update']);
});
Route::prefix('v1/crm')->group(function () {
    Route::post('/intake', [IntakeController::class, 'store']);
    Route::post('/intake/capture', [IntakeController::class, 'store']);

    // Internal CRM ↔ ERP integration (same server / private network; no API token).
    Route::prefix('integration')->group(function () {
        Route::get('/industry-types', [IndustryTypeController::class, 'index']);
        Route::post('/industry-types', [IndustryTypeController::class, 'store']);
        Route::patch('/industry-types/{industryType}', [IndustryTypeController::class, 'update']);
        Route::delete('/industry-types/{industryType}', [IndustryTypeController::class, 'destroy']);
        Route::post('/returns-tracking', [ReturnsTrackingController::class, 'store']);
    });
});
Route::middleware('auth:sanctum')->prefix('v1/crm')->group(function () {

    // Dashboard / intake
    Route::middleware('permission:dashboard.view,sanctum')->group(function () {
        Route::get('/dashboard/summary', [DashboardSummaryController::class, 'show']);
        Route::get('/intake/pending', [IntakeController::class, 'pending']);
        Route::get('/intake/pending/{id}', [IntakeController::class, 'show']);
        Route::post('/intake/pending/{id}/discard', [IntakeController::class, 'discard']);
        Route::post('/import/commit', [ImportCommitController::class, 'store']);
        Route::middleware('permission:'.implode('|', ErpOrderViewPermissions::INBOUND_VIEW).',sanctum')->group(function () {
            Route::get('/dashboard/dock', [DockDashboardController::class, 'show']);
        });
        Route::middleware('permission:'.implode('|', ErpOrderViewPermissions::ITAD_VIEW).',sanctum')->group(function () {
            Route::get('/dashboard/itad', [ItadDashboardController::class, 'show']);
        });
        Route::middleware('permission:marketplace.view,sanctum')->group(function () {
            Route::get('/dashboard/marketplace', [MarketplaceDashboardController::class, 'show']);
        });
        Route::get('/dashboard/admin', [AdminDashboardController::class, 'show']);
    });

    // Devices (flat summary view)
    Route::middleware('permission:orders.view,sanctum')->group(function () {
        Route::get('/devices', [DeviceController::class, 'index']);
    });

    Route::middleware('permission:marketplace.view,sanctum')->group(function () {
        Route::get('/marketplace/returns-rows', [MarketplaceReturnsRowsController::class, 'index']);
        Route::get('/marketplace/pending-orders', [MarketplacePendingOrdersController::class, 'index']);
        Route::get('/marketplace/processed-rows', [MarketplaceProcessedRowsController::class, 'index']);
    });

    // Companies
    Route::middleware('permission:companies.view,sanctum')->group(function () {
        Route::get('/companies/search', [CompanyLookupController::class, 'search']);
    });
    Route::middleware('permission:companies.view|reporting.view|reporting.edit,sanctum')->group(function () {
        Route::get('/companies', [CompanyLookupController::class, 'index']);
        Route::get('/companies/options', [CompanyLookupController::class, 'options']);
        Route::get('/reports/prebuilt', [PrebuiltReportController::class, 'index']);
        Route::post('/reports/query', [ReportQueryController::class, 'query']);
        Route::post('/reports/filter-options', [ReportQueryController::class, 'filterOptions']);
        Route::get('/reports/erp-document', [PrebuiltReportController::class, 'document']);
        Route::get('/reports/orders/resolve', [PrebuiltReportController::class, 'resolveOrder']);
        Route::get('/reports/orders/{order}/journey', [PrebuiltReportController::class, 'orderJourney'])->whereNumber('order');
    });
    Route::middleware('permission:ai_reporting.view,sanctum')->group(function () {
        Route::get('/ai-reporting/conversations', [AiReportingController::class, 'conversations']);
        Route::post('/ai-reporting/conversations', [AiReportingController::class, 'createConversation']);
        Route::get('/ai-reporting/conversations/{conversation}', [AiReportingController::class, 'messages'])->whereNumber('conversation');
        Route::delete('/ai-reporting/conversations/{conversation}', [AiReportingController::class, 'deleteConversation'])->whereNumber('conversation');
        Route::post('/ai-reporting/conversations/{conversation}/messages', [AiReportingController::class, 'ask'])->whereNumber('conversation');
        Route::get('/ai-reporting/conversations/{conversation}/messages/{message}/results', [AiReportingController::class, 'messageResults'])
            ->whereNumber('conversation')
            ->whereNumber('message');
    });
    Route::middleware('permission:companies.edit|orders.detail.pickup.edit|orders.detail.contact.edit,sanctum')->group(function () {
        Route::patch('/companies/{company}', [CompanyLookupController::class, 'update']);
    });
    Route::middleware('permission:companies.edit,sanctum')->group(function () {
        Route::delete('/companies/{company}', [CompanyLookupController::class, 'destroy']);
    });

    // Orders
    Route::middleware('permission:orders.detail.marketplace.edit|orders.detail.summary_table.edit,sanctum')->group(function () {
        Route::patch('/orders/{order}/marketplace-summary-row', [OrderIngestController::class, 'patchMarketplaceSummaryRow']);
        Route::patch('/orders/{order}/returns-summary-row', [OrderIngestController::class, 'patchReturnsSummaryRow']);
    });
    Route::middleware(ErpOrderViewPermissions::middleware())->group(function () {
        Route::get('/orders', [OrdersListController::class, 'index']);
        Route::get('/orders/{order}', [OrderIngestController::class, 'show']);
        Route::get('/orders/{order}/lead-information', [OrderIngestController::class, 'leadInformation']);
        Route::post('/orders/{order}/unsaved-changes-discarded', [OrderIngestController::class, 'logUnsavedChangesDiscarded']);
        Route::get('/orders/{order}/certificates/{certificateIndex}/link', [OrderIngestController::class, 'certificateLink']);
        Route::get('/orders/{order}/certificates/{certificateIndex}', [OrderIngestController::class, 'certificate']);
        Route::get('/orders/{order}/pickup-photos/{photoIndex}/link', [OrderIngestController::class, 'pickupPhotoLink']);
        Route::get('/orders/{order}/lead-images/{imageIndex}/link', [OrderIngestController::class, 'leadImageLink'])
            ->whereNumber('imageIndex');
        Route::get('/orders/{order}/summary-row-photos/{photoIndex}/link', [OrderIngestController::class, 'summaryRowPhotoLink'])
            ->whereNumber('photoIndex');
    });
    Route::middleware('permission:orders.create|orders.edit,sanctum')->group(function () {
        Route::post('/orders', [OrderIngestController::class, 'store']);
    });
    Route::middleware('permission:orders.detail.marketplace.edit,sanctum')->group(function () {
        Route::post('/orders/{order}/push-marketplace', [OrderIngestController::class, 'pushToMarketplace']);
    });
    Route::middleware('permission:orders.edit,sanctum')->group(function () {
        Route::delete('/orders/{order}', [OrderIngestController::class, 'destroy']);
    });
    Route::middleware(ErpOrderDetailEditPermissions::orderPatchMiddleware())->group(function () {
        Route::patch('/orders/{order}', [OrderIngestController::class, 'update']);
    });
    Route::middleware('permission:orders.edit|orders.upload_certificates,sanctum')->group(function () {
        Route::post('/orders/{order}/certificates/presign', [OrderIngestController::class, 'presignCertificateUploads']);
        Route::post('/orders/{order}/certificates/register', [OrderIngestController::class, 'registerCertificates']);
        Route::post('/orders/{order}/certificates', [OrderIngestController::class, 'uploadCertificates']);
    });
    Route::middleware('permission:orders.edit|orders.detail.pickup.edit,sanctum')->group(function () {
        Route::post('/orders/{order}/lead-images/presign', [OrderIngestController::class, 'presignLeadImageUploads']);
        Route::post('/orders/{order}/lead-images/register', [OrderIngestController::class, 'registerLeadImages']);
        Route::post('/orders/{order}/lead-images', [OrderIngestController::class, 'uploadLeadImages']);
        Route::delete('/orders/{order}/lead-images/{imageIndex}', [OrderIngestController::class, 'deleteLeadImage'])
            ->whereNumber('imageIndex');
    });
    Route::middleware('permission:orders.edit|orders.upload_pickup_photos,sanctum')->group(function () {
        Route::post('/orders/{order}/pickup-photos/presign', [OrderIngestController::class, 'presignPickupPhotoUploads']);
        Route::post('/orders/{order}/pickup-photos/register', [OrderIngestController::class, 'registerPickupPhotos']);
        Route::post('/orders/{order}/pickup-photos', [OrderIngestController::class, 'uploadPickupPhotos']);
        Route::delete('/orders/{order}/pickup-photos/{photoIndex}', [OrderIngestController::class, 'deletePickupPhoto'])
            ->whereNumber('photoIndex');
    });
    Route::middleware(ErpOrderViewPermissions::middleware())->group(function () {
        Route::post('/orders/{order}/summary-row-photos/presign', [OrderIngestController::class, 'presignSummaryRowPhotoUploads']);
        Route::post('/orders/{order}/summary-row-photos/register', [OrderIngestController::class, 'registerSummaryRowPhotos']);
        Route::post('/orders/{order}/summary-row-photos', [OrderIngestController::class, 'uploadSummaryRowPhotos']);
        Route::delete('/orders/{order}/summary-row-photos/{photoIndex}', [OrderIngestController::class, 'deleteSummaryRowPhoto'])
            ->whereNumber('photoIndex');
    });
    // Read-only catalog data used across order detail (not limited to Settings page access).
    Route::get('/settings/catalog', [SettingsCatalogController::class, 'index']);
    Route::get('/settings/inventory-types', [InventoryTypeController::class, 'index']);
    Route::get('/settings/marketplace-pk-statuses', [MarketplacePkStatusOptionController::class, 'index']);
    Route::get('/settings/marketplace-listing-statuses', [MarketplaceListingStatusOptionController::class, 'index']);
    Route::get('/settings/marketplace-listed-types', [MarketplaceListedTypeOptionController::class, 'index']);

    // Settings (CRM options used in ERP)
    Route::middleware('permission:settings.view,sanctum')->group(function () {
        Route::get('/settings/services', [ServiceCatalogController::class, 'index']);
        Route::get('/settings/pickup-by', [PickupByOptionController::class, 'index']);
        Route::get('/settings/next-steps', [NextStepOptionController::class, 'index']);
        Route::get('/settings/industry-types', [IndustryTypeController::class, 'index']);
        Route::get('/settings/account-managers', [AccountManagerController::class, 'index']);
    });
    Route::middleware('permission:settings.view|settings.manage,sanctum')->group(function () {
        Route::get('/settings/company-portal-users', [CompanyPortalSettingsController::class, 'index']);
        Route::get('/settings/notification-scenarios', [NotificationScenariosController::class, 'index']);
    });
    Route::middleware('permission:settings.manage,sanctum')->group(function () {
        Route::patch('/settings/company-portal-users/{companyUser}', [CompanyPortalSettingsController::class, 'update']);

        Route::post('/settings/services', [ServiceCatalogController::class, 'store']);
        Route::patch('/settings/services/{service}', [ServiceCatalogController::class, 'update']);
        Route::delete('/settings/services/{service}', [ServiceCatalogController::class, 'destroy']);

        Route::post('/settings/inventory-types', [InventoryTypeController::class, 'store']);
        Route::patch('/settings/inventory-types/{inventoryType}', [InventoryTypeController::class, 'update']);
        Route::delete('/settings/inventory-types/{inventoryType}', [InventoryTypeController::class, 'destroy']);

        Route::post('/settings/pickup-by', [PickupByOptionController::class, 'store']);
        Route::patch('/settings/pickup-by/{pickupByOption}', [PickupByOptionController::class, 'update']);
        Route::delete('/settings/pickup-by/{pickupByOption}', [PickupByOptionController::class, 'destroy']);

        Route::post('/settings/next-steps', [NextStepOptionController::class, 'store']);
        Route::patch('/settings/next-steps/{nextStepOption}', [NextStepOptionController::class, 'update']);
        Route::delete('/settings/next-steps/{nextStepOption}', [NextStepOptionController::class, 'destroy']);

        Route::post('/settings/marketplace-pk-statuses', [MarketplacePkStatusOptionController::class, 'store']);
        Route::patch('/settings/marketplace-pk-statuses/{marketplacePkStatusOption}', [MarketplacePkStatusOptionController::class, 'update']);
        Route::delete('/settings/marketplace-pk-statuses/{marketplacePkStatusOption}', [MarketplacePkStatusOptionController::class, 'destroy']);

        Route::post('/settings/marketplace-listing-statuses', [MarketplaceListingStatusOptionController::class, 'store']);
        Route::patch('/settings/marketplace-listing-statuses/{marketplaceListingStatusOption}', [MarketplaceListingStatusOptionController::class, 'update']);
        Route::delete('/settings/marketplace-listing-statuses/{marketplaceListingStatusOption}', [MarketplaceListingStatusOptionController::class, 'destroy']);

        Route::post('/settings/marketplace-listed-types', [MarketplaceListedTypeOptionController::class, 'store']);
        Route::patch('/settings/marketplace-listed-types/{marketplaceListedTypeOption}', [MarketplaceListedTypeOptionController::class, 'update']);
        Route::delete('/settings/marketplace-listed-types/{marketplaceListedTypeOption}', [MarketplaceListedTypeOptionController::class, 'destroy']);

        Route::post('/settings/industry-types', [IndustryTypeController::class, 'store']);
        Route::patch('/settings/industry-types/{industryType}', [IndustryTypeController::class, 'update']);
        Route::delete('/settings/industry-types/{industryType}', [IndustryTypeController::class, 'destroy']);

        Route::post('/settings/account-managers', [AccountManagerController::class, 'store']);
        Route::patch('/settings/account-managers/{accountManager}', [AccountManagerController::class, 'update']);
        Route::delete('/settings/account-managers/{accountManager}', [AccountManagerController::class, 'destroy']);

        Route::post('/settings/notification-scenarios/send-direct', [NotificationScenariosController::class, 'sendDirect']);
        Route::post('/settings/notification-scenarios', [NotificationScenariosController::class, 'store']);
        Route::patch('/settings/notification-scenarios/{notificationScenario}', [NotificationScenariosController::class, 'update']);
        Route::delete('/settings/notification-scenarios/{notificationScenario}', [NotificationScenariosController::class, 'destroy']);
        Route::post('/settings/notification-scenarios/{notificationScenario}/send', [NotificationScenariosController::class, 'send']);
    });
});

Route::middleware(['auth:sanctum'])->prefix('v1/admin')->group(function () {
    /** Role list + permission catalog: needed for user forms (assign role) and roles UI. */
    Route::middleware('permission:users.manage|roles.manage,sanctum')->group(function () {
        Route::get('/roles', [AdminRolesController::class, 'index']);
    });

    Route::middleware('permission:users.manage,sanctum')->group(function () {
        Route::get('/users', [AdminUsersController::class, 'index']);
        Route::post('/users', [AdminUsersController::class, 'store']);
        Route::patch('/users/{user}', [AdminUsersController::class, 'update']);
    });

    Route::middleware('permission:roles.manage,sanctum')->group(function () {
        Route::post('/roles', [AdminRolesController::class, 'store']);
        Route::patch('/roles/{role}', [AdminRolesController::class, 'update']);
    });

    Route::middleware('permission:auditlogs.view,sanctum')->group(function () {
        Route::get('/activity-logs/actions', [AdminActivityLogsController::class, 'actions']);
        Route::get('/activity-logs', [AdminActivityLogsController::class, 'index']);
    });
});
