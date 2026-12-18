-- Calories per dish (PRD-005 US-506; docs/api.md, "A recipe's figure"): the values of each food the
-- server has read from the catalogue (Fourteen's own copy of wger's, CATALOGUE_URL), by the
-- catalogue's number for it, so a food is read once and again only after 30 days
-- (src/catalogue/store.ts). Nothing here is about a person: no person, member or recipe is in it, so
-- leaving a group and delete all have nothing to remove.
--
-- catalogue_foods: `energy` (kcal per 100 g) and `protein` (g per 100 g), each null when the
--   catalogue has no value; `read_at`, when it was read. A food the catalogue does not have is not
--   kept: it may arrive with the copy's next foods sync, so it is asked again next time.

-- Up Migration

CREATE TABLE catalogue_foods (
  id       integer PRIMARY KEY CONSTRAINT catalogue_foods_id CHECK (id > 0),
  energy   numeric CONSTRAINT catalogue_foods_energy CHECK (energy BETWEEN 0 AND 1000),
  protein  numeric CONSTRAINT catalogue_foods_protein CHECK (protein BETWEEN 0 AND 100),
  read_at  timestamptz NOT NULL
);

-- Down Migration

DROP TABLE catalogue_foods;
