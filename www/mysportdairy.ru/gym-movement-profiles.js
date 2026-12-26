// Versioned movement-profile pilot for Boomerang equipment.
// This is an additive data contract. It does not replace gym equipment records,
// existing exercise IDs, or the current matching logic until a later integration step.
export const movementPatternCatalog = Object.freeze([
  { id: "vertical-pull", name: "Вертикальная тяга", category: "upper-pull" },
  { id: "horizontal-pull", name: "Горизонтальная тяга", category: "upper-pull" },
  { id: "shoulder-extension", name: "Разгибание плеча", category: "shoulder" },
  { id: "horizontal-shoulder-abduction", name: "Горизонтальное отведение плеча", category: "shoulder" }
]);

// Muscle keys must exist in the current muscle-classification data.
// Empty exerciseIds means that no exact existing exercise association is approved yet.
export const boomerangBackMovementProfiles = Object.freeze([
  {
    equipmentId: "boomerang-001",
    profileId: "lever-vertical-pull",
    name: "Тяга сверху в рычажном тренажёре",
    primaryPattern: "vertical-pull",
    secondaryPatterns: [],
    resistance: "Свободные диски",
    muscles: [
      { key: "latissimus_dorsi", role: "primary" },
      { key: "teres_major", role: "primary" },
      { key: "biceps_brachii_long", role: "secondary" },
      { key: "biceps_brachii_short", role: "secondary" },
      { key: "brachialis", role: "secondary" },
      { key: "trapezius_lower", role: "secondary" },
      { key: "rhomboid_major", role: "secondary" }
    ],
    exerciseIds: [],
    verification: "functional-profile-proposed",
    note: "Candidate exercise records exist in the draft gym-new-exercises.json but are not yet present in the live catalogue; keep associations empty until separately approved and integrated."
  },
  {
    equipmentId: "boomerang-006",
    profileId: "chest-supported-linear-row",
    name: "Горизонтальная тяга с упором грудью",
    primaryPattern: "horizontal-pull",
    secondaryPatterns: [],
    resistance: "Свободные диски",
    muscles: [
      { key: "latissimus_dorsi", role: "primary" },
      { key: "rhomboid_major", role: "primary" },
      { key: "trapezius_middle", role: "primary" },
      { key: "deltoid_posterior", role: "secondary" },
      { key: "biceps_brachii_long", role: "secondary" },
      { key: "brachialis", role: "secondary" }
    ],
    exerciseIds: [],
    verification: "functional-profile-proposed",
    note: "Exact exercise association is intentionally pending; do not infer it from the broad back group."
  },
  {
    equipmentId: "boomerang-008",
    profileId: "lever-pullover",
    name: "Пуловер в рычажном тренажёре",
    primaryPattern: "shoulder-extension",
    secondaryPatterns: [],
    resistance: "Свободные диски",
    muscles: [
      { key: "latissimus_dorsi", role: "primary" },
      { key: "teres_major", role: "primary" },
      { key: "triceps_long", role: "secondary" },
      { key: "pectoralis_major_sternocostal", role: "secondary" }
    ],
    exerciseIds: [],
    verification: "functional-profile-proposed",
    note: "Dedicated exercise record/association is not included in this pilot."
  },
  {
    equipmentId: "boomerang-009",
    profileId: "plate-loaded-horizontal-row",
    name: "Горизонтальная рычажная тяга",
    primaryPattern: "horizontal-pull",
    secondaryPatterns: [],
    resistance: "Свободные диски",
    muscles: [
      { key: "latissimus_dorsi", role: "primary" },
      { key: "rhomboid_major", role: "primary" },
      { key: "trapezius_middle", role: "primary" },
      { key: "deltoid_posterior", role: "secondary" },
      { key: "biceps_brachii_long", role: "secondary" },
      { key: "brachialis", role: "secondary" }
    ],
    exerciseIds: ["ext-ad53b953d70798b69014"],
    verification: "functional-profile-proposed",
    note: "The existing generic lever-row exercise remains shared; the precise grip/trajectory is not split in this pilot."
  },
  {
    equipmentId: "boomerang-016",
    profileId: "cable-vertical-pull",
    name: "Тяга верхнего блока",
    primaryPattern: "vertical-pull",
    secondaryPatterns: [],
    resistance: "Весовой стек",
    muscles: [
      { key: "latissimus_dorsi", role: "primary" },
      { key: "teres_major", role: "primary" },
      { key: "biceps_brachii_long", role: "secondary" },
      { key: "biceps_brachii_short", role: "secondary" },
      { key: "brachialis", role: "secondary" },
      { key: "trapezius_lower", role: "secondary" }
    ],
    exerciseIds: [
      "pulldown",
      "default-neutral-pulldown",
      "ext-04a256e1603d780e64b4",
      "ext-692b4f3227975cd9fb26",
      "ext-ef53eae2a2b7befb88bd"
    ],
    verification: "functional-profile-proposed",
    note: "Handle availability and one-arm setup must be checked against the actual cable station before confirming each association."
  },
  {
    equipmentId: "boomerang-018",
    profileId: "cybex-dual-axis-row",
    name: "CYBEX VR2 Dual Axis — тяга",
    primaryPattern: "horizontal-pull",
    secondaryPatterns: ["horizontal-shoulder-abduction"],
    resistance: "Весовой стек",
    muscles: [
      { key: "latissimus_dorsi", role: "primary" },
      { key: "rhomboid_major", role: "primary" },
      { key: "trapezius_middle", role: "primary" },
      { key: "deltoid_posterior", role: "secondary" },
      { key: "biceps_brachii_long", role: "secondary" }
    ],
    exerciseIds: [],
    verification: "functional-profile-proposed",
    note: "The reverse-fly operating position must be confirmed from the installed machine before a second profile is enabled."
  }
]);

export function validateMovementProfileData(patterns = movementPatternCatalog, profiles = boomerangBackMovementProfiles) {
  const errors = [];
  const patternIds = new Set(patterns.map(x => x.id));
  const equipmentIds = new Set();
  const profileIds = new Set();
  for (const profile of profiles) {
    if (!profile.equipmentId || equipmentIds.has(profile.equipmentId)) errors.push("duplicate-or-empty-equipment:" + profile.equipmentId);
    equipmentIds.add(profile.equipmentId);
    if (!profile.profileId || profileIds.has(profile.profileId)) errors.push("duplicate-or-empty-profile:" + profile.profileId);
    profileIds.add(profile.profileId);
    if (!patternIds.has(profile.primaryPattern)) errors.push("unknown-primary-pattern:" + profile.profileId);
    for (const id of profile.secondaryPatterns ?? []) if (!patternIds.has(id)) errors.push("unknown-secondary-pattern:" + profile.profileId + ":" + id);
    for (const muscle of profile.muscles ?? []) {
      if (!muscle.key || !["primary", "secondary", "stabilizer"].includes(muscle.role)) errors.push("invalid-muscle-role:" + profile.profileId);
    }
    if (!Array.isArray(profile.exerciseIds)) errors.push("invalid-exercise-ids:" + profile.profileId);
  }
  return errors;
}
