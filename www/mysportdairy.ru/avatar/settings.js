export const options = {
  model: { male: "Мужская", female: "Женская" },
  hair: { none: "Без волос", buzz: "Очень короткие", crop: "Короткая стрижка", swept: "С зачёсом", bob: "Каре", bun: "Пучок" },
  outfit: { shirt: "Футболка и шорты", tank: "Майка и шорты", long: "Лонгслив и легинсы" },
  accessory: { none: "Без аксессуара", glasses: "Очки", watch: "Спортивные часы", band: "Повязка" },
  fit: { auto: "По замерам", manual: "Вручную" }
};
export const labels = {
  model: "Модель", hair: "Причёска", outfit: "Спортивная одежда", accessory: "Аксессуар", fit: "Пропорции",
  skin: "Цвет кожи", hairColor: "Цвет волос", clothingColor: "Цвет одежды",
  mass: "Масса", muscle: "Мускулатура", shoulders: "Плечи", chest: "Грудь", waist: "Талия", hips: "Бёдра"
};
export const dimensions = ["mass", "muscle", "shoulders", "chest", "waist", "hips"];
export const colors = ["skin", "hairColor", "clothingColor"];
export const modes = { avatar: "Аватар", anatomy: "Анатомия", measures: "Замеры", load: "Нагрузка" };
const bounds = (value, min, max) => Math.min(max, Math.max(min, value));

export function avatarSettings(value, sex) {
  const result = {
    model: sex === "female" ? "female" : "male", hair: "crop", outfit: "shirt", accessory: "none", fit: "auto",
    skin: "#bd8b71", hairColor: "#35271f", clothingColor: "#ad3046",
    ...Object.fromEntries(dimensions.map(key => [key, 0]))
  };
  for (const [key, choices] of Object.entries(options)) {
    if (typeof value?.[key] === "string" && Object.hasOwn(choices, value[key])) result[key] = value[key];
  }
  for (const key of colors) if (/^#[0-9a-f]{6}$/i.test(value?.[key])) result[key] = value[key].toLowerCase();
  for (const key of dimensions) if (Number.isFinite(value?.[key])) result[key] = bounds(value[key], -1, 1);
  return result;
}

export function proportions(settings, values = {}, height, historical = false) {
  if (!historical && settings.fit === "manual") return settings;
  const female = settings.model === "female";
  const delta = (value, center, span) => Number.isFinite(value) ? bounds((value - center) / span, -1, 1) : 0;
  const factor = Number.isFinite(height) && height > 0 ? height / (female ? 165 : 175) : 1;
  const circumference = (key, center, range) => delta(values[key] / factor, center, range);
  return {
    mass: delta(values.weight / factor ** 2, female ? 62 : 75, female ? 46 : 54) * .8,
    muscle: delta(values.muscle / factor ** 2, female ? 23 : 32, 24) * .8,
    chest: circumference("chest", female ? 88 : 99, 38),
    waist: circumference(Number.isFinite(values.waist) ? "waist" : "abdomen", female ? 72 : 84, 36),
    hips: circumference("hips", female ? 96 : 99, 33),
    shoulders: Number.isFinite(values.shoulderWidth)
      ? circumference("shoulderWidth", female ? 38 : 44, 16)
      : circumference("shoulders", female ? 98 : 114, 30)
  };
}

export const regions = {
  chest: "Грудные", shoulders: "Дельтовидные", waist: "Мышцы живота", hips: "Ягодичные",
  back: "Мышцы спины", arms: "Мышцы рук", legs: "Мышцы ног"
};
const muscleGroups = {
  chest: /груд/i, shoulders: /плеч|дельт/i, waist: /корпус|пресс|живот/i, hips: /ягод/i,
  back: /спин|трапец/i, arms: /рук|бицепс|трицепс|предплеч/i, legs: /ног|бед|голен|икр/i
};

export function trainingLoad(workouts, getGroup, end, days) {
  const counts = Object.fromEntries(Object.keys(regions).map(key => [key, 0]));
  const upper = Date.parse(end);
  const lower = upper - (days - 1) * 86400000;
  for (const record of workouts) {
    const day = Date.parse(record.date);
    if (!Number.isFinite(day) || day < lower || day > upper) continue;
    for (const item of record.items ?? []) {
      const group = getGroup(item.id) ?? "";
      const key = Object.keys(muscleGroups).find(region => muscleGroups[region].test(group));
      if (key) counts[key] += (item.sets ?? []).filter(set => !set.drop && Number(set.reps) > 0).length;
    }
  }
  return counts;
}
