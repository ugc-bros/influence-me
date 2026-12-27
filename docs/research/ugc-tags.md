# UGC video tags

Research from 10 Dec 2026 to choose the niches, sectors and formats that the platform starts with. [`starting_catalogs`](../../migrations/20261223184011_starting_catalogs.sql) inserts them.

## Conclusions

1. **There is no standard.** Each platform has its own list, but the same two questions repeat: which category the video belongs to and what type it is. [Insense](https://help-creators.insense.pro/4543) asks creators to tag each video by category and by type, the same as our sectors and formats.
2. **Category lists are short.** Influee shows 11, JoinBrands 12 and Insense says it has more than 20. It is better to start with fewer than 20: adding a row is easy, and removing one that Creators already use is not.
3. **The hook is not a format.** It is the first few seconds of a video, and platforms tag it separately.
4. **Hashtags are something else.** They help people find a video on social networks, not describe it in a portfolio.

## What platforms use

| Source | Categories | Video types |
| --- | --- | --- |
| [Influee Mexico](https://influee.co/mx/ugc-creator/nichos) | Family, skincare, fashion, health, fitness, accessories, food, consumer goods, pets, home, apps and digital services | |
| [JoinBrands](https://joinbrands.com/) | Beauty and personal care, clothing and accessories, food and drinks, home products, health, babies and maternity, travel, pets, technology, crafts, home improvement, sports | |
| [Insense](https://insense.pro/find-influencers) | More than 20; it names beauty, fashion, food and drinks, and health and wellness | [Testimonial, unboxing, demo, tutorial "and more"](https://help-creators.insense.pro/4543) |
| [Billo](https://help.billo.app/en/articles/8943608-for-creators-mastering-creative-video-ad-concepts) | | Unboxing, testimonial, before and after, tutorial, list, voice-over, daily routine, dialogue |
| [soona](https://ugcapp.soona.co/prompts) | | GRWM (get ready with me), clothing haul, honest review, testimonial, green screen, unboxing, tutorial |
| [CreatorsJet](https://www.creatorsjet.com/blog/ugc-video-examples) (blog) | | 17, among them: testimonial, unboxing, demo, tutorial, comparison, routine, GRWM, recipe, haul, skit, app recording |

**Which formats perform best.** [Motion](https://motionapp.com/library/formats/) tagged 578,750 Meta ads from September 2025 to January 2026. It measures what percentage of the ads in each format turn out to be winners, meaning that they spend at least 10 times their account's median:

| Format | Winners | Share of ads |
| --- | --- | --- |
| Unboxing | 9.8% | 2.1% |
| Demo | 8.1% | 12.6% |
| Testimonial | 6.5% | 13.3% |

Before and after, list and comparison are also in the top 10. These are paid ads on Meta, not organic videos or data from Mexico.

**Hook and format are tagged separately.** Motion treats them as [two different tags](https://help.motionapp.com/en/articles/12461770-getting-started-with-ai-tagging-in-motion): the hook is the first few seconds and the format is the style of the video.

## Lists

Each list answers a different question:

- **Niche:** what the Creator talks about. They can choose several.
- **Sector:** what the video's brand does. One per video.
- **Format:** what happens in the video. One per video.

The `name` values are in Spanish because that is what the platform shows.

### Formats (18)

| `key` | `name` |
| --- | --- |
| `testimonial` | Testimonial |
| `unboxing` | Unboxing |
| `demo` | Demo |
| `tutorial` | Tutorial |
| `comparison` | Comparación |
| `haul` | Haul |
| `recipe` | Receta |
| `app_walkthrough` | Recorrido de app |
| `trend` | Trend |
| `asmr` | ASMR |
| `green_screen` | Pantalla verde |
| `voice_over` | Voz en off |
| `talking_head` | A cámara |
| `transitions` | Transiciones |
| `before_after` | Antes y después |
| `routine` | Rutina o GRWM |
| `listicle` | Lista |
| `skit` | Sketch |

Formats overlap: a testimonial is almost always a talking head. Since each video has only one, choose by **what happens** (`testimonial`, `demo`, `recipe`). `talking_head`, `voice_over` and `transitions`, which say **how it was recorded**, are for when no other applies. `listicle` is a video like "3 reasons to...".

### Niches (16)

| `key` | `name` |
| --- | --- |
| `beauty` | Maquillaje y cabello |
| `skincare` | Cuidado de la piel |
| `fashion` | Moda |
| `fitness` | Fitness y deporte |
| `wellness` | Salud y bienestar |
| `food` | Comida y recetas |
| `parenting` | Maternidad y familia |
| `pets` | Mascotas |
| `home` | Hogar y decoración |
| `crafts` | Manualidades |
| `tech` | Tecnología y apps |
| `gaming` | Videojuegos |
| `travel` | Viajes |
| `finance` | Finanzas y negocios |
| `education` | Educación |
| `lifestyle` | Estilo de vida |

### Sectors (18)

They come from the platforms' categories, [Motion's industries](https://motionapp.com/library/llms.txt) and the retail glossary of the [AMVO](https://images.produ.com/wp-content/uploads/2026/03/12132700/AMVO_Estudio-de-Venta-Online-2026-Prensa-1_compressed.pdf), the Mexican online sales association.

| `key` | `name` |
| --- | --- |
| `beauty_personal_care` | Belleza y cuidado personal |
| `fashion_accessories` | Moda y accesorios |
| `food_beverages` | Alimentos y bebidas |
| `alcohol` | Bebidas alcohólicas |
| `restaurants` | Restaurantes y comida a domicilio |
| `health_supplements` | Salud, farmacia y suplementos |
| `sports` | Deportes y fitness |
| `baby_kids` | Bebés y niños |
| `pets` | Mascotas |
| `home` | Hogar y muebles |
| `household_products` | Limpieza y cuidado del hogar |
| `electronics` | Electrónica y electrodomésticos |
| `apps_software` | Apps y software |
| `toys_games` | Juguetes y videojuegos |
| `travel` | Viajes y turismo |
| `financial_services` | Servicios financieros |
| `education` | Educación |
| `other` | Otro |

- **Alcohol is separate** because some Creators do not promote it: [Insense](https://help-creators.insense.pro/4543) asks them whether they accept supplements, CBD, tobacco and alcohol.
- **`other`** is needed because `portfolio_videos.sector_id` is required.

## Hashtags

On Instagram, [iqhashtags](https://iqhashtags.com/hashtags/hashtag/ugccreator) estimates about 3.0 million posts with #ugc, 3.0 with #ugccreator and 1.0 with #ugccommunity. These are a third party's estimates, and its own pages do not agree with each other. There are no reliable figures for TikTok or for hashtags in Spanish.

## What was not found

- Insense's full list and Billo's list of niches: they are not public.
- Collabstr's and Backstage's: their pages reject automated requests.
- The official list of categories of TikTok's Creator Marketplace.
