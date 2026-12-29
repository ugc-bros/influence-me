-- Primera versión de la Tabla de tarifas.

-- La versión 1 la publica esta migración, y una base nueva todavía no tiene Usuarios.
ALTER TABLE rate_cards
    ALTER COLUMN published_by DROP NOT NULL,
    ADD CONSTRAINT rate_cards_published_by_after_first
        CHECK (version = 1 OR published_by IS NOT NULL);

COMMENT ON TABLE rate_cards IS
    'Inmutable. Versiones de la Tabla de tarifas. La vigente es la de valid_from más reciente que no sea futura; con la misma fecha, la de versión más alta.';
COMMENT ON COLUMN rate_cards.published_by IS
    'Quién la publicó. Nulo solo en la versión 1, que la publicó una migración.';

WITH card AS (
    INSERT INTO rate_cards (version, valid_from, ambassador_discount_cap_cents, referral_bonus_cents,
                            canvas_campaign_min_cents)
    VALUES (1, DATE '2026-12-25', 57000, 100000, 570000)
    RETURNING id
), level_rates AS (
    INSERT INTO rate_card_level_rates (rate_card_id, level, contract_kind, standard_cents, band_min_cents,
                                       band_max_cents, floor_cents, half_time_cents, cpm_cents, bonus_cap_multiplier,
                                       brand_fee_rate, creator_fee_rate, creator_fee_rate_without_rfc, fixed_fee_cents,
                                       fixed_fee_below_videos, max_concurrent_contracts, max_concurrent_total)
    SELECT card.id, r.level, r.kind, r.standard, r.band_min, r.band_max, r.floor, r.half_time, r.cpm, r.bonus_cap,
           0.10, f.fee, f.fee_without_rfc, r.fixed_fee, r.fixed_below, r.concurrent, f.concurrent_total
      FROM card
     CROSS JOIN (VALUES
          ('bronze', 'classic',   60000,   45000,   75000,  45000,   NULL, NULL, NULL, 4900,    3, NULL),
          ('silver', 'classic',  110000,   90000,  140000,  90000,   NULL, NULL, NULL, NULL, NULL, NULL),
          ('gold',   'classic',  200000,  160000,  260000, 160000,   NULL, NULL, NULL, NULL, NULL, NULL),
          ('bronze', 'canvas',   570000,  480000,  680000,   NULL, 300000, 1000,    1, NULL, NULL,    3),
          ('silver', 'canvas',   950000,  800000, 1150000,   NULL,   NULL, 1900,    1, NULL, NULL,    4),
          ('gold',   'canvas',  1520000, 1140000, 1900000,   NULL,   NULL, 2850,  1.5, NULL, NULL,    5)
      ) AS r (level, kind, standard, band_min, band_max, floor, half_time, cpm, bonus_cap, fixed_fee, fixed_below, concurrent)
      JOIN (VALUES
          ('bronze', 0.07, 0.09,    3),
          ('silver', 0.05, 0.07,    5),
          ('gold',   0.00, 0.02, NULL)
      ) AS f (level, fee, fee_without_rfc, concurrent_total) ON f.level = r.level
)
INSERT INTO rate_card_add_ons (rate_card_id, add_on_key, rate)
SELECT card.id, a.key, a.rate
  FROM card
 CROSS JOIN (VALUES
      ('paid_ads_3m',        0.30),
      ('paid_ads_perpetual', 1.00),
      ('raw_footage',        0.20),
      ('rush_72h',           0.25),
      ('exclusivity_30d',    0.20)
  ) AS a (key, rate);
