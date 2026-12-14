CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  coins INTEGER NOT NULL DEFAULT 0,
  xp INTEGER NOT NULL DEFAULT 0,
  equipped_avatar_id INTEGER NULL,
  equipped_token_id INTEGER NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (equipped_avatar_id) REFERENCES cosmetics(id),
  FOREIGN KEY (equipped_token_id) REFERENCES cosmetics(id)
);

CREATE TABLE IF NOT EXISTS cosmetics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL CHECK (type IN ('AVATAR_2D', 'TOKEN_3D')),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  price_coins INTEGER NOT NULL DEFAULT 0,
  unlock_rule TEXT NULL,
  asset_url TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_cosmetics (
  user_id INTEGER NOT NULL,
  cosmetic_id INTEGER NOT NULL,
  unlocked_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, cosmetic_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (cosmetic_id) REFERENCES cosmetics(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS rooms (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  host_user_id INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'WAITING' CHECK (status IN ('WAITING', 'PLAYING', 'PAUSED', 'FINISHED')),
  mode TEXT NOT NULL DEFAULT 'STANDARD' CHECK (mode IN ('STANDARD', 'SHORT', 'TIME_LIMIT')),
  settings TEXT NOT NULL,
  game_state TEXT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (host_user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS room_players (
  room_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  token_code TEXT NOT NULL,
  turn_order INTEGER NULL,
  is_ready INTEGER NOT NULL DEFAULT 0,
  is_connected INTEGER NOT NULL DEFAULT 1,
  is_bankrupt INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (room_id, user_id),
  FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS match_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  final_rank INTEGER NOT NULL,
  net_worth INTEGER NOT NULL,
  coins_earned INTEGER NOT NULL DEFAULT 0,
  xp_earned INTEGER NOT NULL DEFAULT 0,
  finished_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (room_id) REFERENCES rooms(id),
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_rooms_code ON rooms(code);
CREATE INDEX IF NOT EXISTS idx_rooms_status ON rooms(status);
CREATE INDEX IF NOT EXISTS idx_match_history_user ON match_history(user_id);
