<?php

return [
    'enabled' => env('ANALYTICS_ENABLED', true),
    'regional_defaults' => env('ANALYTICS_REGIONAL_DEFAULTS', false),
    'policy_version' => env('ANALYTICS_POLICY_VERSION', '1'),
    'approved_jurisdictions' => array_map('trim', explode(',', env('ANALYTICS_APPROVED_JURISDICTIONS', ''))),
];
