import { DEFAULT_COSMETICS } from '@monopoly/shared';

export function seedCosmetics(db) {
  const upsert = db.prepare(`
    INSERT INTO cosmetics (type, code, name, price_coins, unlock_rule, asset_url)
    VALUES (@type, @code, @name, @price_coins, @unlock_rule, @asset_url)
    ON CONFLICT(code) DO UPDATE SET
      type = excluded.type,
      name = excluded.name,
      price_coins = excluded.price_coins,
      unlock_rule = excluded.unlock_rule,
      asset_url = excluded.asset_url
  `);

  const tx = db.transaction((items) => {
    for (const item of items) {
      upsert.run(item);
    }
  });

  tx(DEFAULT_COSMETICS);
}
