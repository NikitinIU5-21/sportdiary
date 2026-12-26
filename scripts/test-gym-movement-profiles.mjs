import test from "node:test";
import assert from "node:assert/strict";
import {
  movementPatternCatalog,
  boomerangBackMovementProfiles,
  validateMovementProfileData
} from "../www/mysportdairy.ru/gym-movement-profiles.js";

test("movement pattern IDs are unique", () => {
  const ids = movementPatternCatalog.map(x => x.id);
  assert.equal(new Set(ids).size, ids.length);
});

test("six Boomerang back equipment profiles have valid structure", () => {
  assert.equal(boomerangBackMovementProfiles.length, 6);
  assert.deepEqual(validateMovementProfileData(), []);
});

test("profiles distinguish vertical pull, horizontal pull and shoulder extension", () => {
  const byEquipment = new Map(boomerangBackMovementProfiles.map(x => [x.equipmentId, x]));
  assert.equal(byEquipment.get("boomerang-001").primaryPattern, "vertical-pull");
  assert.equal(byEquipment.get("boomerang-006").primaryPattern, "horizontal-pull");
  assert.equal(byEquipment.get("boomerang-008").primaryPattern, "shoulder-extension");
  assert.equal(byEquipment.get("boomerang-016").primaryPattern, "vertical-pull");
  assert.equal(byEquipment.get("boomerang-018").primaryPattern, "horizontal-pull");
});

test("unverified associations remain empty instead of being inferred from broad muscle groups", () => {
  for (const id of ["boomerang-001", "boomerang-006", "boomerang-008", "boomerang-018"]) {
    const profile = boomerangBackMovementProfiles.find(x => x.equipmentId === id);
    assert.deepEqual(profile.exerciseIds, []);
  }
});
