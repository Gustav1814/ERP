<?php

return [

    'project_id' => env('FIREBASE_PROJECT_ID', 'hb-erp-c4768'),

    'vapid_key' => env('FIREBASE_VAPID_KEY'),

    'credentials' => [
        'private_key_id' => env('FIREBASE_PRIVATE_KEY_ID'),
        'private_key' => env('FIREBASE_PRIVATE_KEY'),
        'client_email' => env('FIREBASE_CLIENT_EMAIL'),
        'client_id' => env('FIREBASE_CLIENT_ID'),
        'token_uri' => env('FIREBASE_TOKEN_URL', 'https://oauth2.googleapis.com/token'),
    ],

    /** Public web client config (safe to expose to browsers). */
    'web' => [
        'apiKey' => env('FIREBASE_WEB_API_KEY'),
        'authDomain' => env('FIREBASE_WEB_AUTH_DOMAIN'),
        'projectId' => env('FIREBASE_PROJECT_ID', 'hb-erp-c4768'),
        'storageBucket' => env('FIREBASE_WEB_STORAGE_BUCKET'),
        'messagingSenderId' => env('FIREBASE_WEB_MESSAGING_SENDER_ID'),
        'appId' => env('FIREBASE_WEB_APP_ID'),
        'measurementId' => env('FIREBASE_WEB_MEASUREMENT_ID'),
    ],

];
