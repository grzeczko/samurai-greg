<?php

namespace App\Http\Controllers\Api;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class AnalyticsPolicyController
{
    public function __invoke(Request $request): JsonResponse
    {
        $policy = match (true) {
            config('analytics.enabled') !== true => 'disabled',
            $request->header('Sec-GPC') === '1' => 'privacy_signal',
            config('analytics.regional_defaults') !== true => 'consent_required',
            default => $this->classify($request),
        };

        return response()->json([
            'analytics_policy' => $policy,
            'policy_version' => (string) config('analytics.policy_version'),
        ], 200, [
            'Cache-Control' => 'private, no-store, no-cache, max-age=0',
            'X-Robots-Tag' => 'noindex',
        ]);
    }

    private function classify(Request $request): string
    {
        // The origin must provide these server variables independently of HTTP headers.
        $country = $request->server('ANALYTICS_GEO_COUNTRY');
        $region = $request->server('ANALYTICS_GEO_REGION');

        if (! is_string($country) || ! preg_match('/^[A-Z]{2}$/D', $country)) {
            return 'unknown';
        }

        // Require a subdivision for countries whose policy review must account for local law.
        if (in_array($country, ['US', 'CA'], true)) {
            if (! is_string($region) || ! preg_match('/^[A-Z]{2}$/D', $region)) {
                return 'unknown';
            }

            $country .= '-'.$region;
        }

        return in_array($country, config('analytics.approved_jurisdictions'), true)
            ? 'opt_out_permitted'
            : 'consent_required';
    }
}
