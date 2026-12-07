// Adapted structure selection: Fit Mit With / Z-Anatomy / BodyParts3D, CC BY-SA 4.0.
// See ATTRIBUTION.txt. The layers indicate viewing tiers, not uniform tissue depth.
const names = {
  "deltoid_anterior": [
    "Дельтовидная, ключичная часть",
    "Deltoideus, pars clavicularis",
    "shoulders"
  ],
  "deltoid_lateral": [
    "Дельтовидная, акромиальная часть",
    "Deltoideus, pars acromialis",
    "shoulders"
  ],
  "deltoid_posterior": [
    "Дельтовидная, остистая часть",
    "Deltoideus, pars spinalis",
    "shoulders"
  ],
  "supraspinatus": [
    "Надостная",
    "Supraspinatus",
    "shoulders"
  ],
  "infraspinatus": [
    "Подостная",
    "Infraspinatus",
    "shoulders"
  ],
  "subscapularis": [
    "Подлопаточная",
    "Subscapularis",
    "shoulders"
  ],
  "teres_minor": [
    "Малая круглая",
    "Teres minor",
    "shoulders"
  ],
  "teres_major": [
    "Большая круглая",
    "Teres major",
    "shoulders"
  ],
  "rectus_femoris": [
    "Прямая мышца бедра",
    "Rectus femoris",
    "legs"
  ],
  "vastus_lateralis": [
    "Латеральная широкая мышца бедра",
    "Vastus lateralis",
    "legs"
  ],
  "vastus_medialis": [
    "Медиальная широкая мышца бедра",
    "Vastus medialis",
    "legs"
  ],
  "vastus_intermedius": [
    "Промежуточная широкая мышца бедра",
    "Vastus intermedius",
    "legs"
  ],
  "biceps_femoris_long": [
    "Двуглавая мышца бедра, длинная головка",
    "Biceps femoris, caput longum",
    "legs"
  ],
  "biceps_femoris_short": [
    "Двуглавая мышца бедра, короткая головка",
    "Biceps femoris, caput breve",
    "legs"
  ],
  "semitendinosus": [
    "Полусухожильная",
    "Semitendinosus",
    "legs"
  ],
  "semimembranosus": [
    "Полуперепончатая",
    "Semimembranosus",
    "legs"
  ],
  "sartorius": [
    "Портняжная",
    "Sartorius",
    "legs"
  ],
  "adductor_magnus": [
    "Большая приводящая",
    "Adductor magnus",
    "legs"
  ],
  "adductor_longus": [
    "Длинная приводящая",
    "Adductor longus",
    "legs"
  ],
  "adductor_brevis": [
    "Короткая приводящая",
    "Adductor brevis",
    "legs"
  ],
  "gracilis": [
    "Тонкая мышца",
    "Gracilis",
    "legs"
  ],
  "pectineus": [
    "Гребенчатая",
    "Pectineus",
    "legs"
  ],
  "pectoralis_major_clavicular": [
    "Большая грудная, ключичная часть",
    "Pectoralis major, pars clavicularis",
    "chest"
  ],
  "pectoralis_major_sternocostal": [
    "Большая грудная, грудино-рёберная часть",
    "Pectoralis major, pars sternocostalis",
    "chest"
  ],
  "pectoralis_major_abdominal": [
    "Большая грудная, брюшная часть",
    "Pectoralis major, pars abdominalis",
    "chest"
  ],
  "pectoralis_minor": [
    "Малая грудная",
    "Pectoralis minor",
    "chest"
  ],
  "serratus_anterior": [
    "Передняя зубчатая",
    "Serratus anterior",
    "chest"
  ],
  "trapezius_upper": [
    "Трапециевидная, нисходящая часть",
    "Trapezius, pars descendens",
    "back"
  ],
  "trapezius_middle": [
    "Трапециевидная, поперечная часть",
    "Trapezius, pars transversa",
    "back"
  ],
  "trapezius_lower": [
    "Трапециевидная, восходящая часть",
    "Trapezius, pars ascendens",
    "back"
  ],
  "latissimus_dorsi": [
    "Широчайшая мышца спины",
    "Latissimus dorsi",
    "back"
  ],
  "rhomboid_major": [
    "Большая ромбовидная",
    "Rhomboideus major",
    "back"
  ],
  "rhomboid_minor": [
    "Малая ромбовидная",
    "Rhomboideus minor",
    "back"
  ],
  "levator_scapulae": [
    "Мышца, поднимающая лопатку",
    "Levator scapulae",
    "back"
  ],
  "iliocostalis_lumborum": [
    "Подвздошно-рёберная мышца поясницы",
    "Iliocostalis lumborum",
    "back"
  ],
  "longissimus_thoracis": [
    "Длиннейшая мышца груди",
    "Longissimus thoracis",
    "back"
  ],
  "multifidus_lumborum": [
    "Многораздельная мышца поясницы",
    "Multifidus lumborum",
    "back"
  ],
  "rectus_abdominis": [
    "Прямая мышца живота",
    "Rectus abdominis",
    "waist"
  ],
  "transversus_abdominis": [
    "Поперечная мышца живота",
    "Transversus abdominis",
    "waist"
  ],
  "external_oblique": [
    "Наружная косая мышца живота",
    "Obliquus externus abdominis",
    "waist"
  ],
  "internal_oblique": [
    "Внутренняя косая мышца живота",
    "Obliquus internus abdominis",
    "waist"
  ],
  "quadratus_lumborum": [
    "Квадратная мышца поясницы",
    "Quadratus lumborum",
    "back"
  ],
  "sternocleidomastoid": [
    "Грудино-ключично-сосцевидная",
    "Sternocleidomastoideus",
    ""
  ],
  "scalenus_medius": [
    "Средняя лестничная",
    "Scalenus medius",
    ""
  ],
  "scalenus_anterior": [
    "Передняя лестничная",
    "Scalenus anterior",
    ""
  ],
  "splenius_capitis": [
    "Ременная мышца головы",
    "Splenius capitis",
    ""
  ],
  "biceps_brachii_long": [
    "Двуглавая мышца плеча, длинная головка",
    "Biceps brachii, caput longum",
    "arms"
  ],
  "biceps_brachii_short": [
    "Двуглавая мышца плеча, короткая головка",
    "Biceps brachii, caput breve",
    "arms"
  ],
  "brachialis": [
    "Плечевая мышца",
    "Brachialis",
    "arms"
  ],
  "coracobrachialis": [
    "Клювовидно-плечевая",
    "Coracobrachialis",
    "arms"
  ],
  "triceps_long": [
    "Трёхглавая мышца плеча, длинная головка",
    "Triceps brachii, caput longum",
    "arms"
  ],
  "triceps_lateral": [
    "Трёхглавая мышца плеча, латеральная головка",
    "Triceps brachii, caput laterale",
    "arms"
  ],
  "triceps_medial": [
    "Трёхглавая мышца плеча, медиальная головка",
    "Triceps brachii, caput mediale",
    "arms"
  ],
  "brachioradialis_muscle": [
    "Плечелучевая",
    "Brachioradialis",
    "arms"
  ],
  "flexor_carpi_radialis": [
    "Лучевой сгибатель запястья",
    "Flexor carpi radialis",
    "arms"
  ],
  "palmaris_longus_muscle": [
    "Длинная ладонная",
    "Palmaris longus",
    "arms"
  ],
  "flexor_digitorum_profundus": [
    "Глубокий сгибатель пальцев",
    "Flexor digitorum profundus",
    "arms"
  ],
  "pronator_quadratus": [
    "Квадратный пронатор",
    "Pronator quadratus",
    "arms"
  ],
  "supinator": [
    "Супинатор",
    "Supinator",
    "arms"
  ],
  "extensor_digitorum": [
    "Разгибатель пальцев",
    "Extensor digitorum",
    "arms"
  ],
  "extensor_carpi_radialis_longus": [
    "Длинный лучевой разгибатель запястья",
    "Extensor carpi radialis longus",
    "arms"
  ],
  "gluteus_maximus": [
    "Большая ягодичная",
    "Gluteus maximus",
    "hips"
  ],
  "gluteus_medius": [
    "Средняя ягодичная",
    "Gluteus medius",
    "hips"
  ],
  "gluteus_minimus": [
    "Малая ягодичная",
    "Gluteus minimus",
    "hips"
  ],
  "iliacus": [
    "Подвздошная",
    "Iliacus",
    ""
  ],
  "psoas_major": [
    "Большая поясничная",
    "Psoas major",
    ""
  ],
  "tensor_fasciae_latae": [
    "Напрягатель широкой фасции",
    "Tensor fasciae latae",
    ""
  ],
  "piriformis": [
    "Грушевидная",
    "Piriformis",
    ""
  ],
  "gastrocnemius_lateral": [
    "Икроножная, латеральная головка",
    "Gastrocnemius, caput laterale",
    "legs"
  ],
  "gastrocnemius_medial": [
    "Икроножная, медиальная головка",
    "Gastrocnemius, caput mediale",
    "legs"
  ],
  "soleus": [
    "Камбаловидная",
    "Soleus",
    "legs"
  ],
  "tibialis_anterior": [
    "Передняя большеберцовая",
    "Tibialis anterior",
    "legs"
  ],
  "tibialis_posterior": [
    "Задняя большеберцовая",
    "Tibialis posterior",
    "legs"
  ],
  "fibularis_longus": [
    "Длинная малоберцовая",
    "Fibularis longus",
    "legs"
  ],
  "popliteus": [
    "Подколенная",
    "Popliteus",
    "legs"
  ]
};
export const anatomyGroups = {"shoulder": "Плечевой пояс", "thigh": "Бедро", "chest": "Грудная клетка", "back": "Спина", "core": "Корпус", "neck": "Шея", "arms": "Плечо", "forearms": "Предплечье", "hips": "Таз", "calves": "Голень"};
const deepOverrides = new Set(["brachialis", "coracobrachialis", "deep_head_of_pronator_teres", "extensor_indicis", "extensor_pollicis_longus", "flexor_digitorum_longus", "flexor_digitorum_profundus", "flexor_hallucis_longus", "flexor_pollicis_longus", "levator_scapulae", "plantaris", "pronator_quadratus", "scalenus_anterior", "scalenus_medius", "scalenus_posterior", "serratus_posterior_inferior", "serratus_posterior_superior", "soleus", "splenius_capitis", "splenius_colli", "supinator"]);

