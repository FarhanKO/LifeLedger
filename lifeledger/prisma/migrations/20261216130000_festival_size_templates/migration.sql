-- Festival cost templates by size (Small / Moderate / Big) instead of one per named festival.
ALTER TABLE "FestivalTemplate" ADD COLUMN "description" TEXT NOT NULL DEFAULT '',
ADD COLUMN "budgetPct" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "keywords" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- Replace the old festival-named templates (festivals already planned keep their own copy of the split).
DELETE FROM "FestivalTemplate";
INSERT INTO "FestivalTemplate" ("id", "name", "description", "budgetPct", "keywords", "components", "sortOrder") VALUES
('festival-size-small', 'Small', 'A day at home: food, a few gifts', 10,
  ARRAY['birthday','anniversary','iftar','milad','shab','new year','valentine','mother','father','graduation','housewarming','picnic','party','saraswati','lakshmi','kali','purnima'],
  '[{"label":"Food & treats","percent":45,"color":"ink"},{"label":"Gifts","percent":35,"color":"blue"},{"label":"Other","percent":20,"color":"violet"}]', 0),
('festival-size-moderate', 'Moderate', 'New clothes, guests and outings in town', 30,
  ARRAY['boishakh','pohela','christmas','diwali','holi','easter','thanksgiving','victory','independence','ekushe','nobanno','chaand raat','aqiqah','engagement','holud','reunion'],
  '[{"label":"Clothes & shopping","percent":35,"color":"ink"},{"label":"Food & hosting","percent":30,"color":"blue"},{"label":"Gifts & giving","percent":20,"color":"violet"},{"label":"Outings","percent":15,"color":"amber"}]', 1),
('festival-size-big', 'Big', 'Travel home, shopping for the family, salami or a sacrifice', 60,
  ARRAY['eid','qurbani','durga','wedding','biye','hajj','umrah','puja vacation','family trip'],
  '[{"label":"Shopping","percent":35,"color":"ink"},{"label":"Travel","percent":25,"color":"blue"},{"label":"Gifts & salami","percent":25,"color":"violet"},{"label":"Food & hosting","percent":15,"color":"amber"}]', 2);
