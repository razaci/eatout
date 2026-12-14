# Eatout

Open [the diary](https://razaci.github.io/eatout/). Use Goals & sync to set personal targets. Entries from the original version are read from the same browser and site and migrated on save. Export a JSON backup before switching browsers, clearing site data or replacing your diary.

## Features and limits

- The core diary, historical menus, reports and goals work offline after the service worker has cached the site. Use the browser install option or Add to Home Screen where supported. Maps, public location searches, cloud requests and first-time model downloads need internet access.
- Record actual prices. Blank cost or calories contribute zero to totals and are excluded from budget matches. Recorded nutrient amounts can be incomplete. The annual figure extrapolates the average logged day. Week starts Monday. Household combines profiles on one diary. Profiles are not separate access controls.
- Discover filters saved dining-out meals by both remaining daily targets. Nearby matches use pins within 5 km. Public nearby search separately lists OpenStreetMap places within 1.5 km. Selecting Menu searches local records by business name. Prices, inventory and opening hours are not live.
- US menu data comes from [TidyTuesday, 2018-09-04](https://github.com/rfordatascience/tidytuesday/tree/main/data/2018/2018-09-04). Nutrients are per listed item. Check with the restaurant.
- Food recognition uses [Swin Food-101](https://huggingface.co/onnx-community/swin-finetuned-food101-ONNX) via Transformers.js. It always suggests classes, even for unrelated images. Nutrition comes from a matching past entry or broad serving templates. Scores are classification guesses only. Confirm portions and nutrients yourself. English receipt OCR uses Tesseract.js. Select one recognized line, correct it and save. Avoid logging both the total and its line items.
- Photos are resized locally in IndexedDB. Receipt images are processed in memory. External scripts, models and language files load from public CDNs. Leaflet maps request OpenStreetMap tiles. Public nearby search sends coordinates rounded to three decimal places to Overpass. Backups and optional cloud transfers contain pins and personal diary details. They exclude image bytes. CSV includes diners and nutrients, omitting pins and images.
- Local data is browser and origin specific. Other code hosted on the same GitHub Pages origin shares browser storage. Use a dedicated origin for sensitive records. Avoid concurrent edits in multiple tabs.

## Optional Supabase account sync

Cloud is off by default. Use a dedicated Supabase project with email authentication. Run [setup.sql](setup.sql) in its SQL editor before connecting. Confirm that a second account cannot read or update the first account's row. Configure confirmation redirects for your site.

In extras.js set cloud.url to the project HTTPS URL without a trailing slash and cloud.key to the public publishable key. Never put a secret or service-role key in the site. Change cacheName in sw.js for every app release and publish the files together.

Sign up, confirm your email, then sign in. Upload creates the account diary. On another device sign in and download. A download replaces all profiles after confirmation. Back up first. Upload checks the last downloaded revision to prevent overwriting newer remote edits. There is no automatic merging. Sessions are held in page memory. Signing out leaves the local diary intact.

## Development

No build step. Serve this directory with a local static HTTP server. Use localhost or HTTPS for camera files, location and service worker testing.
