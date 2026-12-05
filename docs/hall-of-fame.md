# Hall of Fame and contact

Laravel serves the contact endpoint and the Hall of Fame API. Contact messages are validated and routed through Laravel mail. The form uses spam protections and rate limiting. Local testing uses the log or test mailer.

A ranked game opens a run session, posts progress and reports completion. Laravel verifies run eligibility and the completion record before accepting registration and determining the placement. Session and result records are persisted in a relational database. Server-side validation, single-run submission controls and rate limits help protect the leaderboard.

Registration publishes a player-selected display name and any location supplied by the player. The public Hall of Fame shows ranked times, collection counts and summary statistics. The submission IP is collected for private administration and abuse investigations, stored encrypted and excluded from public results. Local UI tests and gallery captures use synthetic ranked data.