const actions = {
  "deltoid_anterior": "Сгибает плечо.",
  "deltoid_lateral": "Отводит руку в сторону.",
  "deltoid_posterior": "Разгибает плечо и отводит его назад.",
  "infraspinatus": "Вращает плечо наружу и стабилизирует плечевой сустав.",
  "rectus_femoris": "Разгибает колено и сгибает бедро.",
  "vastus_lateralis": "Разгибает колено.",
  "vastus_medialis": "Разгибает колено.",
  "vastus_intermedius": "Разгибает колено.",
  "biceps_femoris_long": "Сгибает колено. Длинная головка также разгибает бедро.",
  "semitendinosus": "Сгибает колено и разгибает бедро.",
  "adductor_longus": "Приводит бедро.",
  "pectoralis_major_clavicular": "Сгибает плечо и участвует в приведении руки.",
  "pectoralis_major_sternocostal": "Приводит и вращает плечо внутрь.",
  "serratus_anterior": "Перемещает лопатку вперёд и вращает её вверх.",
  "trapezius_upper": "Поднимает лопатку и участвует в её вращении вверх.",
  "trapezius_middle": "Приближает лопатку к позвоночнику.",
  "trapezius_lower": "Опускает лопатку и помогает вращать её вверх.",
  "latissimus_dorsi": "Приводит плечо, разгибает и вращает его внутрь.",
  "iliocostalis_lumborum": "Разгибает позвоночник и участвует в боковом наклоне.",
  "longissimus_thoracis": "Разгибает позвоночник и участвует в боковом наклоне.",
  "rectus_abdominis": "Сгибает туловище.",
  "transversus_abdominis": "Сжимает брюшную стенку.",
  "external_oblique": "Участвует в наклоне и повороте туловища.",
  "sternocleidomastoid": "Наклоняет голову и поворачивает её в противоположную сторону.",
  "biceps_brachii_long": "Сгибает локоть и супинирует предплечье.",
  "biceps_brachii_short": "Сгибает локоть и супинирует предплечье.",
  "triceps_long": "Разгибает локоть.",
  "triceps_lateral": "Разгибает локоть.",
  "triceps_medial": "Разгибает локоть.",
  "brachioradialis_muscle": "Сгибает локоть, особенно при нейтральном положении предплечья.",
  "flexor_carpi_radialis": "Сгибают кисть в лучезапястном суставе.",
  "extensor_carpi_radialis_longus": "Разгибают кисть в лучезапястном суставе.",
  "gluteus_maximus": "Разгибает и вращает бедро наружу.",
  "gluteus_medius": "Отводит бедро и стабилизирует таз при опоре на одну ногу.",
  "gastrocnemius_lateral": "Поднимает пятку и помогает сгибать колено.",
  "gastrocnemius_medial": "Поднимает пятку и помогает сгибать колено.",
  "soleus": "Сгибает стопу в подошвенном направлении.",
  "tibialis_anterior": "Поднимает передний отдел стопы и участвует в инверсии."
};
export function structure(data){
  const entry=names[data.key];
  const deep=data.layer==="deep"||deepOverrides.has(data.key);
  if(!entry)return {deep};
  const [name,latin,loadGroup]=entry;
  return {id:data.muscleId,name,latin,action:actions[data.key],loadGroup,deep,region:data.region,side:data.side==="left"?"левая":"правая"};
}
