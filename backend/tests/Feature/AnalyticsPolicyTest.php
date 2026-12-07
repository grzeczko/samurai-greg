<?php

namespace Tests\Feature;

use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class AnalyticsPolicyTest extends TestCase
{
    #[DataProvider('jurisdictions')]
    public function test_only_explicitly_approved_trusted_jurisdictions_can_default_on(array $geo, string $policy): void
    {
        config([
            'analytics.regional_defaults' => true,
            'analytics.approved_jurisdictions' => ['US-OR'],
        ]);

        $this->withServerVariables($geo)
            ->postJson('/api/privacy-policy', ['country' => 'US', 'region' => 'OR'], [
                'X-Forwarded-For' => '192.0.2.40',
                'Analytics-Geo-Country' => 'US',
                'Analytics-Geo-Region' => 'OR',
                'CF-IPCountry' => 'US',
            ])
            ->assertOk()
            ->assertExactJson(['analytics_policy' => $policy, 'policy_version' => '1'])
            ->assertHeader('Cache-Control', 'max-age=0, no-cache, no-store, private')
            ->assertHeaderMissing('Set-Cookie');
    }

    public static function jurisdictions(): array
    {
        return [
            'explicit state' => [['ANALYTICS_GEO_COUNTRY' => 'US', 'ANALYTICS_GEO_REGION' => 'OR'], 'opt_out_permitted'],
            'different state' => [['ANALYTICS_GEO_COUNTRY' => 'US', 'ANALYTICS_GEO_REGION' => 'CA'], 'consent_required'],
            'consent jurisdiction' => [['ANALYTICS_GEO_COUNTRY' => 'FR'], 'consent_required'],
            'unsupported country' => [['ANALYTICS_GEO_COUNTRY' => 'JP'], 'consent_required'],
            'missing state' => [['ANALYTICS_GEO_COUNTRY' => 'US'], 'unknown'],
            'missing province' => [['ANALYTICS_GEO_COUNTRY' => 'CA'], 'unknown'],
            'invalid state' => [['ANALYTICS_GEO_COUNTRY' => 'US', 'ANALYTICS_GEO_REGION' => 'US-OR'], 'unknown'],
            'invalid country' => [['ANALYTICS_GEO_COUNTRY' => 'USA', 'ANALYTICS_GEO_REGION' => 'OR'], 'unknown'],
            'no trusted metadata' => [[], 'unknown'],
        ];
    }

    public function test_release_defaults_and_privacy_controls_override_approved_jurisdictions(): void
    {
        $this->withServerVariables(['ANALYTICS_GEO_COUNTRY' => 'US', 'ANALYTICS_GEO_REGION' => 'OR']);
        $this->postJson('/api/privacy-policy')->assertExactJson([
            'analytics_policy' => 'consent_required',
            'policy_version' => '1',
        ]);

        config([
            'analytics.regional_defaults' => true,
            'analytics.approved_jurisdictions' => ['US-OR'],
            'analytics.policy_version' => '2',
        ]);
        $this->postJson('/api/privacy-policy', [], ['Sec-GPC' => '1'])
            ->assertExactJson(['analytics_policy' => 'privacy_signal', 'policy_version' => '2']);

        config(['analytics.regional_defaults' => false]);
        $this->postJson('/api/privacy-policy')->assertJsonPath('analytics_policy', 'consent_required');

        config(['analytics.enabled' => false]);
        $this->postJson('/api/privacy-policy', [], ['Sec-GPC' => '1'])
            ->assertJsonPath('analytics_policy', 'disabled');
    }
}
