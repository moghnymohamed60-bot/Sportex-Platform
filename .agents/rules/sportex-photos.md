# Sportex photo rules (hard rules, re-read on every task)

Real photographs only. Never AI-generated images, illustrations, gradients posing as photos, `picsum`, `placehold` or `via.placeholder`.

## Slots

- Login and splash panel: 1 photo, 4:5 and 16:9 crops
- Courts: 4 different photos, 16:10 (Padel 1, Padel 2, Football 5v5, Football 7v7)
- Facilities: pool, gym, indoor hall, tennis or squash court, clubhouse, 16:10
- Sports: 22, one each, 4:3
- Trips: Alexandria, Ain Sokhna, Fayoum, Hurghada, Siwa, Luxor. Each 1 cover and 2 gallery, 16:10
- News: 1 per seeded article, at least 4, 16:9
- Equipment: balls, cones, bibs, goals, nets, first-aid kit, 1:1, no visible brand logos
- Medical desk header: 1 physiotherapy or sports-medicine room, 21:9, decorative

No portraits as avatars or testimonials. Use initials avatars. Never invent testimonials.

## Sourcing

- Search in order: Unsplash, Pexels, Pixabay, Wikimedia Commons. Never Google Images.
- Open the photo's own page and read its licence line. Do not rely on thumbnails.
- Accept: Unsplash, Pexels and Pixabay licences; Wikimedia CC0, CC BY, CC BY-SA. Add required credit.
- Reject: watermark, third-party logo, sponsor board or crest, recognisable stadium or club, close-up of an identifiable child, "AI generated" label, unclear licence.
- A trip photo needs a page that states the location, or an unmistakable landmark. Never a similar-looking place.
- Prefer places that look like Egyptian clubs, and navy, blue and lime when there is a choice.
- Reuse `docs/intro-photo-options.md` first if it exists.
- No suitable photo: use a neutral branded icon tile and add the slot to `MISSING_PHOTOS.md` with what was tried.
- Photos in `public/images/_custom/` win. Mark them `"source": "client-supplied"`.

## Pipeline

- `data/image-manifest.json` fields: `id`, `slot`, `subject`, `sourcePageUrl`, `downloadUrl`, `photographer`, `licence`, `licenceUrl`, `checkedOn`, `originalWidth`, `originalHeight`, `focalPoint`, `altText`.
- `scripts/fetch-images.ts` makes AVIF and WebP at 480, 960 and 1600 px and a blur placeholder in `public/images/{facilities,sports,trips,news,equipment,hero}/`.
- No image request to an outside host at runtime.
- `next/image` with `width`, `height`, `sizes`, and the focal point as `object-position`. Lazy load below the first screen. `priority` only for the login hero.
- Alt text says what is in the photo, with an i18n key. Decorative photos use `alt=""`.
- Each served file under 250 KB. `public/images` under 40 MB.
- Database rows store `image_id`. The UI reads the manifest, never a hard-coded path.
- Generate `IMAGE_CREDITS.md` and `/credits` from the manifest. List every photographer and licence.
