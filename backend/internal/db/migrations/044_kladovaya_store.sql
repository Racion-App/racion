ALTER TABLE stores ADD COLUMN regions TEXT[] NOT NULL DEFAULT '{}';

-- Нулевой индекс означает, что планировщик берёт базовые цены без поправки сети.
INSERT INTO stores (code, country, name, kind, price_index, sort, regions)
VALUES ('kladovaya', 'RU', 'Кладовая', 'supermarket', 0, 13,
        ARRAY['92401000000', '92420000000', '92220509000']);
