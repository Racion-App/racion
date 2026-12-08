-- У Иннополиса нет отдельного ряда цен. PriceBook берёт цены родительского региона.
INSERT INTO regions (code, name, kind, parent, sort)
SELECT '92220509000', 'Иннополис', 'city', '92000000000', COALESCE(MAX(sort), 0) + 1
FROM regions
ON CONFLICT (code) DO NOTHING;
