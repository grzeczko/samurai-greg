<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\HighScore;
use App\Models\HighScoreRunSession;
use App\Http\Requests\StoreHighScoreRequest;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class HighScoreController extends Controller
{
    private const PUBLIC_SCORE_COLUMNS = [
        'id', 'player_name', 'location', 'completion_time_ms', 'completion_time_display',
        'completed_at', 'codexes_collected', 'total_codexes', 'device_type',
    ];

    private const QUEST_CODEX_COUNT = 18;

    public function createSession(): JsonResponse
    {
        $plainToken = Str::random(64);
        $session = HighScoreRunSession::query()->create([
            'public_id' => (string) Str::uuid(),
            'token_hash' => hash_hmac('sha256', $plainToken, (string) config('app.key')),
            'status' => 'active',
            'started_at' => now(),
            'expires_at' => now()->addSeconds(max(300, (int) config('high_scores.run_session_ttl_seconds', 3600))),
            'last_seen_at' => now(),
            'ip_hash' => $this->hashNullable(request()->ip()),
            'user_agent_hash' => $this->hashNullable(request()->userAgent()),
        ]);

        return response()->json([
            'success' => true,
            'session_id' => $session->public_id,
            'submission_token' => $plainToken,
            'expires_at' => $session->expires_at?->toIso8601String(),
        ], 201);
    }


    public function updateSessionProgress(Request $request, string $publicId): JsonResponse
    {
        $validated = $request->validate([
            'submission_token' => ['required', 'string', 'min:32', 'max:255'],
            'event_type' => ['required', 'in:codex_collected,player_died,boss_defeated,quest_completed'],
            'codexes_collected' => ['nullable', 'integer', 'min:0', 'max:'.self::QUEST_CODEX_COUNT],
            'total_codexes' => ['nullable', 'integer', 'in:'.self::QUEST_CODEX_COUNT],
            'death_count' => ['nullable', 'integer', 'min:0', 'max:65535'],
        ]);

        return DB::transaction(function () use ($request, $publicId, $validated) {
            $session = $this->resolveRunSession($publicId, $validated['submission_token'], $request);

            if (! $session) {
                return $this->invalidRun('The run session could not be verified.');
            }

            $event = $validated['event_type'];

            if ($event === 'quest_completed' && $session->quest_completed_at) {
                return response()->json(['success' => true]);
            }

            if ($session->status !== 'active' || $session->quest_completed_at) {
                return $this->invalidRun('This run session is no longer active.', 409);
            }

            if ($event === 'quest_completed') {
                if (! $session->boss_defeated_at || ! $this->hasAllCodices($session)) {
                    return $this->invalidRun('Defeat the boss and recover every codex before entering the final portal.');
                }

                $session->quest_completed_at = now();
            } elseif ($event === 'player_died') {
                $session->death_count = max($session->death_count, $validated['death_count'] ?? $session->death_count);
            } else {
                $session->codexes_collected = max($session->codexes_collected, $validated['codexes_collected'] ?? 0);
                $session->total_codexes = max($session->total_codexes, $validated['total_codexes'] ?? 0);

                if ($event === 'boss_defeated' && ! $session->boss_defeated_at) {
                    if (! $this->hasAllCodices($session)) {
                        return $this->invalidRun('Recover every codex before defeating the boss.');
                    }

                    $session->boss_defeated_at = now();
                }
            }

            $session->last_seen_at = now();
            $session->save();

            return response()->json(['success' => true]);
        }, 3);
    }

    public function index(Request $request): JsonResponse
    {
        $filters = Validator::make($request->query(), [
            'device_type' => ['sometimes', 'required', 'string', Rule::in(HighScore::DEVICE_TYPES)],
        ])->validate();
        $deviceType = $filters['device_type'] ?? null;
        $limit = $this->leaderboardLimit();

        if ($request->query('view') === 'chronicle') {
            $page = $this->rankedScores($deviceType)->simplePaginate(25, self::PUBLIC_SCORE_COLUMNS);
            $payload = [
                'success' => true,
                'scores' => $page->getCollection()
                    ->map(fn (HighScore $score, int $index) => $this->serializeScore($score, $page->firstItem() + $index))
                    ->values(),
                'next_page' => $page->hasMorePages() ? $page->currentPage() + 1 : null,
            ];

            if ($page->currentPage() === 1) {
                $totals = $this->eligibleScores($deviceType)
                    ->toBase()
                    ->selectRaw('COUNT(*) AS recorded_runs')
                    ->selectRaw('COUNT(CASE WHEN total_codexes > 0 AND codexes_collected = total_codexes THEN 1 END) AS perfect_collections')
                    ->first();

                $payload['statistics'] = [
                    'recorded_runs' => (int) $totals->recorded_runs,
                    'fastest_time' => $page->items()[0]->completion_time_display ?? null,
                    'perfect_collections' => (int) $totals->perfect_collections,
                ];
            }

            return response()->json($payload);
        }

        $scores = $this->rankedScores($deviceType)->limit($limit)->get(self::PUBLIC_SCORE_COLUMNS)
            ->map(fn (HighScore $score, int $index) => $this->serializeScore($score, $index + 1))
            ->all();

        for ($rank = count($scores) + 1; $deviceType === null && $rank <= $limit; $rank++) {
            $scores[] = [
                'rank' => $rank,
                'player_name' => 'Awaiting Challenger',
                'location' => null,
                'completion_time_ms' => null,
                'completion_time_display' => '--:--.--',
                'completed_at' => null,
                'codexes_collected' => null,
                'total_codexes' => null,
                'is_placeholder' => true,
            ];
        }

        return response()->json([
            'success' => true,
            'scores' => $scores,
            'qualification_limit' => $limit,
        ]);
    }

    public function store(StoreHighScoreRequest $request): JsonResponse
    {
        $payload = $request->payload();

        return DB::transaction(function () use ($request, $payload) {
            $session = $this->resolveRunSession($payload['session_id'], $payload['submission_token'], $request);

            if (! $session) {
                return $this->invalidRun('The run session could not be verified.');
            }

            if ($session->quest_completed_at && $session->status === 'completed') {
                $recorded = $this->eligibleScores()->where('run_session_id', $session->id)->first();

                return $this->submissionResult($recorded);
            }

            if ($session->status !== 'active' || $session->submission_attempts > 0) {
                return $this->invalidRun('This run session has already been used.', 409);
            }

            if (! $session->boss_defeated_at || ! $session->quest_completed_at || ! $this->hasAllCodices($session)) {
                return $this->invalidRun('Complete the quest by entering the Golden Résumé portal before entering the Hall of Fame.');
            }

            if ((int) ($payload['codexes_collected'] ?? 0) !== $session->codexes_collected
                || (int) ($payload['total_codexes'] ?? 0) !== $session->total_codexes
                || (int) ($payload['death_count'] ?? 0) !== $session->death_count) {
                return $this->invalidRun('The submitted run details did not match the verified session.');
            }

            $completionTimeMs = (int) $payload['completion_time_ms'];
            // Session timestamps are stored to the second. Allow for rounding at the boundary.
            $elapsedMs = $session->started_at->diffInMilliseconds($session->boss_defeated_at) + 1000;

            if ($completionTimeMs > $elapsedMs) {
                return $this->invalidRun('The submitted time exceeded the elapsed run session time.');
            }

            $cutoff = $this->rankedScores()->skip($this->leaderboardLimit() - 1)->lockForUpdate()->first();
            $score = null;

            if ($cutoff === null || $completionTimeMs < $cutoff->completion_time_ms) {
                $score = HighScore::query()->create([
                    ...$request->safe()->except(['session_id', 'submission_token']),
                    'run_session_id' => $session->id,
                    'completion_time_display' => $this->formatCompletionTime($completionTimeMs),
                    'completed_at' => now(),
                    'user_agent_hash' => $this->hashNullable($request->userAgent()),
                    'ip_hash' => $this->hashNullable($request->ip()),
                    'ip_address' => filter_var($request->ip(), FILTER_VALIDATE_IP) ?: null,
                    'is_verified' => true,
                    'is_flagged' => false,
                ]);
            }

            $session->forceFill([
                'status' => 'completed',
                'completed_at' => now(),
                'last_seen_at' => now(),
                'submission_attempts' => 1,
            ])->save();

            return $this->submissionResult($score, $score ? 201 : 200);
        }, 3);
    }

    private function invalidRun(string $message, int $status = 422): JsonResponse
    {
        return response()->json(['success' => false, 'message' => $message], $status);
    }

    private function hasAllCodices(HighScoreRunSession $session): bool
    {
        return $session->total_codexes === self::QUEST_CODEX_COUNT
            && $session->codexes_collected === self::QUEST_CODEX_COUNT;
    }

    private function leaderboardLimit(): int
    {
        return max(1, (int) config('high_scores.limit', 25));
    }

    private function eligibleScores(?string $deviceType = null): Builder
    {
        return HighScore::query()->where('is_verified', true)->where('is_flagged', false)
            ->when($deviceType !== null, fn (Builder $query) => $query->whereRaw('LOWER(TRIM(device_type)) = ?', [$deviceType]));
    }

    private function rankedScores(?string $deviceType = null): Builder
    {
        return $this->eligibleScores($deviceType)->orderBy('completion_time_ms')->orderBy('completed_at')->orderBy('id');
    }

    private function rankForScore(HighScore $score): int
    {
        return $this->eligibleScores()
            ->where(function ($query) use ($score) {
                $query
                    ->where('completion_time_ms', '<', $score->completion_time_ms)
                    ->orWhere(function ($tieQuery) use ($score) {
                        $tieQuery
                            ->where('completion_time_ms', $score->completion_time_ms)
                            ->where(function ($completedAtQuery) use ($score) {
                                $completedAtQuery
                                    ->where('completed_at', '<', $score->completed_at)
                                    ->orWhere(function ($idQuery) use ($score) {
                                        $idQuery
                                            ->where('completed_at', $score->completed_at)
                                            ->where('id', '<', $score->id);
                                    });
                            });
                    });
            })
            ->count() + 1;
    }

    private function submissionResult(?HighScore $score, int $status = 200): JsonResponse
    {
        if (! $score) {
            return response()->json([
                'success' => true,
                'accepted' => false,
                'not_qualified' => true,
                'message' => 'That time did not qualify for the Samurai Greg Hall of Fame.',
            ]);
        }

        $rank = $this->rankForScore($score);

        return response()->json([
            'success' => true,
            'accepted' => true,
            'rank' => $rank,
            'score' => $this->serializeScore($score, $rank),
            'message' => 'Your legend has been recorded.',
        ], $status);
    }

    private function serializeScore(HighScore $score, int $rank): array
    {
        $deviceType = strtolower(trim($score->device_type ?? '', ' '));

        return [
            'id' => $score->id,
            'rank' => $rank,
            'player_name' => $score->player_name,
            'location' => $score->location,
            'device_type' => in_array($deviceType, HighScore::DEVICE_TYPES, true) ? $deviceType : null,
            'completion_time_ms' => $score->completion_time_ms,
            'completion_time_display' => $score->completion_time_display,
            'completed_at' => $score->completed_at?->toIso8601String(),
            'codexes_collected' => $score->codexes_collected,
            'total_codexes' => $score->total_codexes,
            'is_placeholder' => false,
        ];
    }

    private function formatCompletionTime(int $milliseconds): string
    {
        $totalCentiseconds = intdiv($milliseconds, 10);
        $centiseconds = $totalCentiseconds % 100;
        $totalSeconds = intdiv($totalCentiseconds, 100);
        $seconds = $totalSeconds % 60;
        $minutes = intdiv($totalSeconds, 60);

        return sprintf('%02d:%02d.%02d', $minutes, $seconds, $centiseconds);
    }

    private function hashNullable(?string $value): ?string
    {
        if (! filled($value)) {
            return null;
        }

        return hash_hmac('sha256', $value, (string) config('app.key'));
    }

    private function resolveRunSession(string $publicId, string $plainToken, Request $request): ?HighScoreRunSession
    {
        $session = HighScoreRunSession::query()
            ->where('public_id', $publicId)
            ->lockForUpdate()
            ->first();

        if (! $session) {
            return null;
        }

        $expectedHash = hash_hmac('sha256', $plainToken, (string) config('app.key'));

        if (! hash_equals((string) $session->token_hash, $expectedHash)) {
            return null;
        }

        if ($session->expires_at && $session->expires_at->isPast()) {
            return null;
        }

        if ($session->ip_hash !== null && ! hash_equals($session->ip_hash, (string) $this->hashNullable($request->ip()))) {
            return null;
        }

        if ($session->user_agent_hash !== null && ! hash_equals($session->user_agent_hash, (string) $this->hashNullable($request->userAgent()))) {
            return null;
        }

        return $session;
    }
}
