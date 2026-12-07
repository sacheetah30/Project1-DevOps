<?php

use App\Http\Controllers\Api\ProductController;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Storage;

// Health check that also verifies the DB connection (useful for CI/CD smoke tests)
Route::get('/health', function () {
    try {
        DB::connection()->getPdo();
        $db = 'connected';
    } catch (\Throwable $e) {
        $db = 'error: '.$e->getMessage();
    }

    // Can the app write to its (bind-mounted) upload folder?
    $uploadsDir = Storage::disk('public')->path('');
    $storage = is_dir($uploadsDir) && is_writable($uploadsDir) ? 'writable' : 'not writable';

    // Can the app write its (bind-mounted) log folder?
    $logs = is_writable(storage_path('logs')) ? 'writable' : 'not writable';

    return response()->json([
        'status' => 'ok',
        'app' => config('app.name'),
        'env' => config('app.env'),
        'database' => $db,
        'storage' => $storage,
        'logs' => $logs,
    ], $db === 'connected' && $storage === 'writable' && $logs === 'writable' ? 200 : 503);
});

Route::apiResource('products', ProductController::class);
