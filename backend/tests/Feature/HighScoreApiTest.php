<?php

namespace Tests\Feature;

use App\Models\HighScore;
use Carbon\CarbonInterface;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class HighScoreApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_high_scores_index_returns_twenty_five_rows_with_placeholders(): void
    {
        HighScore::query()->create([
            'player_name' => 'Greg',
            'location' => 'Chicago',
            'completion_time_ms' => 72000,
            'completion_time_display' => '01:12.00',
            'completed_at' => now(),
            'device_type' => 'desktop',
        ]);

        $response = $this->getJson('/api/high-scores');

        $response
            ->assertOk()
            ->assertJsonPath('scores.0.rank', 1)
            ->assertJsonPath('scores.0.player_name', 'Greg')
            ->assertJsonPath('scores.0.location', 'Chicago')
            ->assertJsonPath('scores.0.device_type', 'desktop')
            ->assertJsonPath('scores.1.rank', 2)
            ->assertJsonPath('scores.1.player_name', 'Awaiting Challenger')
            ->assertJsonPath('scores.1.is_placeholder', true);

        $this->assertCount(25, $response->json('scores'));
    }

    #[DataProvider('submissionAddresses')]
    public function test_high_score_submission_is_accepted_when_board_has_room(
        string $peer,
        array $trustedProxies,
        string $expectedAddress,
    ): void
    {
        Config::set('high_scores.min_time_ms', 30000);
        Config::set('trustedproxy.proxies', $trustedProxies);
        $this->withHeader('X-Forwarded-For', '192.0.2.99, 2001:db8::5')
            ->withHeader('Forwarded', 'for=192.0.2.99');

        [$sessionId, $submissionToken] = $this->createVerifiedRunSession(deathCount: 1, elapsed: 91, peer: $peer);
        $location = '  Chicago  <b>&</b> 東京  ';

        $response = $this
            ->postJson('/api/high-scores', [
                'session_id' => $sessionId,
                'submission_token' => $submissionToken,
                'player_name' => '  <b>Greg</b>  ',
                'location' => $location,
                'ip_address' => '192.0.2.100',
                'completion_time_ms' => 90560,
                'device_type' => 'desktop',
                'death_count' => 1,
                'codexes_collected' => 18,
                'total_codexes' => 18,
                'game_version' => '1.0.0',
            ]);

        $response
            ->assertCreated()
            ->assertJsonPath('accepted', true)
            ->assertJsonPath('rank', 1)
            ->assertJsonPath('score.player_name', 'Greg')
            ->assertJsonPath('score.location', $location)
            ->assertJsonPath('score.device_type', 'desktop')
            ->assertJsonPath('score.completion_time_display', '01:30.56')
            ->assertJsonMissingPath('score.ip_address')
            ->assertJsonMissingPath('score.ip_hash');

        $this->assertDatabaseHas('high_scores', [
            'player_name' => 'Greg',
            'location' => $location,
            'completion_time_ms' => 90560,
            'device_type' => 'desktop',
        ]);

        $score = HighScore::findOrFail($response->json('score.id'));
        $this->assertSame($expectedAddress, $score->ip_address);
        $this->assertNotNull($score->getRawOriginal('ip_address'));
        $this->assertNotSame($expectedAddress, $score->getRawOriginal('ip_address'));
        $this->assertArrayNotHasKey('ip_address', $score->toArray());

        foreach (['/api/high-scores', '/api/high-scores?view=chronicle'] as $url) {
            $this->getJson($url)->assertOk()
                ->assertJsonPath('scores.0.location', $location)
                ->assertJsonMissingPath('scores.0.ip_address')
                ->assertJsonMissingPath('scores.0.ip_hash');
        }
    }

    public static function submissionAddresses(): array
    {
        return [
            'direct IPv4 ignores forwarding headers' => ['198.51.100.10', [], '198.51.100.10'],
            'direct IPv6 ignores forwarding headers' => ['2001:db8::10', ['10.10.2.0/24'], '2001:db8::10'],
            'trusted proxy takes the nearest untrusted hop' => ['10.10.2.10', ['10.10.2.0/24'], '2001:db8::5'],
        ];
    }

    public function test_ip_migration_preserves_existing_rows(): void
    {
        Schema::table('high_scores', fn ($table) => $table->dropColumn('ip_address'));
        $id = DB::table('high_scores')->insertGetId([
            'player_name' => 'Historical Warrior',
            'location' => '  New  York  ',
            'completion_time_ms' => 72000,
            'completion_time_display' => '01:12.00',
            'completed_at' => now(),
            'device_type' => 'desktop',
            'ip_hash' => 'legacy hash',
        ]);
        $before = DB::table('high_scores')->find($id);

        $migration = require database_path('migrations/2026_12_02_000002_add_ip_address_to_high_scores.php');
        $migration->up();
        $migration->up();

        $this->assertEquals((object) [...(array) $before, 'ip_address' => null], DB::table('high_scores')->find($id));
        $this->assertNull(HighScore::findOrFail($id)->ip_address);
        $this->getJson('/api/high-scores?view=chronicle')->assertOk()
            ->assertJsonPath('scores.0.location', '  New  York  ')
            ->assertJsonMissingPath('scores.0.ip_address');
    }

    public function test_high_score_submission_rejects_impossible_times(): void
    {
        Config::set('high_scores.min_time_ms', 30000);

        [$sessionId, $submissionToken] = $this->createVerifiedRunSession();

        $response = $this->postJson('/api/high-scores', [
            'session_id' => $sessionId,
            'submission_token' => $submissionToken,
            'player_name' => 'Speedrunner',
            'location' => 'Nowhere',
            'completion_time_ms' => 2500,
            'device_type' => 'desktop',
        ]);

        $response
            ->assertStatus(422)
            ->assertJsonValidationErrors('completion_time_ms');
    }

    public function test_high_score_submission_must_beat_twenty_fifth_place(): void
    {
        Config::set('high_scores.min_time_ms', 1000);

        for ($index = 1; $index <= 25; $index++) {
            HighScore::query()->create([
                'player_name' => "Runner {$index}",
                'location' => 'Dojo',
                'completion_time_ms' => 60000 + $index,
                'completion_time_display' => '01:00.00',
                'completed_at' => now()->subMinutes(30 - $index),
                'device_type' => 'desktop',
            ]);
        }

        [$slowSessionId, $slowSubmissionToken] = $this->createVerifiedRunSession(elapsed: 62);

        $slowResponse = $this->withServerVariables(['REMOTE_ADDR' => '127.0.1.1'])
            ->withHeader('User-Agent', 'Samurai Test Browser')
            ->postJson('/api/high-scores', [
            'session_id' => $slowSessionId,
            'submission_token' => $slowSubmissionToken,
            'player_name' => 'Too Slow',
            'location' => 'Dojo',
            'completion_time_ms' => 61000,
            'device_type' => 'tablet',
            'codexes_collected' => 18,
            'total_codexes' => 18,
            'death_count' => 0,
        ]);

        $slowResponse
            ->assertOk()
            ->assertJsonPath('accepted', false)
            ->assertJsonPath('not_qualified', true);
        $this->assertDatabaseCount('high_scores', 25);

        [$fastSessionId, $fastSubmissionToken] = $this->createVerifiedRunSession(elapsed: 61);

        $fastResponse = $this->withServerVariables(['REMOTE_ADDR' => '127.0.1.1'])
            ->withHeader('User-Agent', 'Samurai Test Browser')
            ->postJson('/api/high-scores', [
            'session_id' => $fastSessionId,
            'submission_token' => $fastSubmissionToken,
            'player_name' => 'Fast Enough',
            'location' => 'Dojo',
            'completion_time_ms' => 60010,
            'device_type' => 'mobile',
            'codexes_collected' => 18,
            'total_codexes' => 18,
            'death_count' => 0,
        ]);

        $fastResponse
            ->assertCreated()
            ->assertJsonPath('accepted', true);
    }

    public function test_high_score_submission_requires_a_verified_run_session(): void
    {
        $response = $this->postJson('/api/high-scores', [
            'player_name' => 'Intruder',
            'location' => 'Spoofed',
            'completion_time_ms' => 60000,
            'device_type' => 'desktop',
            'codexes_collected' => 18,
            'total_codexes' => 18,
            'death_count' => 0,
        ]);

        $response
            ->assertStatus(422)
            ->assertJsonValidationErrors(['session_id', 'submission_token']);
    }

    public function test_chronicle_paginates_recorded_runs_and_omits_private_fields(): void
    {
        $completedAt = now();
        for ($i = 1; $i <= 27; $i++) {
            HighScore::query()->create([
                'player_name' => "Warrior {$i}",
                'location' => 'Dojo',
                'device_type' => 'desktop',
                'completion_time_ms' => 60000,
                'completion_time_display' => '01:00.00',
                'completed_at' => $completedAt,
                'codexes_collected' => 18,
                'total_codexes' => 18,
                'is_flagged' => $i === 1,
                'ip_hash' => 'private',
                'user_agent_hash' => 'private',
            ]);
        }

        $this->getJson('/api/high-scores?view=chronicle')
            ->assertOk()
            ->assertJsonCount(25, 'scores')
            ->assertJsonPath('statistics.recorded_runs', 26)
            ->assertJsonPath('statistics.perfect_collections', 26)
            ->assertJsonPath('statistics.fastest_time', '01:00.00')
            ->assertJsonPath('scores.0.player_name', 'Warrior 2')
            ->assertJsonPath('scores.0.location', 'Dojo')
            ->assertJsonPath('scores.0.device_type', 'desktop')
            ->assertJsonMissingPath('scores.0.ip_hash')
            ->assertJsonMissingPath('scores.0.user_agent_hash')
            ->assertJsonPath('next_page', 2);

        $this->getJson('/api/high-scores?view=chronicle&page=2')
            ->assertOk()
            ->assertJsonCount(1, 'scores')
            ->assertJsonPath('scores.0.rank', 26)
            ->assertJsonPath('scores.0.player_name', 'Warrior 27')
            ->assertJsonPath('next_page', null);
    }

    public function test_chronicle_empty_archive_contains_no_placeholder_rows(): void
    {
        $this->getJson('/api/high-scores?view=chronicle')
            ->assertOk()
            ->assertJsonPath('scores', [])
            ->assertJsonPath('statistics.recorded_runs', 0)
            ->assertJsonPath('statistics.fastest_time', null)
            ->assertJsonPath('next_page', null);
    }

    public function test_device_rankings_filter_before_the_limit_and_keep_stable_ties(): void
    {
        Config::set('high_scores.limit', 3);
        $completedAt = now();
        $this->addScore('Fast Desktop', 'desktop', 50000, $completedAt);
        $this->addScore('Fast Tablet', 'tablet', 51000, $completedAt);
        $this->addScore('Unknown Device', 'legacy', 52000, $completedAt);
        $this->addScore('Later Mobile', 'mobile', 60000, $completedAt);
        $this->addScore('Earlier Mobile', 'mobile', 60000, $completedAt->copy()->subMinute());
        $this->addScore('Same Timestamp Mobile', ' Mobile ', 60000, $completedAt->copy()->subMinute());
        $this->addScore('Slow Mobile', 'mobile', 65000, $completedAt);
        $this->addScore('Flagged Mobile', 'mobile', 40000, $completedAt, ['is_flagged' => true]);
        $this->addScore('Unverified Mobile', 'mobile', 41000, $completedAt, ['is_verified' => false]);

        $this->getJson('/api/high-scores')->assertOk()
            ->assertJsonPath('scores.2.device_type', null)
            ->assertJsonPath('qualification_limit', 3);

        foreach (['desktop' => 'Fast Desktop', 'tablet' => 'Fast Tablet'] as $device => $name) {
            $this->getJson("/api/high-scores?device_type={$device}")->assertOk()
                ->assertJsonCount(1, 'scores')
                ->assertJsonPath('scores.0.rank', 1)
                ->assertJsonPath('scores.0.player_name', $name)
                ->assertJsonPath('scores.0.device_type', $device);
        }

        $response = $this->getJson('/api/high-scores?device_type=mobile')->assertOk();
        $this->assertSame([1, 2, 3], array_column($response->json('scores'), 'rank'));
        $this->assertSame(
            ['Earlier Mobile', 'Same Timestamp Mobile', 'Later Mobile'],
            array_column($response->json('scores'), 'player_name')
        );
        $this->assertSame(['mobile', 'mobile', 'mobile'], array_column($response->json('scores'), 'device_type'));
    }

    public function test_device_filter_rejects_invalid_values_and_arrays(): void
    {
        foreach (['watch', 'unknown', '', 'Desktop'] as $invalid) {
            $this->getJson("/api/high-scores?device_type={$invalid}")->assertUnprocessable()
                ->assertJsonValidationErrors('device_type');
        }
        $this->getJson('/api/high-scores?view=chronicle&device_type[]=tablet')->assertUnprocessable()
            ->assertJsonValidationErrors('device_type');
    }

    public function test_device_chronicle_scopes_pagination_stats_and_public_fields(): void
    {
        $completedAt = now();
        for ($i = 1; $i <= 26; $i++) {
            $this->addScore("Tablet {$i}", 'tablet', 60000, $completedAt, [
                'codexes_collected' => $i === 26 ? 17 : 18,
                'ip_hash' => 'private',
                'user_agent_hash' => 'private',
            ]);
        }
        $this->addScore('Faster Desktop', 'desktop', 50000, $completedAt, ['completion_time_display' => '00:50.00']);
        $this->addScore('Flagged Tablet', 'tablet', 40000, $completedAt, ['is_flagged' => true]);
        $this->addScore('Unverified Tablet', 'tablet', 41000, $completedAt, ['is_verified' => false]);

        $first = $this->getJson('/api/high-scores?view=chronicle&device_type=tablet')->assertOk()
            ->assertJsonCount(25, 'scores')
            ->assertJsonPath('scores.0.player_name', 'Tablet 1')
            ->assertJsonPath('next_page', 2)
            ->assertJsonPath('statistics', ['recorded_runs' => 26, 'fastest_time' => '01:00.00', 'perfect_collections' => 25]);

        $publicFields = ['id', 'rank', 'player_name', 'location', 'device_type', 'completion_time_ms',
            'completion_time_display', 'completed_at', 'codexes_collected', 'total_codexes', 'is_placeholder'];
        $this->assertEqualsCanonicalizing($publicFields, array_keys($first->json('scores.0')));

        $this->getJson('/api/high-scores?view=chronicle&device_type=tablet&page=2')->assertOk()
            ->assertJsonCount(1, 'scores')
            ->assertJsonPath('scores.0.rank', 26)
            ->assertJsonPath('scores.0.player_name', 'Tablet 26')
            ->assertJsonMissingPath('statistics')
            ->assertJsonPath('next_page', null);

        $this->getJson('/api/high-scores?view=chronicle&device_type=mobile')->assertOk()
            ->assertJsonPath('scores', [])
            ->assertJsonPath('statistics', ['recorded_runs' => 0, 'fastest_time' => null, 'perfect_collections' => 0])
            ->assertJsonPath('next_page', null);
        $this->getJson('/api/high-scores?device_type=mobile')->assertOk()->assertJsonPath('scores', []);
    }

    private function addScore(string $name, string $device, int $milliseconds, CarbonInterface $completedAt, array $overrides = []): void
    {
        HighScore::query()->create([
            'player_name' => $name,
            'location' => 'Dojo',
            'device_type' => $device,
            'completion_time_ms' => $milliseconds,
            'completion_time_display' => '01:00.00',
            'completed_at' => $completedAt,
            'codexes_collected' => 18,
            'total_codexes' => 18,
            ...$overrides,
        ]);
    }

    public function test_submission_requires_portal_after_boss_and_is_idempotent(): void
    {
        [$sessionId, $token] = $this->createVerifiedRunSession(enterPortal: false, defeatBoss: false);
        $this->reportProgress($sessionId, $token, 'quest_completed')->assertUnprocessable();
        $this->reportProgress($sessionId, $token, 'boss_defeated')->assertOk();

        $run = [
            'session_id' => $sessionId,
            'submission_token' => $token,
            'player_name' => 'Warrior',
            'location' => 'Dojo',
            'device_type' => 'desktop',
            'completion_time_ms' => 60000,
            'codexes_collected' => 18,
            'total_codexes' => 18,
        ];

        $this->postJson('/api/high-scores', $run)->assertUnprocessable();
        $this->assertDatabaseCount('high_scores', 0);
        $this->reportProgress($sessionId, $token, 'quest_completed')->assertOk();
        $this->postJson('/api/high-scores', [...$run, 'completion_time_ms' => 70000])->assertUnprocessable();
        $first = $this->postJson('/api/high-scores', $run)->assertCreated();
        $this->reportProgress($sessionId, $token, 'quest_completed')->assertOk();
        $this->postJson('/api/high-scores', $run)
            ->assertOk()
            ->assertJsonPath('accepted', true)
            ->assertJsonPath('rank', $first->json('rank'))
            ->assertJsonPath('score.id', $first->json('score.id'))
            ->assertJsonPath('score.completion_time_ms', 60000)
            ->assertJsonMissingPath('score.ip_address')
            ->assertJsonMissingPath('session_id')
            ->assertJsonMissingPath('submission_token');
        $this->assertDatabaseCount('high_scores', 1);
    }

    private function reportProgress(string $sessionId, string $token, string $event, array $details = []): TestResponse
    {
        return $this
            ->postJson("/api/high-scores/session/{$sessionId}", [
                'submission_token' => $token,
                'event_type' => $event,
                ...$details,
            ]);
    }

    private function createVerifiedRunSession(int $deathCount = 0, int $elapsed = 60, bool $enterPortal = true, bool $defeatBoss = true, string $peer = '127.0.1.1'): array
    {
        $sessionResponse = $this
            ->withServerVariables(['REMOTE_ADDR' => $peer])
            ->withHeader('User-Agent', 'Samurai Test Browser')
            ->postJson('/api/high-scores/session');

        $sessionResponse
            ->assertCreated()
            ->assertJsonPath('success', true);

        $sessionId = $sessionResponse->json('session_id');
        $submissionToken = $sessionResponse->json('submission_token');

        $this->reportProgress($sessionId, $submissionToken, 'codex_collected', [
            'codexes_collected' => 18,
            'total_codexes' => 18,
        ])->assertOk();

        if ($deathCount > 0) {
            $this->reportProgress($sessionId, $submissionToken, 'player_died', [
                'death_count' => $deathCount,
            ])->assertOk();
        }

        $this->travel($elapsed)->seconds();

        if ($defeatBoss) {
            $this->reportProgress($sessionId, $submissionToken, 'boss_defeated', [
                'codexes_collected' => 18,
                'total_codexes' => 18,
            ])->assertOk();
        }

        if ($enterPortal) {
            $this->reportProgress($sessionId, $submissionToken, 'quest_completed')->assertOk();
        }

        return [$sessionId, $submissionToken];
    }
}
