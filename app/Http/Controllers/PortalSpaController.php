<?php

namespace App\Http\Controllers;

use Illuminate\Http\Response;
use Illuminate\Support\Facades\File;

class PortalSpaController extends Controller
{
    public function show(): Response
    {
        $portal = public_path('build/portal.html');
        if (! file_exists($portal)) {
            abort(404);
        }

        $html = File::get($portal);
        $assetBase = rtrim(asset('build'), '/').'/';

        $html = str_replace('/build/', $assetBase, $html);

        return response($html, 200, [
            'Content-Type' => 'text/html; charset=UTF-8',
        ]);
    }
}
