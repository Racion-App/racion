-- Расширяем подборки без пересоздания уже отправленных приглашений.
ALTER TABLE taste_pairs DROP CONSTRAINT taste_pairs_deck_check,
    ADD CONSTRAINT taste_pairs_deck_check CHECK (cardinality(deck) BETWEEN 1 AND 240);
