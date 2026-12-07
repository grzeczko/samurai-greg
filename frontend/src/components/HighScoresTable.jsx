import { formatCodices, formatCompletionDate } from '../services/highScoreService.js';
import ScoreDevice from './ScoreDevice.jsx';

export default function HighScoresTable({ scores = [], compact = false, recordedScore }) {
  return (
    <div className={`high-scores-table ${compact ? 'high-scores-table--compact' : ''}`}>
      <div className="high-scores-table__head" aria-hidden="true">
        <span>Rank</span>
        <span>Warrior</span>
        <span>Time</span>
        <span>Codices</span>
        <span>Date</span>
      </div>

      <ol className="high-scores-table__body" aria-label="Samurai Greg Hall of Fame top times">
        {scores.map(score => (
          <li
            key={score.id == null ? `slot-${score.rank}` : `run-${score.id}`}
            data-run-id={score.id}
            className={[
              'high-scores-table__row',
              score.is_placeholder && 'high-scores-table__row--placeholder',
              recordedScore?.id && score.id === recordedScore.id && 'high-scores-table__row--recorded',
            ].filter(Boolean).join(' ')}
          >
            <span className="high-scores-table__rank">#{score.rank}</span>
            <span className="high-scores-table__name">
              <bdi>{score.player_name}</bdi>
              {score.location && <bdi className="high-scores-table__location">{score.location}</bdi>}
              {!score.is_placeholder && <ScoreDevice type={score.device_type} />}
            </span>
            <span className="high-scores-table__time" data-label="Time">{score.completion_time_display}</span>
            <span className="high-scores-table__codices" data-label="Codices">{formatCodices(score)}</span>
            <span className="high-scores-table__date" data-label="Date">{formatCompletionDate(score.completed_at)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
