# Аудит атрибуции Stage 30

Проверено содержимое текущего Git-каталога. 117 предметов: 76 CC0 и 41 CC BY. 18 дополнительных текстур: CC0 по исходным метаданным. Все содержат автора и источник. Официальный сайт MakeHuman подтверждает CC0 для core assets и CC BY для соответствующих наборов, но это не заменяет проверку индивидуальных лицензий. Доступ к старым страницам /node/1321 и /node/2580 не подтверждён.

## Не подтверждено
- Точная версия CC BY там, где оригинальные метаданные содержат лишь CC-BY.
- Лицензия старой неактивной карты глаз, упоминаемой в ATTRIBUTION.txt: требуется проверить происхождение или убрать из всех GLB, если она действительно присутствует.
- Право распространения каждого изменённого файла и полная проверка геометрических пересечений не сертифицированы.

## CC BY по исходным метаданным
- elvs_male_swim_shorts1: версия не подтверждена.
- elvs_male_trouser_short_1: версия не подтверждена.
- elvs_male_trouser_short_2: версия не подтверждена.
- elvs_retro_girly_shorts1: версия не подтверждена.
- mindfront_male_swimming_trunks_01: 4.0 (исходные метаданные).
- mindfront_male_swimming_trunks_02: 4.0 (исходные метаданные).
- mindfront_male_swimming_trunks_03: 4.0 (исходные метаданные).
- punkduck_female_short_jeans: 4.0 (исходные метаданные).
- drednicolson_asymmetric_tunic_and_sash: версия не подтверждена.
- drednicolson_short-tail_camo_tee: версия не подтверждена.
- elvs_disco_top2: версия не подтверждена.
- elvs_disco_top_1_butterfly: версия не подтверждена.
- elvs_ladies_tank1: версия не подтверждена.
- elvs_lara_tank1: версия не подтверждена.
- elvs_male_athletic_tank1: версия не подтверждена.
- elvs_male_logo_tshirt1: 4.0 (исходные метаданные).
- elvs_male_muscle_shirt1: версия не подтверждена.
- elvs_male_tankshirt1: версия не подтверждена.
- elvs_ruffle_sleeve_peasant_blouse_1: версия не подтверждена.
- mindfront_tank_top_01: 4.0 (исходные метаданные).
- punkduck_high_neck_crop_top: 4.0 (исходные метаданные).
- punkduck_retro_top: версия не подтверждена.
- punkduck_sleeveless_crop_top: версия не подтверждена.
- punkduck_sleeveless_shirt: версия не подтверждена.
- punkduck_spaghetti_strap_tank_top: версия не подтверждена.
- punkduck_tube_top: версия не подтверждена.
- punkduck_v_neck_top: версия не подтверждена.
- elvs_all_tied_up_bikini: версия не подтверждена.
- elvs_vintage_swimwear1_50s_strapless: версия не подтверждена.
- mindfront_f_one-piece_swimsuit_01: 4.0 (исходные метаданные).
- punkduck_female_strapless_bodysuit: версия не подтверждена.
- punkduck_halterneck_romper: версия не подтверждена.
- punkduck_one_piece_bikini01: 4.0 (исходные метаданные).
- punkduck_shapewear: версия не подтверждена.
- elvs_scruffy_beard1: версия не подтверждена.
- culturalibre_dal_moustache: версия не подтверждена.
- elvs_short_side_do: версия не подтверждена.
- elvs_braid_bun: версия не подтверждена.
- elvs_wavy_bob: версия не подтверждена.
- punkduck_running_shoes_01: версия не подтверждена.
- punkduck_comfortable_sneakers: версия не подтверждена.

Полный список добавлен в публичный ATTRIBUTION.txt. Не считать выпуск прошедшим юридический аудит только на основе этой проверки.

## Дополнительная сверка 8 декабря 2026
Все 41 наименования CC BY сверены с официальными таблицами MakeHuman: pants03 (8), shirts03 (19), underwear03 (7), bodyparts06 (2), hair02 (3), shoes02 (2). Названия, авторы, общий тип лицензии CC BY совпадают. Ссылки:
- https://static.makehumancommunity.org/assets/assetpacks/pants03.html
- https://static.makehumancommunity.org/assets/assetpacks/shirts03.html
- https://static.makehumancommunity.org/assets/assetpacks/underwear03.html
- https://static.makehumancommunity.org/assets/assetpacks/bodyparts06.html
- https://static.makehumancommunity.org/assets/assetpacks/hair02.html
- https://static.makehumancommunity.org/assets/assetpacks/shoes02.html
Версию для 32 ресурсов не назначаем произвольно: старое руководство ссылается на CC BY 4.0, но FAQ asset packs (https://static.makehumancommunity.org/assets/assetpacks/faq.html) ведёт на CC BY 2.5 Sweden (https://creativecommons.org/licenses/by/2.5/se/). Сохранены исходные обозначения, авторы, ссылки и описание изменений; конкретную версию каждого спорного ресурса нельзя считать установленной.

GLB: шесть базовых моделей проверены из архива с ранее подтверждённым SHA-256. Каждый bufferView используется, вне используемых диапазонов ненулевых байтов нет, активная карта eyes-high совпадает во всех шести (SHA256 f8980be011d61a7e01bbcaf66c3f5bac5ecfc0be8254e846ed2eea8c1ef523bf, 768×768), extras описывают её как procedural iris. Отдельная неиспользуемая карта глаз не обнаружена в этих шести моделях. Это проверка структуры и совпадения с текущей картой, а не независимое доказательство авторства всех текстур. Регрессия включена в тесты.
