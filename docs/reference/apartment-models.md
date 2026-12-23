# What the apartment needs to download

Status: **approved on 23 December 2026.** All 111 files were then downloaded to the laptop and the mini, and every one matched its checksum. They are in `homes/apartment/originals/`, which Git ignores.

Everything comes from [Poly Haven](https://polyhaven.com/license) under CC0: free for any use, including commercial, without attribution, and it may be passed on. The exact files, authors and checksums are in [sources.json](../../homes/apartment/sources.json).

![Numbered previews of all 25 items](apartment-models.jpg)

| # | Name | Used for | Size in metres | Triangles | Download |
|---|---|---|---|---|---|
| 1 | [sofa_02](https://polyhaven.com/a/sofa_02) | Sofa | 1.81 x 0.82 x 0.71 | 2,728 | 1.3 MB |
| 2 | [mid_century_lounge_chair](https://polyhaven.com/a/mid_century_lounge_chair) | Armchair in the reading corner | 1.01 x 1.19 x 1.17 | 6,148 | 7.7 MB |
| 3 | [dining_table](https://polyhaven.com/a/dining_table) | Dining table with a crumpled cloth | 2.26 x 1.39 x 0.88 | 1,048 | 9.0 MB |
| 4 | [painted_wooden_chair_01](https://polyhaven.com/a/painted_wooden_chair_01) | Dining chair, used six times | 0.43 x 0.54 x 0.96 | 724 | 1.5 MB |
| 5 | [steel_frame_shelves_01](https://polyhaven.com/a/steel_frame_shelves_01) | Bookshelf, used twice | 1.10 x 0.50 x 2.14 | 4,348 | 5.6 MB |
| 6 | [chinese_console_table](https://polyhaven.com/a/chinese_console_table) | Hallway console table | 1.72 x 0.34 x 0.66 | 13,648 | 8.4 MB |
| 7 | [ornate_mirror_01](https://polyhaven.com/a/ornate_mirror_01) | Bathroom mirror | 0.49 x 0.03 x 0.74 | 14,246 | 1.3 MB |
| 8 | [potted_plant_01](https://polyhaven.com/a/potted_plant_01) | Tall plant by the window | 0.59 x 0.64 x 1.35 | 176,226 | 9.0 MB |
| 9 | [potted_plant_02](https://polyhaven.com/a/potted_plant_02) | Second plant | 0.70 x 0.66 x 0.84 | 69,806 | 4.9 MB |
| 10 | [potted_plant_04](https://polyhaven.com/a/potted_plant_04) | Small plant on a shelf | 0.17 x 0.19 x 0.27 | 8,929 | 2.1 MB |
| 11 | [tea_set_01](https://polyhaven.com/a/tea_set_01) | Tabletop | 0.92 x 0.48 x 0.17 | 40,296 | 2.3 MB |
| 12 | [carved_wooden_plate](https://polyhaven.com/a/carved_wooden_plate) | Tabletop, holds the fruit | 0.27 x 0.27 x 0.04 | 2,112 | 1.6 MB |
| 13 | [food_apple_01](https://polyhaven.com/a/food_apple_01) | Tabletop, used several times | 0.10 x 0.10 x 0.09 | 7,012 | 0.5 MB |
| 14 | [lemon](https://polyhaven.com/a/lemon) | Tabletop, used several times | 0.07 x 0.07 x 0.10 | 4,012 | 1.9 MB |
| 15 | [ceramic_vase_02](https://polyhaven.com/a/ceramic_vase_02) | Shelf or console | 0.22 x 0.22 x 0.31 | 11,128 | 0.8 MB |
| 16 | [wicker_basket_01](https://polyhaven.com/a/wicker_basket_01) | Hallway console | 0.38 x 0.29 x 0.12 | 22,276 | 2.7 MB |
| 17 | [herringbone_parquet](https://polyhaven.com/a/herringbone_parquet) | Floor in the living room and hallway | 3.40 x 3.40 | - | 7.8 MB |
| 18 | [painted_plaster_wall](https://polyhaven.com/a/painted_plaster_wall) | Wall relief; the colour comes from the scene file | 2.00 x 2.00 | - | 6.2 MB |
| 19 | [long_white_tiles](https://polyhaven.com/a/long_white_tiles) | Bathroom walls | 1.27 x 1.27 | - | 7.3 MB |
| 20 | [interior_tiles](https://polyhaven.com/a/interior_tiles) | Bathroom floor | 1.90 x 1.90 | - | 7.3 MB |
| 21 | [rough_linen](https://polyhaven.com/a/rough_linen) | Curtains, coloured off-white | 0.27 x 0.27 | - | 2.9 MB |
| 22 | [curly_teddy_natural](https://polyhaven.com/a/curly_teddy_natural) | Thick rug | 0.34 x 0.33 | - | 2.3 MB |
| 23 | [waffle_pique_cotton](https://polyhaven.com/a/waffle_pique_cotton) | Throw on the sofa | 0.28 x 0.28 | - | 2.8 MB |
| 24 | [book_pattern](https://polyhaven.com/a/book_pattern) | Cloth covers and page edges of the books | 0.30 x 0.30 | - | 0.9 MB |
| 25 | [rooitou_park](https://polyhaven.com/a/rooitou_park) | View outside and light from the sky | - | - | 13.5 MB |

**Total: 25 items, 111 files, 111.5 MB.** Task 12 checked sizes and triangle counts on the real files. Three counts were higher than Poly Haven lists (8, 10 and 15) and are corrected here. The bookshelf file was ten times too big, so it was imported with `--height 2.14`.

These are the originals. `enfilade import` made smaller copies, because a visitor's whole download must stay under 25 MB. The 16 models went from 384,687 triangles to 145,349 and now take 6.0 MB. The originals stay out of Git and can be fetched again from the list.

## What Enfilade makes instead

Poly Haven has none of these, or none that fits. Their shapes are generated from sizes in the scene file.

| Piece | Why |
|---|---|
| Curtains, rug and throw | Only the fabrics exist there (21 to 23) |
| About 200 books | The book sets there repeat the same few books |
| Glass coffee table | None made of glass |
| Floor lamp | None. It stays off until slice 2 |
| Large hallway mirror | The only mirror there is 74 cm tall |
| Toilet, basin, tap, shower and glass screen | None |

## Weak spots

- **Sofa:** Poly Haven has no plain modern sofa. All of its sofas are classic shapes. The black leather one suits the leather armchair best.
- **Bathroom:** a generated toilet and basin will look simpler than the scanned furniture around them.
- **Plants:** the two large plants held 246,032 of the 384,687 triangles. They were cut to under 20,000 each. Beside the originals, the leaves still look the same from close up.
- **View:** the park has a real sun low above the horizon, so the view matches the light in the room. It shows a meadow and trees, not a city.
