<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class HighScore extends Model
{
    /** @use HasFactory<\Database\Factories\HighScoreFactory> */
    use HasFactory;

    public const DEVICE_TYPES = ['desktop', 'mobile', 'tablet'];

    protected $fillable = [
        'run_session_id',
        'player_name',
        'location',
        'completion_time_ms',
        'completion_time_display',
        'completed_at',
        'device_type',
        'death_count',
        'codexes_collected',
        'total_codexes',
        'game_version',
        'user_agent_hash',
        'ip_hash',
        'ip_address',
        'is_verified',
        'is_flagged',
    ];

    protected $hidden = ['ip_address', 'ip_hash', 'user_agent_hash'];

    protected function casts(): array
    {
        return [
            'completion_time_ms' => 'integer',
            'completed_at' => 'datetime',
            'death_count' => 'integer',
            'codexes_collected' => 'integer',
            'total_codexes' => 'integer',
            'is_verified' => 'boolean',
            'is_flagged' => 'boolean',
            'ip_address' => 'encrypted',
        ];
    }
}
