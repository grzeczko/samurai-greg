# Hall of Fame and contact

Laravel serves the contact endpoint and the Hall of Fame API. Contact messages are validated and routed through Laravel mail. The form uses spam protections and rate limiting. Local testing uses the log or test mailer.

A ranked game opens a run session, posts progress and reports completion. Laravel verifies run eligibility and the completion record before accepting registration and determining the placement. Session and result records are persisted in a relational database. Server-side validation, single-run submission controls and rate limits help protect the leaderboard.

Registration publishes a player-selected display name, location and recorded device category. At the start of each ranked run, the client uses browser platform hints, screen dimensions and primary pointer capabilities to pick Desktop, Mobile or Tablet. It carries that category through submission and retries. Device category is best-effort client metadata. The submission IP is collected for private administration and abuse investigations, stored encrypted and excluded from public results.

The Hall of Fame defaults to All Devices. A query such as `/hall-of-fame?device=mobile` opens a shareable category view while the canonical URL stays `/hall-of-fame`. The podium, paginated rankings and statistics use the same Chronicle response. A filter change reloads page one. Historical rows with missing or unfamiliar categories appear as Unknown in the overall view.

The overall rankings determine provisional victory rank and submission eligibility. A valid run can miss the overall cutoff even if it would place within a device category. Victory results show the recorded category returned by the server.

## Leaderboard API

- `GET /api/high-scores` returns the overall top scores, fills vacant slots as before and includes the overall `qualification_limit`.
- Add `device_type=desktop`, `device_type=mobile` or `device_type=tablet` to return ranked scores for one category. Filtered results include only recorded rows, and the reported qualification limit remains overall. Invalid categories return a validation error.
- Add `view=chronicle&page=1` for the paginated archive, with or without the device filter. The first page includes recorded runs, fastest time and perfect collections. Use `next_page` with the same filter to retrieve more entries.

Both views rank verified, unflagged scores by completion time, completion date and score ID, in that order. Public score rows expose `device_type` as `desktop`, `mobile`, `tablet` or `null`. The API reuses `high_scores.device_type`, and the feature requires no database migration. Local UI tests and gallery captures use synthetic ranked data.
