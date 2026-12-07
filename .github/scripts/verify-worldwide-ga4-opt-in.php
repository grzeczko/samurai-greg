<?php

require __DIR__.'/../../backend/vendor/autoload.php';

$file = $argv[1] ?? '';
if (! is_file($file) || ! is_readable($file)) {
    fwrite(STDERR, "Missing production Laravel environment payload.\n");
    exit(1);
}

try {
    $environment = Dotenv\Dotenv::createArrayBacked(dirname($file), basename($file))->load();
} catch (Throwable) {
    fwrite(STDERR, "Unable to parse the production Laravel environment payload.\n");
    exit(1);
}

$required = [
    'ANALYTICS_ENABLED' => 'true',
    'ANALYTICS_REGIONAL_DEFAULTS' => 'false',
    'ANALYTICS_POLICY_VERSION' => '1',
    'ANALYTICS_APPROVED_JURISDICTIONS' => '',
];

foreach ($required as $key => $expected) {
    if (($environment[$key] ?? null) !== $expected) {
        fwrite(STDERR, "Production analytics configuration check failed for {$key}.\n");
        exit(1);
    }
}

echo "Production analytics configuration check passed.\n";
