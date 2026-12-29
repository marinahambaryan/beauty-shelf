# Beauty Shelf — Architecture & Data-Model Decisions

Each decision is the smallest reversible choice that satisfies the brief. "Reversal" says what it would take to undo it.

## D1 · Stack versions
Expo SDK 58 (React Native 0.88, React 19.3), Expo Router 58 with routes in `src/app`, TypeScript 6 strict + `noUncheckedIndexedAccess`, Supabase JS v2, TanStack Query v5, React Hook Form + Zod 4. Web uses `output: "single"` (SPA) because SDK 58 defaults to server rendering, which conflicts with AsyncStorage-backed sessions.
**Note:** the Expo Go app for SDK 58 may still be rolling out to stores; a development build (`npx expo run:ios|android` or EAS) is the reliable path.

## D2 · Every catalog product has at least one variant
Products without real shades/sizes get one `is_default` variant with a null label. Library identity is therefore always *user + variant*, the duplicate rule is one partial unique index, and the UI skips the picker when `variant_count = 1`.
*Reversal:* allow `library_items.catalog_product_id`; adds a second uniqueness path.

## D3 · Curated shelf = a collection of type `shelf`; slots = `collection_items.sort_order`
The brief's `shelf_layouts` / `shelf_slots` tables are collapsed. With fixed slots, no pixel positions and one shelf, a separate layout table adds joins without information. Capacity (12) is enforced by trigger and by `save_shelf()`, which replaces the arrangement atomically on Save. `collections.version` is the layout version.
*Reversal:* add `shelf_layouts` when templates or free placement arrive (P1/P2) and migrate `sort_order` into slot rows.

## D4 · One shelf per user (MVP)
Partial unique index `collections_one_shelf`. P1 "multiple shelves" = drop that index.

## D5 · What collection items point at
- Custom collections and the shelf → `library_item_id` only (they organise things you have a relationship with).
- Shopping List → `catalog_variant_id` or `personal_product_id` only, never a library item, so an entry survives library deletion and can hold things you don't own yet.
Enforced by CHECK (exactly one reference) + trigger (right kind per collection type).

## D6 · Concurrency: optimistic versions
`version int` on `library_items`, `personal_products`, `collections`, bumped by trigger on every update. Reorder/shelf RPCs take `p_expected_version` and raise `version_conflict`; the app maps that to "This changed on another device. Reload…". Direct row updates will use `.eq('version', v)` in Milestone 2.

## D7 · Status rules live in the database
Trigger `library_items_status_rules`: leaving *Owned* clears usage state; becoming *Finished* stamps `finished_at = today` if blank (user can edit/clear it). Notes, rating and repurchase intent are never touched by a transition. `src/domain/library.ts#statusPatch` mirrors this for optimistic UI only.

## D8 · History is append-only and server-written
`product_events` rows (`added`, `status_changed`, `finished`, `repurchased`, `purchased`) are written by trigger / a narrow definer function. Clients can read their own events but cannot insert. Satisfies "completion event retained" without a Project Pan model.

## D9 · Security model
- RLS on every table; catalog is read-only to `authenticated`; `anon` gets nothing (including RPCs).
- **Column-level grants**: identity columns (`user_id`, `catalog_variant_id`, `personal_product_id`, collection `type`) are insert-only or not writable at all; `version`/`updated_at` are trigger-owned.
- All RPCs are `SECURITY INVOKER` except two tiny definer helpers (`claim_collection_version`, `log_purchase_event`) that re-check `auth.uid()` explicitly, and the trigger that provisions profile + Shopping List.
- Storage: private bucket `product-photos`, 5 MB cap, image MIME allowlist, objects must live under `<uid>/`. DB rows also CHECK that `image_path` starts with the owner's id.
- Account deletion: an Edge Function (service role stays server-side) deletes the user's storage folder, then the auth user; every row cascades from `auth.users`. The Shopping List guard allows that cascade but blocks normal deletion.

## D10 · Deleting a library item
Hard delete with cascades: collection/shelf memberships disappear (no broken shelf card), history goes with it, and a personal product with no remaining references is cleaned up. Shopping-list entries survive. The UI must confirm when notes/rating would be lost (Milestone 2).

## D11 · Seed catalog uses real products, without images
Fifteen real, widely sold products from fifteen brands (Charlotte Tilbury, Byredo, Diptyque, Kiehl's, Aesop…), entered by hand as plain facts: brand, product name, category and the shade/size names the brands publish (each checked against a retailer or brand page, 28 Oct 2026). No descriptions of efficacy. **No images are seeded**: brand and retailer product photos are copyrighted, so a product shows a neutral placeholder until it has a photo — the user's own (Milestone 2 upload) or a properly licensed source. Open Beauty Facts (photos under CC BY-SA, attribution required) is the candidate licensed source; its coverage of these brands is unverified. The `CatalogProvider` interface (`src/data/catalog.ts`) lets a source be added without touching screens. Seed UUIDs are stable because the database tests reference them.
*Reversal:* restore the fictional seed from git history.

## D12 · Database tests run on plain PostgreSQL
`supabase/tests/shim/vanilla_postgres_shim.sql` recreates the roles, `auth.uid()` and storage tables the migrations depend on, so `npm run test:db` works in any CI with Postgres 15+. The same tests run unchanged against a local Supabase stack (`SKIP_DB_BUILD=1`). The shim must never be applied to a real project.

## D13 · Visual design: Direction D, "Apothecary"
Chosen by the owner from the "Beauty Shelf — UI Directions" canvas (28 Oct 2026), on a white ground. IBM Plex Mono for labels and body, Inter Tight for the big titles (bundled with `@expo-google-fonts`, loaded before first render). No icon library: the tab bar is four mono words with the current one in brackets, drawn by `expo-router/ui` headless tabs on every platform — a deliberate trade of the system tab bar's native look for the design. Products without a photo are neutral containers with a paper label (`src/components/shelf.tsx`), never invented colours. Tokens live in `src/theme/tokens.ts`.
*Reversal:* swap `src/components/app-tabs.tsx` back to `NativeTabs`; tokens and fonts are isolated in `src/theme/`.

## D14 · Your own photo on any library entry
The catalogue has no images (D11), so Milestone 2 lets a person attach their own photo to any entry. Catalogue entries store it in a new `library_items.photo_path` column (migration `20261028000000_library_item_photos.sql`, same "must live in your own folder" CHECK as personal products); products added manually keep their one photo on `personal_products.image_path`. Photos are converted on the device to JPEG, at most 1600 px on the long edge (`expo-image-manipulator`), so HEIC and large originals never reach storage and the 5 MB cap is a safety net. They are shown through one batch of signed URLs per library load. A new photo is uploaded before the row changes and the old file is removed only after; deleting an entry removes its photos. Clean-up is best effort: a stray file costs storage in the person's own folder and goes with account deletion.
*Reversal:* drop the column; nothing else reads it.

## D15 · Editing is explicit and version-checked
The item editor keeps a draft and shows **Save changes** only when something changed. A save sends only the changed columns with `.eq('version', v)`; zero rows back means "changed on another device" (or deleted), shown with a Reload button while the person's edits stay on screen. Status changes follow the database rules: leaving Owned clears usage (said before saving), a Finished date is stamped if left blank. Adds never duplicate: picking a shade already in the library shows "Already in your library as Owned." with a link instead of an Add button.

## D16 · Catalogue images live in a public bucket, referenced by path
Catalogue packshots are files in a public, read-only `catalog-images` bucket (migration `20261029000000_catalog_images.sql`; local files in `supabase/catalog-images`, uploaded by `supabase seed buckets`). `products.image_url` stores the path (`catalog-images/x.webp`), not a host, and the app builds the full URL from its configured Supabase URL (`src/data/images.ts`), so the same seed works on the Mac, on a phone over the LAN, and on a hosted project. Full `https://` URLs from a future licensed source pass through untouched.
Images are prepared once: cropped to the product and their white studio background turned into transparency ("colour to alpha"), so they sit on the stone cards and glass shelves like objects rather than white tiles, then saved as WebP at most 900 px tall (12–70 KB each).
**Rights:** the five packshots added on 29 Oct 2026 (Dr. Althea, Purito Seoul, Round Lab ×2, Anua) were supplied by the owner for development. They are the brands' own photos; before a public release, get the brands' permission or replace them with a licensed source.

## D17 · Notes on the glass belong to the placement
The handwriting above a product on the shelf ("every day", "holy grail") is stored on the shelf placement, `collection_items.note` (≤ 40 characters), not on the product: it describes where the product stands, and taking a product off the shelf takes its note with it. Stamps on products (HOLY GRAIL, AGAIN ×2) are a separate, later feature that would live on the library entry. The editor saves products, order and notes in one version-checked call, `save_shelf_layout`, which wraps `save_shelf`; the first save creates the shelf. Reordering uses Move earlier / later buttons for now; drag and drop comes with the Milestone 4 shelf editor.
*Reversal:* drop the column and the function; `save_shelf` is unchanged.

## D18 · Three tabs, floating
Following the Shelf + Pinboard design, the app has three tabs — Home, Search, Profile — in a floating pill. Adding happens from Search (or the + next to your products); the library lives under Profile → Products, collections under Profile → Collections, and account settings on their own page. Someone else's profile is designed but not built: every library is still private.

## D19 · A collection has a look, chosen when it's made
Collections are drawn like the real things people keep products in — a mini glass shelf, a zip pouch, a wire basket — or as a plain photo board. The look is chosen on the New collection page (previewed with the person's own products) and can be changed from the collection's menu; it is only presentation and is stored as `collections.look` (enum, default `board`, migration `20261031000000_collection_looks.sql`). The curated shelf is always drawn as a shelf and the shopping list as a board. Adding to the shopping list stores the product (catalogue shade or manual product), not the library entry, so an item survives the entry moving to Finished or being deleted; "Bought it" goes through `mark_shopping_item_purchased`, which makes or updates the Owned entry.
*Reversal:* drop the column; every collection renders as a board.

## D20 · Several shelves, one shown on Home
The one-shelf rule (`collections_one_shelf`) is dropped (migration `20261101000000_multiple_shelves.sql`). Each shelf is a `shelf` collection with its own name, products (12 max, per shelf) and notes; the same product may stand on more than one shelf. Home shows one shelf at a time, chosen from the title; the choice is remembered per device (AsyncStorage) and falls back to the oldest shelf. The editor saves the layout first (`save_shelf_layout`) and then the name, each version-checked. Reordering is a drag on a handle (React Native's PanResponder, no gesture library) with fixed-height rows, plus Move earlier / later accessibility actions.
*Reversal:* recreate the unique index after merging extra shelves.

## D21 · Hosted project, builds and CI
The app runs against a hosted Supabase project (`beauty-shelf`, eu-central-1, closest to the owner) so it works away from the Mac's Wi-Fi and data survives local resets. Schema = the same migrations, applied in order; catalogue = `seed.sql`; the `delete-account` Edge Function is deployed with JWT verification on. Only public client values (URL, publishable key) are in the repo (`eas.json`); the service-role key never leaves Supabase. Builds use EAS profiles (`development`, `preview` = internal-distribution APK / ad-hoc iOS, `production`). GitHub Actions runs the app checks and the database tests on every push.
Known advisor warnings, accepted for now: seven trigger/helper functions without a fixed `search_path` (none are SECURITY DEFINER), and two SECURITY DEFINER functions callable by signed-in users (`claim_collection_version`, `log_purchase_event`) that check `auth.uid()` themselves.


## D22 · Admin console: no service key, and libraries stay private
The console is a separate Next.js project (`beauty-shelf-admin`) on the same Supabase project. Keeping to D21, it holds only the public URL and key: admins sign in as themselves, are listed in `public.admins`, and every read and write is an `admin_*` SECURITY DEFINER function that checks `is_admin()` first. Table grants don't change, so the catalogue stays read-only at table level. Suspending and deleting accounts need the service role, so they run in the `admin-users` Edge Function, which checks the caller; admins must lose admin access before either, and nobody can remove their own, so one admin always remains.
The app promises that manual products are "only you can see it", so admins don't browse `personal_products`. A person sends a product with `submit_personal_product`, which copies it into `catalog_submissions`. Approving creates a catalogue product or links to an existing variant, and sets `linked_variant_id`; the person's entry, notes and photo don't change. Their photo is readable by admins only while the submission waits (it's the person's, not licensed for the catalogue, D16). For an account, admins see email, dates and totals, not library contents or the display name. Every change is written to `admin_activity`, without emails.
In the app, a product added manually has a Catalogue section on its page: Send to catalogue says what is shared before anything leaves the library, then shows waiting, added, or not added with the reason. The section hides itself if the lookup fails, so the app keeps working on a database without this migration.
*Reversal:* remove `send-to-catalogue.tsx` from the item page, then drop the migration's tables and functions and the Edge Function.

## D23 · Home v2: Want · Have · Used up, one shelf of 18
The statuses read Want, Have and Used up (labels only; `ownership_status` keeps `wishlist / owned / finished`). Home shows one shelf, the products in use across every category, followed by your own recent activity (`product_events`) and the three counts. A shelf holds 18 (`shelf_capacity()`), packed onto ledges by how wide each kind of product stands (`src/domain/shelf.ts`): about six lipsticks or four bottles a ledge, so a full shelf usually takes three. Very wide products spill onto a fourth ledge rather than being hidden. Several shelves stay in the schema (D20); Home no longer has a switcher and shows the remembered shelf, else the first. A social feed waits until there are followers.
*Reversal:* restore the switcher in `(home)/index.tsx`; set `shelf_capacity()` back to 12 after trimming shelves over 12.

## D24 · Opening date, expiry and the needs-attention strip
`library_items` gains `opened_on` and `lasts_months` (1–60, the open-jar symbol), private like the rest of the row and editable by the owner. Expiry is never stored: it is `opened_on + lasts_months`, computed in `src/domain/library.ts` (`expiresOn`; a missing day falls back to the month's last day). Setting an opening date for the first time logs an `opened` event, so it shows in recent activity; later changes to the date don't log again.
Home's strip is computed on the device from data it already loads (`src/domain/attention.ts`): expiring within 30 days either side (most urgent first), used up in the last 30 days with "buy it again" = Yes, and Have items without an opening date that are in use or were just moved from Want. At most three. The main action saves straight away through the version-checked update; Later / Skip is remembered on the device (`src/lib/dismissed-cards.ts`) by an id that changes with the situation, so a card comes back only when something changes. Usage state (Unopened / Using / Paused) stays for now. No push notifications yet.
*Reversal:* remove the strip from Home; drop the two columns and the trigger change (the `opened` enum value can stay unused).

## D25 · Public ratings and reviews
The first thing other people can see, so it lives in its own table, `product_reviews`: one per person per catalogue product (not per shade or size), 1–5 stars and optional text up to 2,000 characters. Products added manually have no public reviews; they keep a private rating on the library item. RLS limits the table to your own rows. Everyone else reads through `product_reviews_page` (written reviews, newest first: rating, text, date, display name, whether it's yours) and `product_rating_summary` (average, counts, 5→1 histogram); neither returns an author id, library, status, notes or dates. Anon gets nothing. Posting needs a display name (`display_name_required`); the review sheet asks for one when it's missing.
Ratings people gave while the app was private are not published. The library item's `rating` stays private; for catalogue products the product page shows it with "Share my rating", and posting a review copies the stars back to the library item so "My rating" sorting matches. Admins can list and remove reviews (`admin_list_reviews`, `admin_delete_review`, logged in `admin_activity`), seeing the review but not who wrote it (D22; changed by D101: the author is shown). Deleting an account deletes its reviews. Not yet: helpful votes, reporting a review, a reviews tab in the console.
*Reversal:* hide `YourReview` / `FromEveryone` on the product pages; drop the table and its four functions.

## D26 · Search: bar at the bottom, browse, top rated
The search bar sits at the bottom, above the tab bar, and rides up with the keyboard (`useKeyboardHeight`), so it's in reach of a thumb. Idle, Search shows recent searches (on the device), six categories to browse and **Top rated**. Searching lists matching brands, then products as rows: + adds a single-shade product to Have, one with shades or sizes opens the picker, and anything already in your library shows Want / Have / Used up instead. The camera in the bar adds a product yourself.
The design showed "Most saved this week". Counting saves would describe private libraries: with few users it can reveal what one person keeps. Top rated uses only public ratings (D25): `top_rated_products` returns catalogue products at least three people rated, best average first, with no user data.
Since 27 Dec 2026 the average also has to be 4.0 or more (`20261227101623_top_rated_from_four.sql`): with a small catalogue, a product with three 1-star ratings was listed. With none that good, the section isn't shown. On the hosted database since the same day.
*Reversal:* restore the earlier `catalog-search.tsx` (photo board, bar at the top); drop `top_rated_products`.

## D27 · Profile: Want · Have · Used up as a shelf or a list, collections hidden
Profile is your library split into Want, Have and Used up (with counts). Each tab shows as a shelf — your note's first words on the glass — or a list with one useful line (expires soon, opened when and best before, used up when). Sorts: Custom order (default), Recently added, Expiring soon, Name, Brand, My rating; the view and each tab's sort are remembered on the device. Your own order is a `position` per library item, saved for a whole tab by `set_library_order`. Reordering isn't an edit: it doesn't bump the version (`library_items_touch`), so an item open on another device isn't flagged as changed. Moving an item to another status clears its position, so it lands at the top of its new tab, as do newly added items. You set it on the shelf itself (`draggable-shelf.tsx`): touch and hold a product until it lifts, drag it, let go. The others make room as you move, a dashed outline marks where it lands, and the order saves on drop and switches the tab to Custom order. Drop targets are where products stood when you picked one up, so they don't move under your finger. A quick tap still opens the product; screen readers get Move earlier / Move later. The list view is for reading only, and there is no separate Arrange screen.
Collections are hidden for now: no Collections tab on Profile, no Save button on the product page. The data, the routes (`/collection/…`) and the shelf editor stay, so they can come back. Library search and the + on Profile are gone too; adding is in Search.
*Reversal:* restore the Collections tab and the Save button; drop the `position` column, `set_library_order` and `library_items_touch` (back to `touch_row`).

## D28 · Product page follows the v2 wireframe
Edge-to-edge photo header with Back and More (…); brand above the name (28 semibold), then shade · category · ★ rating. **Yours** (only you see this): Want / Have / Used up, your note in handwriting with Edit note, the Opened card (date, how long it lasts, a bar to best-before; Edit turns it into the fields; a dashed "Opened it? Add the date" when there is none), and Would you buy it again. Then Your rating (public) and From everyone. Changes still save together, but the Save changes / Discard bar now sticks to the bottom whenever something is unsaved. Delete moved into More; the Category / Source rows are gone (the line under the name says both).
The usage choice (Unopened / Using / Paused) is no longer shown: the opening date says the same and more. The column stays; existing values still feed Home's fallback shelf and the "When did you open it?" card.
*Reversal:* restore the Usage chips and the Product rows in `item/[id].tsx`.

## D29 · "Needs you" as tags on the shelf (option D)
Home's reminders hang on the products they're about instead of filling a strip of cards: a black tag ("3 wks", "expired") for something expiring, an outlined "opened?" for something without an opening date. A tap opens a bottom sheet with what's up, the one-tap answer (Mark used up, Opened today), Later, and Open product. Reminders about things that aren't on the shelf — mostly used-up products you'd buy again — get one line each below the shelf, with the answer and ×. A line under the title counts them ("2 products need you · 1 to buy again"). The rules, the maximum of three, and Later on the device are unchanged (D24). Chosen from options A–J on the wireframes canvas.
*Reversal:* bring back `attention-strip.tsx` and drop the tags from `ShelfLedge`.

## D30 · My routine on Home, your library on Profile
Two shelves that looked the same were confusing. Home's shelf is now **My routine** — "What you use now · 14 of 18" — the products you pick and arrange by hand: drag one on the glass to move it (the order saves at once, notes stay put), or Edit routine to add from Have, write notes and remove. Profile is your library, Want · Have · Used up, as a shelf or a list sorted by Recently added, Expiring soon, Name, Brand or My rating; products in your routine show **In routine** in the list. Profile has no drag and drop and no Custom order any more, so there's one place to arrange things.
Supersedes the custom-order part of D27. `library_items.position` and `set_library_order` stay in the database, unused, until we're sure we won't want them back. The routine is still the `shelf` collection (D3, D20); the editor hides the name field unless an extra shelf is being made.
*Reversal:* restore DraggableShelf and the Custom order sort on Profile; title Home "My shelf" again.

## D31 · Rearranging the routine works like an iPhone home screen
Touch and hold any product on My routine (0.4 s): the shelf starts to jiggle, the phone gives a firm tap, and that product lifts so you can drag it at once. While it jiggles, any product drags at a touch, each shows a − that takes it out of the routine (it stays in Have; if it has a note on the glass, you're asked first, since the note goes), reminder tags step aside, and Done replaces the pencil. Leaving Home ends edit mode. Each move and removal saves the routine straight away. Screen readers get Move earlier, Move later and Remove from routine on every product.

## D32 · Home splits into Routine and Diary tabs; the tab bar marks the current tab
*12 Nov 2026*

Home had the routine shelf and your activity log on one long page, so the log got lost under the shelf. Home now has two tabs in its title, **Routine** and **Diary**. The tab you're on is black with a thick underline; the other is grey. Routine holds the shelf, what needs you and the Want · Have · Used up counts. Diary lists everything you did, newest first, under Today, Yesterday, This week and Earlier, with the product name in bold; it reads up to the last 100 events. The edit pencil and Done show on Routine only, and switching tabs ends edit mode. "Diary" is the working name; "History" was the alternative considered.

The tab bar keeps its white pill, but the current tab now sits in a black circle with a white icon (it was only a thicker line), and Home is drawn as a shelf instead of a house.

## D33 · Empty states show the empty shelf
*12 Nov 2026*

Empty screens used to describe the shelf ("They'll stand here on the glass") with a large title and a full-width button. Now they show it: dashed outlines where products will stand on the grey ledge, and a handwritten note with an arrow. Underneath, one quiet style everywhere: a 20 pt title, 15 pt grey text and a pill button that fits its label, worded "Find products" wherever the action is the same.

Home knows two cases. With nothing in Have: "Nothing on your shelf yet" and Find products. With products in Have but no routine: a peek at up to five of them, "Pick what you use every day" and Choose from Have. Home no longer fills an unarranged shelf with products in use (the old fallback), so what's on the shelf is always your choice. Profile has a message and a small empty shelf per tab; Used up has no button, and the sort and view controls hide while a tab is empty. Example products were considered and left out: on a private shelf they blur what is yours.

The Want · Have · Used up count boxes leave Home; Profile's tabs show the same counts.

## D34 · Add a product from a shop link
*12 Nov 2026*

When Search finds nothing (and under every result list), people can **Paste a link** from any shop or brand site, or **Add it yourself**. The link is read by the `product-from-link` Edge Function, never by the app: shops block apps, and the server can be locked down. It reads, best first, the schema.org Product data shops publish for search engines, Shopify's product JSON (every variant and barcode), then the share-preview tags and the page title. The reader is plain code in `supabase/functions/_shared/product-page.ts`, tested in the app's Jest suite on made-up pages.

Safety: signed-in callers only; 30 lookups an hour per person (`claim_link_lookup`); only http(s) on ports 80/443, no user:password, no local names; every host is resolved and refused if any address is private, loopback, link-local or similar, on every redirect (followed by hand, at most 4); an 8-second time limit and 3 MB size limit. The page is read and dropped, never stored.

Three outcomes: a product already in the catalogue (same barcode, or same brand and name) is offered first, so ratings stay together; otherwise the manual form opens filled in (brand, name, the shade or size in the link with the page's other options as chips, a guessed category, the shop's photo); missing parts are pointed out. Blocked or unreadable pages offer Add it yourself with the link kept.

The link is saved on the personal product (`source_url`), so the product page offers "Open the shop". The shop's photo is the shop's: it stays private to the person like any photo, is marked `image_from_shop`, and `submit_personal_product` leaves it out of catalogue submissions; replacing the photo clears the mark. No clipboard button for now: it needs a new native module, and the field's own Paste works.

## D35 · Sign in and sign up, redesigned; forgot password
*12 Nov 2026*

The signed-out screens show the shelf from the first moment: the small wordmark, a grey ledge of products with a handwritten note, then a 28 pt title like the Home tabs. Switching between Sign in and Sign up is one line pinned at the bottom.

**Forgot password?** sits under the password field. It emails a link (`resetPasswordForEmail`, redirect `beautyshelf://reset-password`) and always answers the same way, so it can't reveal who has an account. The link opens **Set a new password** (`app/reset-password.tsx`), outside both route groups because the link signs you in for that one change; it reads tokens from the fragment or a PKCE code (`domain/auth-link.ts`), and an expired link offers a new one.

Sign up drops **Confirm password** (show/hide and the phone's strong passwords cover it) and asks, optionally, **What should we call you?**. That name is kept in the account's private metadata: Profile shows it until you choose a public review name, and the review form starts with it filled in; it is public only once you post. **Check your email** gains Open Mail (iPhone), Resend the link (then a 60-second wait) and change the email. Sign in with Apple and Google wait for their own step (developer accounts, Supabase and a new build).

The hosted project's Auth settings must allow the redirect `beautyshelf://**` (local config already does).

## D36 · "Needs you" one at a time (option E) replaces the tags
*13 Nov 2026*

Home's reminders move from tags on the products (D29, option D) to one black card under the "What you use now" line: a small label (EXPIRES SOON, BUY AGAIN?, OPENED?), the reminder, its one-tap answer and Later, with "1 of 3" and dots when there are more. Answering saves straight away and the next reminder takes its place; Later hides it on this device until its situation changes, as before. After clearing the last one, "All caught up" shows until you leave Home; with nothing waiting, there is no card at all. Tapping the words opens the product. The shelf itself carries no tags, and used-up products to buy again are in the card instead of a line below the shelf. In edit mode the card steps aside for the editing hint.

Why: the tags were easy to overlook and the "opened?" tag looked like admin on the glass. One card is hard to miss and keeps the shelf calm. The cost is about 130 pt above the shelf while something is waiting.

## D37 · Archive a product, with an optional reason
*15 Nov 2026*

Not everything gets used up. A product can now be **archived**: expired, didn't suit me, gave it away, lent it, lost or broke it, or something else in your own words (a note of up to 140 characters). Used up stays its own tab, so it remains a true list of empties; Used up · Have · Want hold only what isn't archived, and the archive is a quiet list reached from Profile ("Archived · N").

- **How:** ⋯ → Archive on the product page, in one tap. The reason is optional: the archived page offers to add one, and to change it later. Nothing is deleted; Bring it back restores it, Buy it again moves it to Want.
- **Expired:** when a product in Have is past its date, the top of Yours becomes a black band with **Toss it** (archive as expired) and **Still using it** (hide it; Undo brings it back). The Needs you card offers the same two answers instead of "Mark used up", and they share one id, so answering in one place answers both.
- **Lent:** who has it, and an optional reminder after a month. The archived page and the Archived list offer **Got it back** (back to Have); the reminder card adds **They can keep it** (becomes Gave it away).
- **Effects:** archiving keeps status, rating, notes and history; it takes the product off the routine shelf (a database trigger), and archived products get no reminders except the lent one. The Diary records "Archived Serum C · expired", "Lent Cushion 21 to Ani" and "Brought back …". Search shows "Archived" next to a product you archived.

Data: `library_items.archived_at`, `archive_reason`, `archive_note`, `lent_to`, `remind_on`, with checks; events `archived` (reason in metadata) and `restored`.


## D38 · Products from a link stand as a drawing until the catalogue has a photo
*15 Nov 2026*

D34 put the shop's photo on the shelf, but shop photos are often lifestyle shots, cropped or on a coloured background, and we may not have the right to show them. Now a product added from a link stands on the shelf as the usual drawing, with **Photo coming soon** on its page ("· In review" while a suggestion waits). You can still add your own photo.

- **Suggest it for the catalogue** is ticked by default on the link form. It sends the brand, name, shade or size, category, the link, the barcode if the page had one, and the addresses of up to six photos on the page. Never notes, ratings or dates.
- **Admin** sees the link, the barcode and the page photos (for reference, not stored) and chooses the catalogue image: upload one, use a page photo (only with the brand's permission; the console fetches it, checks it is a JPEG, PNG or WebP up to 2 MB, and stores its own copy), or keep the drawing.
- **Approving** (or linking to an existing product) links the person's entry to the catalogue product, so its photo replaces the drawing everywhere, and records a `catalogued` event: the Diary says "X joined the catalogue" and Needs you shows it for two weeks with **See it**.

Data: `catalog_submissions.source_url`, `page_image_urls` (≤ 6), `barcode`; `submit_personal_product(…, p_page_image_urls, p_barcode)`; `admin_approve_submission(…, p_image_url)`; event `catalogued`. The edge function now returns `images` (up to six) instead of one photo.

## D39 · Offline: show what's saved, never pretend a save worked
*16 Nov 2026*

The brief asks for a cached library offline and honest writes. Done without new native modules, so it needs no new build.

- **A copy on the phone.** Each account's last successful reads (library, shelf, Diary, profile, product pages, ratings, submission status) are kept in AsyncStorage under that account and loaded before the screens show, so the app opens on them with no connection. Catalogue searches aren't kept. The copy is refreshed a second after reads succeed and when the app goes to the background, expires after 7 days, and is deleted on Log out and Delete account. Another account on the same phone never sees it.
- **Knowing it's offline.** A request that fails for network reasons switches the app to offline (React Query's `onlineManager`). Reads then pause on the saved copy instead of showing an error, and a check asks the server's health address every 8 seconds and when the app returns to the front; the first answer switches back and paused reads refresh. The tabs show a black pill above the tab bar, "Offline · showing what's saved"; a screen with nothing saved says "You're offline" instead of spinning.
- **Writes fail plainly.** Changes are never queued or replayed: offline, a save fails at once with "You appear to be offline. Nothing was saved", unsaved edits stay on screen with Save, and anything shown before the server confirmed it (a new order) is put back.
- **Staying signed in.** Offline with an expired access token, supabase-js returns no session though the sign-in is still saved; the app keeps using the saved one, so it doesn't fall back to Sign in, and refreshes it as soon as the server answers.

Not covered: editing while offline (would need a sync queue and conflict rules; out of MVP scope).

## D40 · One set of design tokens, used everywhere
*16 Nov 2026*

The app had drifted from its tokens: 20 hard-coded greys (73 uses, mostly the warmer greys of the v2 wireframe) and about 130 font sizes set by hand. `src/theme/tokens.ts` is now the single source, and the published Design System artifact documents it.

- **Colour:** a warm `stone` scale (50–500) from the wireframe replaces the cooler greys of D17; `tile`, `chip`, `rule`, `border`, `ledge`, `wash` and `bottle` name its roles. `inkSoft` becomes #626262 (the wireframe's value, 6.1:1), plus `inkHand` for handwriting, `onInkSoft` for text on the black cards and a `night` scale for ink-drawn things. Similar greys were merged (e.g. #EDEDEB, #F0F0EE → stone 150; #CFCFCC, #D4D4D1, #D9D9D6 → stone 300), so some lines shift by a shade.
- **Type:** `text` holds 20 styles with no colour (display, tab, title, heading, subheading, lead, section, strong, label, body, bodySm, strongSm, caption, name, small, smallStrong, kicker, hand, handSmall); `type` adds the default colour for AppText. 102 hand-written font settings now spread a `text` style; line heights were normalised to the style's, so some lines move by a point or two. The rest (about 20) are deliberate one-offs: 16 pt inputs so iOS doesn't zoom, the big average rating, the wordmark.
- **Guard:** a test fails if a screen or component writes a hex colour.
- **Design System artifact** "Beauty Shelf" on claude.ai documents the same tokens (plus `radius.card` 20 for the black cards), the brand book, the 32 icons and static previews of 13 components. Change values here first, then update it.

## D41 · Fill the routine from a Have tray
*16 Nov 2026*

Filling the routine meant leaving Home for the shelf editor's list. Now, in the routine's edit mode (the pencil, a long press on a product, or "Choose from Have" on an empty routine), a tray slides up from the bottom with everything in Have that isn't on the routine, with category chips when there's more than one kind.

- **Tap** a product: it goes into the next spot. **Touch and hold, then drag up**: it goes where you let go on the shelf (`DraggableShelf` exposes a drop target that finds the nearest spot). Letting go over the tray cancels.
- The floating tab bar hides while the tray is open; Done closes both. Leaving Home ends edit mode.
- The first product creates the routine. At 18 the tray says so instead of adding. Saves queue one at a time so quick taps never conflict; the shelf shows the new order straight away.
- Notes on the glass are still written in the shelf editor, now reached by "Notes" in edit mode.

Chosen over a right-edge rail and three dress-up styles (vanity drawer, pick by step, cupboard); see the wireframe rows from 16 Nov. One-ledge-at-a-time and the quick sort are not built.

## D42 · A product can be in several places, shown as stickers
*16 Nov 2026*

The Used up · Have · Want switch could hold one place, but people finish a product, buy it again and want another. The product page now shows where it is as stickers on its photo — **HAVE**, **ON YOUR LIST**, **USED UP ×2** — and **Where is it?** opens a sheet to change them.

- **Have** (a switch): where it is now, as before. Turning it off marks it used up today; turning it on means you have one again.
- **On your list** (a switch): you want to buy it (again). A product in Want is always on your list; for one you have or used up, it's the new `on_list` flag. Buying it again clears it.
- **Used up** (a count, not a switch): how many times you've used it up, with the last date. Kept by the database (`times_used_up`, backfilled from the history), never written by the app. Using it up stays something you do.
- **Archived**: one grey sticker with the reason replaces the others; archiving stays ⋯ → Archive, with the expired band and Needs you as before (D37).
- **Profile** lists a product on every tab it's in, and the line under it says where else it is ("On your list · you have one now", "Used up 2 times · you have one now", "Used up 3 Nov · ×2").
- **Needs you**: "Buy it again?" → Add to Want now puts it on your list and leaves it in Used up.
- **Diary**: "Put Cloud Cream on your list" / "Took Cloud Cream off your list".

Also, for products from a link: the line under the name names the shop ("150 ml · Skincare · from glowmart.com ↗") instead of "Added manually", "Open the shop" left the buy-again card, and a **Photo coming soon** card (with "· In review" while suggested) offers **Take my own photo instead**. The Catalogue section stays quiet while the suggestion waits.

Data: `library_items.on_list`, `library_items.times_used_up` (with a before-trigger), events `listed` and `unlisted`.

## D43 · A real catalogue from Open Beauty Facts, with credit
*16 Nov 2026*

The seed catalogue had real product names but no usable photos (D11, D16). The hosted catalogue now comes from **Open Beauty Facts**, an open database of cosmetics: its data is ODbL and its photos CC BY-SA, so they can be used with credit and under the same licence. Retailer and brand photos stay out: they're copyrighted.

- **Import:** the `import-catalogue` Edge Function takes brands (most-scanned products first) or barcodes, and for each product with a name, barcode and front photo creates the brand, the product and a default variant (size or shade, barcode), and copies the full-size front photo into `catalog-images` (never hot-linked). Products already in the catalogue by barcode are skipped. It may be called by an admin, or with a short-lived key from `import_tokens` (stored hashed, deleted after use). Open Beauty Facts' rate limit is respected (one search every 6.5 s).
- **Curation:** most-scanned picks are noisy (mis-tagged brands, names in French or German, nail polish as skincare), so the first catalogue was picked by hand: 59 well-known products from 22 brands, imported by barcode, then names, brands, categories and shades tidied to the brands' own English names. Fragrance is missing: Open Beauty Facts has almost none.
- **Credit:** `products.image_credit` ("Photo: Open Beauty Facts contributors · CC BY-SA") and `products.source_url` (the product's Open Beauty Facts page) show under the title on the product pages, with a **Source** link. Your own photo needs no credit.
- **Weak photos:** `products.image_needs_review` flags photos that are small or not upright (17 of 59, mostly makeup). Replace them through the admin console with your own photos, or keep them.
- **Local development** starts with an empty catalogue since D64; the database tests load `supabase/tests/fixtures/catalog.sql`. The import runs against any project with the function deployed.

## D44 · Choosing a product's photo in the admin, and where to buy
*17 Nov 2026*

Some imported photos aren't good enough, and people want to know where to buy a product.

- **Photo:** the admin product page has **Choose another photo**. It lists every Open Beauty Facts photo for the product's barcodes (the tidied front photo first, then everything people uploaded, newest first), and can read the product photos from any shop or brand page you paste (through the same `product-from-link` Edge Function as the app's "Add from a link"). Or upload one. We always store our own copy in `catalog-images`.
- **Credit follows the photo:** `admin_set_product_image` sets the photo and its credit together and clears the weak-photo flag. An Open Beauty Facts photo keeps "Photo: Open Beauty Facts contributors · CC BY-SA"; an upload or a shop photo has none. A shop photo needs the "the brand or shop allows us" tick, as in D38. Removing the photo removes the credit.
- **Where to buy:** a product can have several shop links (`product_links`: shop name, https link, order). Admins add, edit, reorder and remove them; everyone signed in reads them. No prices or stock: links can't promise either.
- **On the product page (option Q from the canvas, 17 Nov):** the shops sit on the photo's right edge as a small stack of initials with "BUY" beside it. The stack is the button: tapping it fans the shops into a column with their names (↗), over a light wash on the photo; tapping a shop opens its page, tapping the photo folds them back. Up to three circles show in the stack; the rest appear when it fans out, and the column scrolls if it's taller than the photo. Screen readers get "Where to buy: 4 shops", then a link per shop. Less motion turns the fan into a cut. Nothing shows until a product has a link. Same on the add page.

*Reversal:* drop `product_links` and the three link functions; photos keep working as before.

## D45 · One shelf look: Home's routine stands on glass like Profile
*18 Nov 2026*

Home's routine had its own look (a grey plank, notes written under it) so it wouldn't be confused with Profile's shelves (D30). In use, two looks for the same object felt inconsistent, and the words already tell them apart ("What you use now · 14 of 18" vs Want · Have · Used up). Now every shelf is drawn the same way: products on the glass edge with its reflection, each note handwritten above its product with an arrow pointing down. Empty shelves (Home, Profile, the sign-in screens) stand on the same glass. Dragging, the Have tray and notes belonging to the placement (D17) are unchanged.

Cost: a ledge with notes is about 78 pt taller, so a full routine of three ledges with notes needs a little more scrolling.

*Reversal:* bring back `ShelfLedge`'s `routine` look (git history) and pass it from `DraggableShelf`.

## D46 · Needs you: the product's picture, two short lines
*18 Nov 2026*

With real catalogue names ("La Roche-Posay Cicaplast Baume B5+ Ultra-Repairing Soothing Balm expires in 3 weeks") the Needs you card grew to six lines. Chosen on the canvas (PicBadge): the card keeps its place, one-at-a-time behaviour, buttons and Later, but shows

- the **product's picture** on a small white tile (its photo, else the drawn bottle for its category), with the **reminder's icon as a black badge** on the corner, so you see which product and what kind of reminder before reading;
- a **headline in two or three words**: "3 weeks left", "Past its date", "Opened yet?", "Used up. Buy again?", "Still with Ana", "Now in the catalogue";
- the product's **short name** on one line (`shortName` in `domain/attention.ts`: no brackets, nothing after a dash, no lower-case "for…/with…" add-ons, no SPF figures; cut off with … if still too long).

The kicker ("EXPIRES SOON") is gone: the badge and headline say it. The full sentence (`title`, `body`) stays for screen readers. The card is always about three lines high.

## D47 · Product page: Yours | Reviews tabs, details as quiet rows
*19 Nov 2026*

The product page had grown to eight blocks: photo, title, a credit line, Yours with its own header and link, a note with "Edit note", the Opened card, the Buy again card, Your rating, then From everyone. Chosen on the canvas (TidyTabs, on top of TidyAfter):

- **Two tabs under the title, Yours | Reviews · 38**, for catalogue products. Only one half of the page shows at a time; the tab stays put after a save. Products added manually have no reviews, so they have no tabs.
- **Yours** is the note (tap it to edit; no "Edit note" link), then one list of quiet rows: Used up (when used up), Opened ›, Best before (with the time left), Buy again? ›, and Your rating › for products added manually. A row's editor opens right under it; the cards, the progress bar and the inline chips are gone. It ends with "Only you see this tab."
- **Reviews** is the summary (average and bars), your public rating ("Rate and review"), then the newest reviews and "See all".
- **The photo credit is an ⓘ on the photo**; tap it for the credit and the Source link. The licence still gets its credit wherever the photo is shown large.
- **The stickers open "Where is it?"**, so the link next to the "Yours" heading goes, and so does the heading.

Kept as they were: the one-line meta (shade · category · ★ rating), the shop stack on the photo, ⋯ → Archive, the expired band, the archived panel, Suggest for the catalogue, and the save bar.

## D48 · Diary: pictures, a few words, and same-day actions folded
*20 Nov 2026*

With real catalogue names every Diary row was a two-line sentence ("Added **Purito Seoul Mighty Bamboo Panthenol Cream** to Have · 9:05"). Chosen on the canvas (Diary3Grouped):

- Each row is the **product's picture** on a small white tile (its photo, else the drawn bottle) with **what happened as a black badge**, like the Needs you card (D46).
- Next to it, **a few grey words** for what happened (`eventVerb`: "Opened", "Added to Have", "Now in Have", "Lent to Ana", "Archived · expired") over the **short name** in bold on one line (`shortName`, D46).
- **The same thing done to several products on the same day folds into one row**: overlapping pictures, "Added to Have · 3 products"; tap it to open the products underneath, each opening its page (`foldRows`).
- **Times only under Today.** Yesterday's header already says the day; This week keeps the weekday and Earlier the date, since their headers don't.

Screen readers still hear the full sentence with the full name.

## D49 · Add it yourself asks for "Yours" up front
*20 Nov 2026*

Adding a product yourself used to stop at brand, name, category, status and a note; everything else (opening date, how long it lasts, whether you'd buy it again, a rating, a place on the routine shelf) had to be set on the product page afterwards. Chosen on the canvas (AddHave / AddUsedUp / AddWant), the form now has two parts:

- **The product**: photo, brand, name, shade or size, category, and a new **Link (optional)**, saved as the product's link and opened from its page. "sephora.com/…" gets https:// in front (`productLinkSchema`).
- **Yours** (only you see this): the Used up · Have · Want switch, then what fits it:
  - **Have**: Opened? Not yet / Today / Pick a date; once opened, Lasts after opening with the best-before date; and **Put it on my routine shelf** (on by default; off with a note when the shelf already holds 18).
  - **Used up**: Used it up Today / Last week / Pick a date; Would you buy it again?; your rating (private, as for every product added manually).
  - **Want**: nothing extra.

The product is created first, as before; the answers are then applied to the new entry with its version, and the shelf is saved with the product at the end (`useAddManually`, `extrasPatch`). If one of those follow-ups fails, the product is still added and its page says "Some details didn't save — add them below." Only the answers for the chosen place count, so switching from Used up to Have drops the rating. No database change.

*Updated 20 Nov: built to match the wireframe exactly.* The title sits left, next to Back (`TopBar titleAlign="left"`); your photo stands on a small white card (`PhotoField framed`); the link's hint sits under its label and the link now **shows under Where to buy** on the product page (`ShopStack own=`), as a single shop; Opened? starts on Today with 12 months picked; Lasts after opening offers 6, 12 or 24 months; Buy again reads Yes · Maybe · No, and **Yes or Maybe puts it on your list** (`on_list`, as Buy it again does, D42); Want says "It goes on your list. When you buy it, switch it to Have on its page." (the wireframe's "I bought it" button doesn't exist).


## D50 · When it expires: one light jar with a wheel, and the date on the pack
*20 Nov 2026*

The open-jar chips (D49) were heavy and still didn't cover products that print a date instead. Chosen on the canvas (JarV4, after C + B): under **When does it expire?** ("Fill in either, or both. We use the earlier one."), two quiet rows that open in place, on Add it yourself and on the product page:

- **After opening**: one light open-jar symbol with the months written on it, beside a short wheel of 3, 6, 9, 12, 18, 24 and 36 months; the number in the jar follows the wheel. "Another number" swaps the wheel for a field (1–60). Until you choose, it starts on what packs like this usually say (`usualLasts`: creams and skincare 12M, mascara and liner 6M, lip products 18M, perfume 36M), labelled "Usual for creams"; when we can't tell, it says Add.
- **Date on the pack**: month and year wheels ("Often after 'EXP' or an hourglass"), stored as that month's last day in a new private column, `library_items.pack_expires_on`.

**Best before** is the earlier of opened + months and the pack date (`expiresOn(opened, months, pack)`), so the pack date counts even before a product is opened; reminders, the expired band and Profile's Expiring sort all use it. How long it lasts and the pack date are saved for Have even before it's opened. The open-jar chips (`LastsChoice`) are gone; `JarMark` stays for the small symbol in the row.

## D51 · Category as one scrolling row of icon chips
*21 Nov 2026*

On Add it yourself the seven category chips wrapped onto two rows. Chosen on the canvas (Cat6Scroll, over guessing, a single row, shelf shapes, icon tiles, a four-way switch and emoji): one row that scrolls sideways to the screen's edge, each chip with a small line icon in front of its word (lipstick, bottle, comb, pump, perfume, brush, three dots). `Chips` options can now carry an `icon`; the icons are `CATEGORY_ICON` in `components/icons.tsx`. Search, the Have tray and Archived keep their plain chips.

## D52 · Add it yourself: titled groups, placeholders instead of labels
*21 Nov 2026*

The form was a long list of labels over boxes. Fields are now grouped under short titles (17 pt semibold): **Details** (Brand, Product name, Shade or size), **Category**, **Where you found it** (the link), **Add to**, **Note**. Inside a group, text fields carry their name as the placeholder instead of a label above the box ("Brand", "Shade or size (optional)", "Opened on (YYYY-MM-DD)"); screen readers still hear the name (`hideLabel`). Choice groups that aren't text fields (Opened?, Expiry, Used it up, Buy again, Your rating) keep their small labels. Hints and errors still appear under the field.

Trade-off: once something is typed, the placeholder is gone, so the group titles and the order of the fields have to say what each box is.

## D53 · Floating labels on every text field
*21 Nov 2026*

D52's placeholders vanished once you typed, so a filled box no longer said what it was. Mocked on the canvas (AddHave, AddUsedUp, AddWant) and chosen: the field's name sits inside the empty box like a placeholder, then moves up onto the top border (12 pt, on a white notch) while the field is focused or filled; it turns ink while focused and red on an error. A field's real `placeholder` is now only a format hint ("YYYY-MM-DD", "https://") and shows once the label has moved up. This is the standard `TextField`, so every form in the app works this way; `hideLabel` stays for fields that need no visible name (the Add from a link box). The move takes 160 ms and jumps when Reduce Motion is on. Fields get 8 pt above them so a raised label never touches what's above; groups on Add it yourself space their fields 12 pt apart.

## D54 · Add it yourself: "Adding something [I have it ▾]" at the top
*21 Nov 2026*

Where a new product goes (Have, Want or Used up) moved from the Used up · Have · Want switch under Yours to a sentence at the top of the page: "Adding something" on the left and a black pill on the right, "I have it ▾". The pill opens a small dropdown under it, aligned to its right edge: I have it / I want it / I used it up, each with where it goes ("It goes in Have") and a tick on the current one. The questions under Yours still follow the choice. Chosen on the canvas (StatusTopSentence) over a Pinterest-style save sheet, board covers, a split button, a header dropdown, shelves, answer cards, Home's tabs and a switch on the photo. The intro line ("For anything that isn't in the catalogue…") gave way to it; "Only you see this" stays under Yours. Component: `components/status-picker.tsx` (a transparent Modal placed under the pill, so it works inside the scrolling page on Android too).

## D55 · Add it yourself, shorter (canvas SlimOnePage)
*21 Nov 2026*

The page was about 2½ screens. Now about one and a bit:
- **Photo beside the name.** A small photo tile (`PhotoThumb`) next to Brand and Product name; its camera button opens Choose photo · Take photo · Remove (on the web it goes straight to choosing a file). The big photo card and its three links are gone from this page.
- **Category as one chip**, guessed from the name as you type ("Guessed from the name") until you pick one; tapping it shows the full row of icon chips (D51). From a link, the shop's category is kept.
- **Yours as lines with answers.** Have: Opened · Today, After opening · 12 months, Date on the pack · Add, Routine shelf (switch), then Best before. Used up: Used up · Today, Buy again, Your rating. Each line opens in place (`ExpiryRow`); a date error reopens its line.
- **Shade, link and note behind "+" chips**; tapping one shows its field. From a link, shade shows when the page had one.
- **No headings** ("The product", "Details", "Yours", group titles): the sentence at the top (D54) and the floating labels (D53) say what each part is. The catalogue suggestion (links only) is one checkbox line; its explanation is read by screen readers.

## D56 · Products you add go to review by default, and show where they stand
*21 Nov 2026*

"Suggest it for the catalogue" was a checkbox only on products from a link, and it wasn't clear what it did. Now every product added yourself (typed in or from a link) is sent for review unless you switch it off. At the bottom of Add it yourself, a switch reads **Share with everyone** ("We check it first, then others can find and rate it. Your notes and rating stay private."). Screen readers also hear exactly what the reviewer sees: brand, name, shade or size, category, photo and your email.

The product page shows a small pill under the title of anything you added yourself: **Only you** (not sent) · **In review** · **In the catalogue** · **Not added** (red dot; the Catalogue section further down gives the reviewer's reason and Suggest again). It uses the existing `catalog_submissions` statuses; no schema change. `suggestFromLink` became `suggestNew`; the 20-pending limit still applies, and a failed send never undoes the add. Approving still happens in the admin console.

## D57 · Used up is now Empties: Have · Want · Empties
*21 Nov 2026*

The finished collection is called **Empties**, the beauty community's own word for products you've finished, and it pairs with an empty-jar icon. It's one word, so it no longer wraps in small spaces like "Used up" did. Have and Want stay. Where the app names the collection, it now says Empties: Profile's tabs and empty state ("No empties yet"), the product page switch, "Where is it?", the Add it yourself dropdown ("I finished it · It goes in Empties"), the diary ("Moved to Empties") and the buy-again card. Words for the action stay as they were: "Used up on" (the date), "Mark used up", "Used up 3 Nov". "Already in your library as Have" became "Already in Have." The database value (`finished`) is unchanged.

## D58 · Icons for Have · Want · Empties
*21 Nov 2026*

Chosen on the canvas (IconsMixTick, set L): **Have** is a tick in a circle, **Want** is a shopping cart with a heart in it, **Empties** is an empty jar with its lid off (the same jar family as the expiry symbol). Other options were bottle levels, jars, everyday symbols, places, rings, a tube, a lipstick, a drop, bags, a shelf, several "empty" jars and trash bags; a trash bag was set aside because finishing a product should feel like a small win, not like throwing it away. `STATUS_ICON` in `components/icons.tsx` maps each status to its icon. They appear on Profile's tabs, the Add to chips, the "I have it ▾" pill and its dropdown, the "Where is it?" sheet, the stickers on the product photo (HAVE, ON YOUR LIST, USED UP) and the diary's used-up entries. Icons always sit beside the word, never alone.

## D59 · "On your list" is now "Want"
*21 Nov 2026*

"On your list" didn't say it was the Want collection. Everywhere a person reads it, it now says Want: the sticker on the product photo is **WANT** (with the cart icon), the "Where is it?" switch is **Want** ("Turn on to buy it again."), Profile's lines say "In Want · you have one now", the diary says "Added Rose Balm to Want" / "Took … out of Want", and Add it yourself says "It goes in Want". Code names (`onList`, `onYourList`, `listed`) are unchanged.

## D60 · The Diary moves to Profile, behind a clock button
*21 Nov 2026*

Home is only your routine now: its Routine · Diary tabs are gone and "Routine" is the page's title. The Diary is its own screen (`app/diary.tsx`), opened from a round clock button next to Settings on Profile (canvas ProfDiaryButton). It keeps the list as built in D48 (pictures, folded rows), not the photo grid that was mocked. The button shows a small black dot while something happened since you last opened the Diary; opening it clears the dot. When you last looked is remembered on this device (`lib/diary-seen.ts`), and `hasNewSince` in `domain/events.ts` decides the dot. Other placements mocked: a Library | Diary switch, a Recent strip above the tabs, and a month line under your name.

## D61 · One menu on Profile: Diary · Archived · Settings
*21 Nov 2026*

Profile's header has one round menu button (☰) instead of the clock and the settings sliders (canvas ProfMenu). It opens a sheet (`components/profile-menu.tsx`) with three rows: **Diary** ("Everything you did, newest first", with an "N new" pill since you last opened it, or "New" if you never have), **Archived** (how many products), **Settings**. The dot from D60 moved onto the menu button. The "Archived · N" link at the bottom of Profile's list is gone; Archived lives in the menu.

## D62 · Bottom sheets: the background fades, only the sheet slides
*21 Nov 2026*

The menu from D61 (and "Where is it?") used a sliding Modal, which slid the dim background up together with the sheet, so the whole screen seemed to move. A shared `Sheet` (`components/sheet.tsx`) now fades the background in while only the white sheet slides up (280 ms, easing out), and on closing both go together (200 ms) before the next page opens, so a menu row doesn't open a page under a half-closed sheet. With Reduce Motion it appears and goes at once. The Profile menu and "Where is it?" use it.

## D63 · Your own photo is a Polaroid; after approval, the catalogue photo unless you keep it
*21 Nov 2026*

Chosen on the canvas (PlaceholderMore, option 2) over tinted drawings, a sticker, duotone, a silhouette, a sketch, a dotted outline, a monogram and a shelf tag. When the photo shown is your own, it stands as a small Polaroid: a white frame, your photo, the product's name handwritten underneath (the notes font) when there's room, tilted a little by name. It says "this is yours" and lets any snap sit next to catalogue packshots. `Bottle` takes `own`; `Polaroid` is in `components/shelf.tsx`; entries carry `ownPhoto`.

Which photo shows (`shownOwnPhotoPath` in `data/library.ts`): a product you added yourself shows your Polaroid until it's approved; once the catalogue has its photo, that photo shows, unless you chose to keep your Polaroid (new `library_items.keep_own_photo`, migration `20261123000000_keep_own_photo`, applied to hosted). An approval without a catalogue photo keeps yours. A photo you set on a catalogue product always shows, since you picked it over the catalogue's. The product page of an approved product you added says "Catalogue photo · Use my Polaroid" or "Your Polaroid · Use the catalogue photo". Products without your photo keep the drawn stand-in.

## D64 · Empty local catalogue; test products moved to a fixture
Hosted was cleared of catalogue products, so the local seed is now empty too and `supabase db reset` leaves no products. The old sample products, the Open Beauty Facts products and their shop links moved unchanged to `supabase/tests/fixtures/catalog.sql`, which `scripts/db-test.sh` loads (on the local stack only when `products` is empty). `npm run demo:user` creates the account with an empty library.
*Reversal:* point `[db.seed] sql_paths` at the fixture again.

## D65 · Profile's empty tabs: the tab's icon, big
*22 Nov 2026*

The small dashed shelf on an empty Empties, Have or Want tab is replaced by the tab's own icon (empty jar, tick, cart with a heart; D58) large in a soft round tile, then a centred title, one line and one button (canvas EmptyIcon, chosen over faded products, ways to add, a handwritten note, how-it-works steps and suggestions from other tabs; suggestions are kept in mind for later). Have: "Add a product" and Want: "Find products" both open the Search tab, not the separate Add product sheet (a copy of the same search). Empties has no button: finishing a product is what fills it.

## D65 · Reading the pack from your photo
*22 Nov 2026*

Adding a photo on Add it yourself (typed in or from a link) now reads the pack and fills in what's still empty: brand, product name, shade or size (the Shade field appears), and the category unless you picked one. Anything you or the link already filled in is never overwritten, and everything stays editable. While it reads, "Reading the pack…" shows under the photo; then "Filled in from your photo. Check it and change anything that's off."

How: the app sends a 1024 px JPEG to the `read-pack` Edge Function, which asks the Anthropic API (model `claude-haiku-5-5`, override with `READ_PACK_MODEL`) to read the printed text and answer with JSON, then keeps only short strings and a known category. The photo isn't stored by this. Signed-in only, 30 reads a day each (`claim_pack_read`, migration `20261124000000_pack_reads`, applied to hosted). It needs the `ANTHROPIC_API_KEY` secret in Supabase; without it the function answers `not_configured` and the form just stays as it is. Search by photo (canvas Photo*) will use the same function.

## D66 · From a link, the shop's photo is your Polaroid until the catalogue has one
*22 Nov 2026*

Changes D38. Your call: when you add a product from a link, the shop's first photo is loaded into the form as your photo, saved in your private photos (only you see it), and stands as a Polaroid like any photo of yours (D63). Under it: "The shop's photo, only for you. It stands as a Polaroid until the catalogue has its own photo." You can replace or remove it. When an admin approves the product with a catalogue photo, that photo takes over everywhere, and you can switch back to the Polaroid. The page's photo addresses still go to the reviewer as references; shop photos are never put in the shared catalogue without a person choosing and confirming the right to use them. If the shop's photo can't be loaded, the form says "No photo yet" and the drawn stand-in shows.

## D67 · Picking a date: "About when?" stops, with an exact date behind them
*22 Nov 2026*

Typing YYYY-MM-DD is gone. Opened and Used up (on Add it yourself and on the product page) open a row of stops: Today · 3 days · 1 wk · 2 wk · 1 mo · 2 mo · 3 mo · 6 mo, with the question "About when did you open it?" / "…finish it?". One tap sets the date; a date between stops fills the line up to where it falls. "Exact date" opens a small month calendar in the same place (Monday first, today ringed, no future days, back through earlier months); "Back to 'about when'" closes it. "Not opened yet" clears an opening date. The line's value reads Today, Yesterday or "9 Nov 2026". Chosen on the canvas (Date5About) over quick chips, a calendar alone, a day strip, wheels and the phone's own picker. `components/when-picker.tsx`; date maths in `domain/dates.ts` (tested).

## D68 · Guessing the category: strongest text first, ignore what's left out
*25 Nov 2026*

`guessCategory()` (`supabase/functions/_shared/product-page.ts`) stays a word list, with no AI model. A dedicated decision model (OpenAI's Decisions API, TypeSafe's Jev) was considered and not used: there are seven coarse categories, only a few products to sort, a person confirms every guess, and the photo path already gets a category from `read-pack` (D65). Changes:
- The texts it's given are tried one at a time, strongest first (shop category or Shopify type → name → description; for Open Beauty Facts, the most specific category tag first, then the name). The first text that names a category decides, so a word in a description can't outvote the name.
- "Fragrance-free", "paraben-free", "without perfume" and the like are removed before matching ("Fragrance-free moisturiser" was fragrance).
- Order: fragrance → tools → eye and brow makeup → body → haircare → other makeup → skincare, so "Curl" mascaras and lash conditioners are makeup, a lash curler is a tool, body powder and shower gel are body. Words may be plural, so the Open Beauty Facts tags are no longer made singular.
*Reversal:* restore the previous `CATEGORY_WORDS` and the joined-text call from git.

## D69 · A + on Profile, search by photo, and "Is it this one?" before adding
*25 Nov 2026*

- **+ on Profile.** A round black + sits in the bottom-right corner of Profile, above the centred tab bar (canvas AddFabCorner, chosen over a + in the header or in the tab bar). It opens one sheet: Take a photo · Paste a link · Add it yourself. `components/add-sheet.tsx`.
- **Search by photo.** The camera in Search's bar (and Take a photo) opens `add/photo.tsx`: the camera opens at once (or choose a photo), we read the pack (`read-pack`, D65), then show what's already in your library and what's in the catalogue. Tap one to open it or add it; "Add it yourself" opens the form filled in with what we read and your photo. Searching the web for a match isn't built: there's no web search behind the app yet, and the photo is enough to add it yourself.
- **Duplicates.** Add it yourself checks before saving, and after it fills in from a photo, whether the brand and name match something in your library ("You have this in Have" → Open it / Add another one) or in the catalogue ("Is it this one?" → Add this one / No, add mine). Brands match without case, accents, punctuation or spaces; names match exactly or when one contains the other (at least 6 letters). Once you choose your own for a brand and name, it isn't asked again. `domain/duplicates.ts` (tested), `data/find-existing.ts`, `components/existing-sheet.tsx`. Links already offered the catalogue match (D34); catalogue products never land in a library twice (`add_variant_to_library`).

## D71 · Turning Have off asks why; "Not used up?" takes a product out of Empties
*26 Nov 2026*

Turning Have off on "Where is it?" always meant "used it up", so a product added to Have by mistake landed in Empties when you moved it to Want. Now it asks "Not in Have any more?": **I used it up** puts it in Empties as before; **I never had it** moves it to Want if it's on your list, else asks Move to Want or Delete it. A product that's in Empties now shows **Not used up?** beside the Empties line: Back to Have or Move to Want. The app sends the new status with `finished_at` cleared; the database (`20261201000000_not_used_up.sql`) takes one off `times_used_up` and removes the latest Used up line from the history for that change only. Buying it again (Have on, keeping the date) is unchanged. Applied to hosted.

## D72 · The routine only holds products in Have
*26 Nov 2026*

Home's routine is what you use now, picked from Have. A product that leaves Have (moved to Want because you never had it, or used up) used to stay on the routine. Now the database takes it off when its status leaves Have (`20261202000000_routine_is_have.sql`, like archiving in D37; other collections keep it), and Home only draws products that are in Have. The migration also clears routine spots already held by products that aren't in Have. Applied to hosted.

## D73 · Notes on the glass are written on Home, from a pill above each product
*30 Nov 2026*

In edit mode every product on the routine shows its note on one straight row above it, in a dashed pill: "+ note" when empty, the words and a ✎ when written (canvas NotesC1a, chosen over a Notes button, a Notes mode, paper tags and writing straight on the glass). A tap opens a small sheet, "Note on the glass", written in the handwriting it will have (40 characters), with Save note and Remove note; the sheet rides above the keyboard. Outside edit mode the notes stay handwriting, tilted, as before. The Notes link and the trip to Edit routine are gone from Home; Edit routine (`app/shelf.tsx`) is no longer linked from anywhere. `components/shelf.tsx` (`onNotePress`), `components/note-sheet.tsx`, `components/sheet.tsx` (keyboard).

## D74 · Search inside a category from the bar; results load 20 at a time
*30 Nov 2026*

A category chosen from Browse, or from the chips over the results, becomes a black tag in the search bar ("Skincare ×") with "Search in skincare" as the hint: you can see you're inside it, type to narrow it, and leave it with one tap (canvas SearchBrowseTag, chosen over a page of its own, chips with counts, and a "Skincare · 12 for 'cream'" line). The chip row hides while a category is chosen. Results come 20 at a time (`useCatalogSearchPages`, an infinite query on `search_catalog`'s offset) in a `FlatList` that draws only the rows on screen and loads the next page near the end ("Loading more…"); Can't find it? shows once the last page is in. The heading's count comes from `count_catalog` (`20261203000000_count_catalog.sql`, same match as the search, applied to hosted). Next, if the catalogue grows a lot: results grouped by category, a few each, with See all.

## D75 · One way to add: a photo finds it, or a new product is filled in
*30 Nov 2026*

Search by photo and Add it yourself both started with a photo, read it and looked for duplicates, so they read as the same thing in two places. Now: the + sheet reads **Take a photo · Paste a link · Type it in**; the photo screen is "Add with a photo" (also the camera in Search), its results ask **"Is it one of these?"** (Already yours · In the catalogue) with **None of these · add it as new**; and the form is **New product** wherever it opens, with "Not in Beauty Shelf yet. We filled this in from your photo" when it comes from a photo. "Add it yourself" is now **Type it in** (no photo needed; a photo added there still fills the fields and the duplicate check still runs on save). Nothing about reading or matching changed. Canvas: "One way to add" (FlowPlus … FlowForm).

## D76 · Shade and size are two fields
*30 Nov 2026*

A product can come in several shades and several sizes (foundation 120 in 30 ml and 15 ml), so New product asks for them separately: **+ Shade** ("Ruby Woo, 120, Light") and **+ Size** ("50 ml, 30 g"). Text that mixes them — a shop page's option, a pack read from a photo — is split by `splitVariant` (`domain/variant.ts`, tested): a number with a unit (ml, g, oz, fl oz…) is the size, the rest the shade. `personal_products` gains `shade_name` and `size_label` (`20261204000000_shade_and_size.sql`, applied to hosted); `variant_label` stays as the two read together ("120 · 30 ml"), kept in step by a trigger, so everything that shows it is unchanged. Existing entries were split the same way (a size alone became the size, anything else the shade). The catalogue's variants already kept shade and size apart; its picker still shows one list for now.

The admin console asks for them separately too (Shade, Size, each optional) when editing, adding or reviewing: `admin_save_variant` and `admin_approve_submission` take `p_shade_name` and `p_size_label`, and set the label as the two together (`20261205000000_admin_shade_and_size.sql`, applied to hosted). The old label-and-kind path still works.

## D77 · A pack with no name: guess what it looks like, and ask
*30 Nov 2026*

Some packs print only the brand (a Dior Addict lipstick has just "Dior" on the case), so reading the print can't name them. The reader now also says what the pack *looks like* — `looks_like: { brand, name, sure }`, from the model's own knowledge of packaging, kept apart from the printed fields — and `read-pack` returns it as `guess` only when no name is printed and the model is fairly sure (high or medium). Add with a photo asks **"Is it Dior Addict Lipstick?"** before anything else (canvas Ideas, "When the pack has no name on it"): Yes searches the catalogue for it, and if it isn't there, New product opens with it filled in; No, or no guess, shows the brand's products in the category it saw ("DIOR MAKEUP IN THE CATALOGUE", `searchBrandFor`), instead of a loose search on the brand. The guess is never filled in without asking, since the model can be confidently wrong and doesn't know packs newer than itself or very small brands. When the first model (Haiku) finds no name and has no guess, a stronger one (`READ_PACK_FALLBACK_MODEL`, default Sonnet, `off` to turn off) looks once more; that costs more per photo but only happens for the hard ones, and both count as one of the 30 reads a day. Shades aren't listed for now: the shade stays empty or typed in. No product photo is fetched from the web: their own photo is the picture (D66).

## D78 · Show one kind on the routine: small caps with a pen circle
*1 Dec 2026*

With makeup, skincare, hair and body on one shelf, Home can show one kind at a time. After many options on the canvas (Ideas: chips, label tape, paper tags, drawers, photo chips, words), the pick was 3a+ tried on a tappable prototype: the kinds in small caps in Geist (light, 13 pt, spaced), thin black, and a hand-drawn pen circle that draws itself round the picked one in 450 ms (it just appears with Reduce Motion). `KindFilter` (`components/kind-filter.tsx`) shows ALL plus only the kinds on your shelf, in the app's category order, and only when there are two or more. Picking a kind keeps your order and closes the gaps (LayoutAnimation); picking it again, or All, brings the whole shelf back. The count follows ("Makeup · 3 of 8"). It is never remembered: Home opens on All and leaving it forgets the pick, so a filtered shelf never looks like products went missing. Rearranging always happens on the whole shelf: edit mode hides the row and shows All, and on a filtered shelf a long press opens edit mode without picking the product up (`DraggableShelf holdToDrag`), since its place among the hidden ones isn't on screen. VoiceOver reads the kinds as tabs with their normal names. Small caps are a deliberate exception to sentence case, kept to this row. Geist Light (300) is loaded for it.

## D79 · A product you don't have yet: the same page, no tabs, two buttons
*1 Dec 2026*

A product from Search opened a different-looking page (large rounded photo, Add to chips, note, Add to library) from the one for your own products, and once Have was preselected it looked like you had it. Now `add/[productId]` uses the product page's own top (edge-to-edge photo, back button, shops, credit, brand, name, category · rating) but shows no Yours | Reviews tabs, since nothing is yours yet ("Yours" on a product you don't have was confusing). Below the title: the shade or size, then everyone's reviews, then a small "Used it up already?" (Empties). **I have it · I want it** stay at the bottom while you read (canvas Ideas "Adding a product you don't have", D2; the Have · Want · Empties row, A–C, were turned down). The note field went: notes are written on the product's page. Adding opens the product's page, where the sticker is on and the tabs appear, with "Added to Want" and **Undo** (removes it again) until you change something; the same Undo now follows New product.

## D80 · Sign in and sign up: big wordmark and one note, no shelves
*1 Dec 2026*

The small shelves above the sign-in and sign-up forms are gone. Of the options on the canvas (Ideas, "Sign in without the shelves": Polaroids, stickers, type, notebook, one product, swatches, label, mirror, three lines, one card, and a playable three-lines-with-stickers), the pick for now is L3: "Beauty Shelf" in 52 pt extra bold on two lines, then one handwritten note with a drawn arrow pointing down to the form ("start here" on sign in, "make it yours" on sign up). `AuthMasthead` shows it when given a `note`; other signed-out screens (check your email, set a new password) keep the small wordmark. VoiceOver reads the wordmark as one heading and skips the note and arrow. The three-lines-with-stickers version (L2 + L9) is the likely next step if this one feels too plain.

## D81 · Products people add go straight into the catalogue; Find it online
*1 Dec 2026*

No admin approval before a product is in the catalogue. When you add a product yourself, `add_to_catalogue` finds its brand, the product (same brand and name, any case) and the shade or size, or creates whichever is missing, and links your entry to it, so others can find and rate it at once. Admins check afterwards, on "Recently added" in the admin console: each add is kept as an approved `catalog_submissions` row marked `added_directly`, with flags for a likely duplicate (an older product of the same brand with a close name, by trigram similarity), no photo, and reports. From there they Fix (the product page), Merge (`admin_merge_products`: shades and sizes, people's entries, reviews and shop links move across; the duplicate is archived) or Remove (archive). People can report a product (`report_product`: wrong photo, duplicate, wrong details); no screen for it in the app yet. Undo right after adding removes the catalogue product too when nobody else has it. Limits: 40 adds a day per person; 30 web lookups an hour (shared with Add from a link).

**Find it online** (optional, on New product once brand and name are filled in): the `find-online` function searches the web with Brave Search for photos of the product and shops that sell it (the shade is part of the search). You choose a photo or keep yours, see it standing on your shelf, then switch on the shops to keep under Where to buy. **A photo found online is only ever your own private Polaroid** (option A on the canvas, the same rule as a shop photo, D66): the catalogue shows a drawing until an admin adds a photo, or your own photo if you said "Use my photo too". It never becomes public. There is no automatic background cut-out yet. A product page with only a Polaroid or a drawing has "Find a better photo" (photos only).

New product opens Shade straight away for makeup. "Share with everyone" and "In review" are gone from adding; products added before this, or whose add failed, have "Add to the catalogue" on their page. The `BRAVE_SEARCH_API_KEY` secret is needed in `supabase/functions/.env` locally and in the hosted project's Edge Function secrets.

*2 Dec:* the "already there?" check before adding is forgiving: words in any order ("Dokdo Toner 1025" = "1025 Dokdo Toner"), a brand without spaces or shortened ("roundlab", "Purito" for "Purito Seoul"), and a short name ("toner") all find the product. A short name only gives a close fit, the same brand's product holding every word typed, and the sheet asks "Is it this one?" with "No, it's a different one". The catalogue is also searched by the name alone, then checked against the brand, so a brand typed another way still finds it.

## D82 · "Which one is it?" after Add; Empties · Have · Want above the button; one spelling per brand
*2 Dec 2026*

People press Add, not Find it online, so the finding happens there. When the name only says what kind of product it is ("toner", "lip tint", "hydrating night cream": nothing left once product types, common describing words and sizes are taken out, `isShortName`), or Beauty Shelf only has a close fit, Add opens one sheet, "Which one is it?":
- What Beauty Shelf has comes first (yours, or in the catalogue).
- Then full names that shop pages use for that brand and type, read from the titles of web and image search results (`nameCandidates`). Each comes with a photo and the shops it was found on. A product already found is left out of the search ("-dokdo"), or the bestseller crowds out the brand's others.
- "Keep what you typed" comes last.

One tap adds it. A name found online comes with its photo, kept as your private Polaroid unless you took your own, and up to three of its shops. A Beauty Shelf product opens its page to pick the shade. A full name with no match is just added. Find it online stays as an optional row for a photo and shops (canvas A1–A3).

Where it goes is a switch just above the button, past to future like the Profile tabs: **Empties · Have · Want**, Have unless changed (canvas A1b). The "I have it ▾" pill at the top is gone.

In the database, a brand typed another way joins the existing brand under its spelling (`match_brand`: same letters and digits, or one is the other's start, 4+ letters), and the person's entry takes that spelling. A product still only joins one with the same name (any case), so a suggestion someone turned down is never merged into. A product kept with a short name is flagged "Short name" on Recently added until an admin renames it. A photo is shared with admins only on a yes; an unanswered question now counts as no.

*2 Dec, after testing:* a short name never counts as the same product, even when a product with that very name exists (someone kept "toner"). It always opens "Which one is it?", listing everything of that brand that fits: yours first, then the catalogue's, any short-named ones last. Names found online that Beauty Shelf already has aren't offered again. Search results must name the brand (in the title or address), so a made-up or little-known product doesn't bring unrelated photos. Ingredient and review sites (Skinsort, INCIDecoder…) aren't kept as shops. Brand and name typed all in lower case are saved with a capital ("toner" → "Toner"). Admins can "Merge into…" any product of the brand from Recently added.

## D83 · Picking a Beauty Shelf product keeps what you set; your entry takes the catalogue's name
*3 Dec 2026*

Picking a Beauty Shelf product in "Which one is it?" (or "Add this one") adds it in one tap, with what the New product form already says: Empties · Have · Want, the used-up or opened date and the other Yours answers, the note, your own photo and the routine shelf. It no longer opens the product page to ask "I have it · I want it" again. The sheet says where it goes ("added to Empties, used up about 1 month ago").

Shades and sizes: a product without any is just added. A shade or size typed on the form is matched to the product's; if Beauty Shelf doesn't list it yet, it's added as a new shade or size of that product, with no question. Otherwise one "Which shade?" (or size) asks, saying how many Beauty Shelf knows "so far", with "Mine isn't listed" to type one and "I'm not sure" to add it without. A single listed shade still asks, as theirs may not be listed.

Once a product you added yourself is in the catalogue, your entry shows the catalogue's brand, name and shade, so an admin's rename or merge reaches everyone who has it. The "Catalogue" section at the bottom of its page goes; the "In the catalogue" chip says it. When a short name finds nothing here or online, it's just added (no sheet with only "Keep it"). "About 1 month ago" is now said properly by VoiceOver.

## D84 · Two of the same
*3 Dec 2026*

When two of your active entries are the same catalogue shade or size (usually after an admin merged a product you added into one you already had), Home shows a "Two of the same" card first: "1025 Dokdo Toner, twice · In Have, and in Want as 'toner'". **Make it one** keeps the entry further along (Have, then Empties, then Want) and brings across what only the other had: its note (joined, never dropped), rating, opened and pack dates, used-up date and buy-again answer when it's in Empties, and its photo if the kept one has none. A Want entry becomes "on your list to buy again" (D42). The other entry is deleted. **Keep both** hides the card, for a spare or wanting another. Different shades of the same product are not "the same".

## D85 · Shop photos stand cut out; anything doubtful stays a Polaroid
*4 Dec 2026*

Changes D63 for photos that aren't yours: a shop's photo (Add from a link), one picked in Find it online, a full name's photo found online, and "Find a better photo" are taken off their background so they stand on the glass like a catalogue bottle. The new `cut-out` function (no AI, nothing stored) gets the photo at most 900 px, takes the edge colour as the background, floods it in from the edges (a white label inside the outline stays), trims to the product with no air below, and answers a transparent PNG (`supabase/functions/_shared/cutout.ts`, tested in `src/domain/__tests__/cutout.test.ts`). It refuses, and the photo stays a Polaroid, when the photo is small, the edges aren't one plain colour (a hand, a bathroom), almost nothing or almost everything would be left (a white tube on white), what's left is in bits, there are two products (a set, a bottle with its box), or it's much wider than tall (a palette).

The cut-out is saved in the person's private folder next to its photo (`….jpg` → `….cut.png`, `data/cutout.ts`), in the background after adding, so it needs no column: the library signs both and shows the cut-out when there is one. It stays private like the photo (D66): never the catalogue's. Removing or replacing a photo removes its cut-out. How it stands is picked on two picture cards, Cut out and Polaroid, the chosen one framed in black with a tick (option B of three on the canvas, over a two-part switch and a button on the photo; `components/stand-choice.tsx`). Find it online's "On your shelf" asks "How should it stand?" once the cut-out is ready ("Taking it off its background…" before; "This one stays a Polaroid." and no cards when it can't be cut out), and the choice goes with the photo. The product page shows small cards under "ON YOUR SHELF" whenever there's a cut-out (`library_items.show_polaroid`, migration `20261208000000_show_polaroid`, applied to hosted). Your own camera photos aren't cut out: they rarely have plain backgrounds, and the phone's own subject lifting (in a TestFlight build) is the better tool for them later.

## D86 · Photos found online show up on the form by themselves
*4 Dec 2026*

The "Find it online" row on New product was easy to miss (and to forget). Chosen on the canvas (FindOnForm, option 3) over a split photo square and an outlined button: once Brand and Product name are in, a second after typing stops, the form looks the product up (find-online, D81) and shows a "FOUND ONLINE" strip with three photos and their sites, and a "More › and shops" tile that opens Find it online for the rest and for Where to buy. Tap a photo to use it (it becomes the photo beside the name, cut out on save like any found photo, D85); tap it again to remove it: "Tap one to use it. Only on your shelf; you can still take your own." / "Using this photo. Tap it again to remove it." It shows with their own photo too, since that's often a quick snap of the pack read for the name (D65): "A cleaner photo for your shelf? Tap one to use it instead of yours.", and tapping it again brings theirs back. When the photo is one they took, the section always shows, whatever the search finds: "Add the brand and name to look for a cleaner photo online." while one is missing, "Looking online…" while it looks, and "No photos found for this name. Check the brand and name, or look again." (or why it couldn't search) with Look again. Without a photo it only shows when there are photos. Short names ("Neutrogena" + "Lips") are looked up too: the photos help tell which one it is, and Add still asks "Which one is it?" (D82). No search when the shop's photo came with a link; nothing shows if nothing is found. The photo square's menu also offers "Find online". Shops are still only kept through More.

## D87 · A photo found online goes into the catalogue with the product
*6 Dec 2026*

Changes D66, D81 and D85 for photos that aren't the person's own. A photo found online or on a shop's page (Add from a link, Find it online, Found online, Find a better photo) used to stay only that person's Polaroid, and adding a product never sent it, so the catalogue product showed a drawing to everyone else and the admin console had no photo to look at. We now use shop and brand photos without asking (the owner's call, 26 Nov): adding records the photo on the submission with `photo_from_shop`, admins can read it (`submission_photo_for_admin`), and the new `catalogue-photo` Edge Function, called by the app right after `add_to_catalogue`, copies it into `catalog-images` if the product has no photo yet, cut out with `_shared/cutout.ts` when it can be, otherwise as it is with `image_needs_review` set. A photo they took themselves still goes in only when they said yes to "Use my photo too". Their own shelf keeps whatever they chose (cut-out or Polaroid). Products added before this were backfilled on the submissions; the admin console's Products page offers "Add the photos they were added with", which cuts them out with its own background remover. Migration `20261209000000_found_photos_in_catalogue` and the function are on hosted.

## D88 · Products people add are private until an admin publishes them
*7 Dec 2026*

Changes D81. Adding a product still puts it straight into the catalogue, so it works fully for whoever added it (photo, ratings, shades), and anyone else who adds the same product joins that product instead of making a duplicate. But a product someone adds now starts private (`products.is_public = false`, set by the `products_start_private` trigger for anyone who isn't an admin): only the people who have it, and admins, can read it (the `catalog_read` policies on products, shades and shop links), so it isn't found in search, count or top rated. Admins decide on the console's new **To publish** page: Publish, Merge into a public product, or Keep private (with an optional note). Publishing records a `catalogued` event, which the app shows on Home as "… is now public". A product kept private leaves To decide; it shows in **Kept private** with a hint, not in the count, when more people add it, its name changes or it gets a photo. A public product can be made private again from its admin page. The product page in the app says **Only you** or **Public**. Products that existed before stay public. Migration `20261210000000_private_until_published`.

## D89 · The phone cuts out shop photos itself
*7 Dec 2026*

Changes D85. The plain-colour cut-out in the `cut-out` function refused busy backgrounds and white products on white, and trimmed differently from the admin console. The app now cuts a shop or found photo out on the phone first, with the phone's own subject cut-out: Apple Vision (`VNGenerateForegroundInstanceMaskRequest`, iOS 17+) and Google ML Kit subject segmentation on Android (model through Google Play services). It's free, nothing is uploaded to do it, and it works offline. A local Expo module, `modules/subject-cutout`, trims the result like the admin console: 2% clear at the sides and top, none below, at most 900 px, as a PNG (still `….cut.png`). If the phone can't (Expo Go, an iPhone below iOS 17, ML Kit's model not downloaded yet), the `cut-out` function does it as before, now also with a 2% pad. If the phone looks and finds nothing usable, the photo stays a Polaroid. Needs a development build (`expo-dev-client`), not Expo Go.

## D90 · A found photo is previewed standing on the glass, right on the form
*7 Dec 2026*

Picking a photo in the FOUND ONLINE strip (D86) used to show no shelf preview: only Find it online's "On your shelf" had one. Chosen on the canvas (FoundPreview): the cut-out starts as soon as the photo is picked (on the phone, else the `cut-out` function, D89), and the photo square beside Brand and Name shows it standing on a strip of glass ("Cutting out…" over a faded Polaroid meanwhile). Under the photos, "How should it stand?" with the small Cut out / Polaroid cards (D85); the square follows the choice, and it's saved with the product (`show_polaroid`). A photo that can't be cut out stands as a Polaroid on the glass, with the reason under the photos ("Its background isn't plain, so it stays a Polaroid. Tap it again to remove it."), and no cards. The cut-out made on the form is saved as is when the product is added (`saveCutout`), so it isn't made twice and the product page shows it straight away. `PhotoThumb` takes a `display` to draw in place of the photo.

## D91 · A photo per shade
*7 Dec 2026*

A product with shades (milky GLAZED 02 and 04) had one catalogue photo for all of them, so an admin could only accept one of the photos people added with each shade. Shades already had their own `image_url`, which the app shows before the product's; now it gets set. On the admin product page, "Use it for" (shown when a product has two or more shades or sizes) sends a chosen or sent photo to the whole product or to one shade; a sent photo defaults to the shade it was added with. A shade with its own photo shows it in its row, with "Use the product photo for this one" to remove it. When someone adds another shade of a product that already has a photo, `catalogue-photo` gives that shade its own photo from the add. Migration `20261211000000_shade_photos` (`admin_set_variant_image`, shade photos in `admin_get_product`, shade of each sent photo in `admin_list_product_photos`) and `catalogue-photo` are on hosted.

## D92 · "can't find it? add it here": a fixed + above the search bar
*7 Dec 2026*

The "Can't find it?" list (Paste a link · Type it in) under the results is gone. Chosen on the canvas (SearchPlus, after a + in the bar, a floating +, a row after the results, pinned rows and pills): while Search shows results (a search, a category, or nothing found), a fixed strip sits just above the search bar with a handwritten "can't find it? / add it here" (Caveat, like shelf notes), a drawn arrow, and a round black +. The list scrolls only in the space above it, so nothing ever goes under the note or the button, at the cost of about one row of height. The + opens the add sheet (Take a photo · Paste a link · Type it in, the same as Profile's +), which starts from what was typed: "Add “toner”", and Type it in opens with that name and the chosen category. Nothing found says "It's not in Beauty Shelf yet. Add it with the + below." `AddSheet` takes `name` and `category`.

## D93 · No plain-colour cut-out where the phone has its own
*7 Dec 2026*

Changes D89. A Vichy cleanser's white pump on a white page was cut away by the server's plain-colour cut-out. Now: when the phone has its own cut-out (a development or store build on iOS 17+ or Android) and it says no or fails, the photo stays a Polaroid; the server's cut-out is only for where the phone has none (Expo Go, the web, older iPhones, a build made before the module). And the plain-colour cut-out measures how even the backdrop is and floods only that much (10–38 instead of always 38), so a white or light part touching a clean white page stays part of the product. The `cut-out` and `catalogue-photo` functions use it (redeployed to hosted).

## D92 · Add a brand's products from the web
*7 Dec 2026*

To fill the catalogue faster than one product at a time, the admin console has **Add from the web**: type a brand (optionally a word like "toner", or the brand's site) and it lists the brand's products from three sources, best first. The brand's own shop when it runs on Shopify, whose public `products.json` lists every product with shades, barcodes and photos; Open Beauty Facts (open data with barcodes; its photos keep the CC BY-SA credit); and, when the shop isn't Shopify, product pages on the brand's site found with Brave Search and read like "Add from a link". Products already in the catalogue (same name or barcode) are shown but can't be picked. The admin picks up to 25, can fix the name and category, and they're added public with their shades or sizes, barcodes, the page as a Where to buy link, and the photo cut out for the shelf. Per the owner's call (26 Nov), shop and brand photos are used without asking.

## D94 · An uncut catalogue photo doesn't replace your cut-out
*8 Dec 2026*

Fabao101's scalp serum came in with a shop photo: the app cut it out for the person's shelf (`….cut.png`), but `catalogue-photo` (D87) cut the same photo again with the plain-colour cut-out, which refused, so the uncut JPEG became the catalogue photo with `image_needs_review` set. Once a product you added has a catalogue photo it shows instead of yours (D63), so the shelf lost the cut-out for a square shop photo. Now: a catalogue photo still waiting for review doesn't replace your own photo (`catalogueNeedsReview` on library entries; `shownOwnPhotoPath`); and `catalogue-photo` first uses the cut-out the app already made next to the photo (the phone's, when it can, D89), cutting again only when there is none (redeployed to hosted). Fabao101's catalogue photo stays marked for review in the admin console.

## D93 · A reviewer checks what "Add from the web" finds
*8 Dec 2026*

Changes D92. Products found on the web now stand on a shelf on the page, as they would in the app, and are checked as the page opens, a few at a time. For each product the reviewer tries its photos until one stands well: cut out cleanly, one product (not a box beside it, a hand or a set), tall enough to look sharp, not badly tilted. It also checks the name (not just "toner", no shop wording) and that a category was found. When `ANTHROPIC_API_KEY` is in the admin's `.env.local`, a model (Claude Haiku by default, `ANTHROPIC_MODEL` to change it) also looks at the cut-out photo and the details: one product, a clean front view, the named product, its category and a clean name. A product with no doubts is **Approved** and picked; the rest show **Needs a look** with why. The admin can change any product's category or name, pick another of its photos (checked again), and approve, mark for a look, or change the category of several at once. Adding puts approved products public, and the rest private in To publish → To decide with why (`products.review_note`, `admin_hold_for_review`, migration `20261212000000_hold_for_review`, on hosted). To decide also gets ticks to publish several at once.

## D94 · Brand searches are saved
*8 Dec 2026*

Changes D92 and D93. A brand search in Add from the web is saved as a batch (`import_batches`, one per brand and words) with every product found (`import_items`): its check (verdict, reasons, the photo chosen, its cut-out in the private `import-previews` bucket), the admin's changes (name, category, photo, approve or needs a look) and what became of it (open, added, waiting in To publish, skipped). The page lists recent searches with their progress; opening one shows it as it was left, checking only products not checked yet. Search again re-reads the sources, keeps every decision and marks products it didn't have before as New; skipped ones stay skipped. Products stand on two shelves, Needs a look and Approved, each tile only the cut-out, its name, a category label and one mark; a panel shows the clicked product's reasons, name, category, photos, shades and source. Ticking several gives Approve, Needs a look, Category and Skip. Add stores the cut-out made while checking instead of cutting the photo out again. Admins only (RLS with `is_admin()`). Migration `20261213000000_saved_imports`, on hosted.

## D95 · Shop packshots are cut along their outline
*8 Dec 2026*

The admin's cut-out model left white products on white backgrounds partly see-through. A photo whose edges are nearly all one plain colour (a shop's packshot) is now cut by flooding the background in from the edges with a tight tolerance, which stops at the product's outline, so the product stays solid; the model only keeps a part the flood leaked into (a white cap touching the background) and removes a pale shadow. The check flags a cut-out that is see-through in places. When a product's own photos aren't good (none, an Open Beauty Facts snapshot, or not clean), the check looks for the product's photos on the web (one Brave search) and uses the first that cuts out cleanly; the others are offered in the panel. A search says why the brand's site couldn't be read (for example, it blocks automated visits).

## D96 · A brand's page at a shop
*8 Dec 2026*

Many brand sites refuse automated visits, and Open Beauty Facts has only some products. The site box in Add from the web now also takes a shop that sells many brands (YesStyle, Stylevana, Olive Young…), or the address of a shop's page for the brand. With only the shop, one web search finds its page for the brand, in English when the shop has several languages. The page's product links (from its schema.org ItemList, else its links) are followed through its next pages (at most 10 pages, 150 products), each product page is read like "Add from a link", products of other brands and bundles, sets and minis are left out, and the page becomes the product's Where to buy link. Open Beauty Facts is still added. A page that builds its list with scripts, or a shop that refuses automated visits, is reported in the search's note.

## D97 · A page for each brand
*8 Dec 2026*

Each brand in the admin console has a page: its products on shelves by category, tagged Public, To decide or Private, with filters (All, Public, To decide, No photo); where its products come from (its own site, the shop pages that list it, Open Beauty Facts), each with Search, and its saved searches; its other names; Rename and Merge into; and what to fix (no photo, waiting in To publish). Brands keep `aliases`, `site` and `shop_pages`. Other names count when a product is added: `ensure_brand` and `match_brand` look at them (and at the name written any way), so "ANUA" or "아누아" joins Anua instead of making a second brand; an other name that is another brand's name is refused, merge them instead. `admin_merge_brands` moves one brand's products to the other (a product both have is merged into the other's) and keeps the old name as an other name. Add from the web uses a brand's first shop page, else its site, when none is typed, and remembers a site or shop page used for a brand. Migration `20261214000000_brand_pages`, on hosted.

## D98 · What a search left out, and why
*8 Dec 2026*

Reading a shop's brand page (D96) dropped links without saying which or why. Each link's outcome is now kept: a product, or left out as a bundle or set, a mini of a product that is also on the page, the same product again, another brand's product, a page without a name or photo, a page that couldn't be read, or not matching the admin's words. Left-out links are saved with the search (`import_items.status = 'left'`, the reason in `found`), listed under "Left out by the search" grouped by reason, and can be added anyway, one or a group at a time, to be checked and decided on like the others. The search's note counts them ("102 product links: 13 products · left out 41 bundles or sets · …"). Minis are no longer always left out: only when the full size is on the page too. Migration `20261215000000_left_out`, on hosted.

## D99 · 3D models made from the front photo
*9 Dec 2026*

A product can have a 3D model that people turn around on its page in the app; the shelf keeps the photo. The admin makes it on the product's 3D model page (Products → a product → Make a 3D model) from the product's cut-out front photo, with no paid service: the outline, straightened, gives the width on every row; the admin picks the shape (Tube, Round, Flat-sided; a first guess comes from the outline) and the real width (the height follows from the photo); a front photo can't show depth, so a tube's thickness is set so it holds what its label says (Match 50 ml), and a flat-sided one's by eye. Sculta (`sculta-3d`, GPL-3.0, run in the admin's server as a tool; only its output leaves it) builds the parts as closed solids and measures them; the photo is laid on the front and the back takes the product's own colour at each height, so nothing on the back is made up. The .glb (metres, Y up, about 200 KB) goes in the public `product-models` bucket. Each try is a version (`product_models`, admins only); one can be put in use (`products.model_id`, `products.model_url`) or stopped. The page shows a draft as the settings change, then the made version exactly as the app will get it, with its checks (closed, volume against the label, size, file size). Showing models in the app is still to do. Migration `20261216000000_product_models`, on hosted.

## D100 · Rate what you have
*23 Dec 2026*

Anyone could post a public rating for any product, including ones they never had, and Top rated needs only three ratings, so a few drive-by ratings could move it. A rating or review can now only be posted by someone who has the product in Have or Empties, archived or not (a "didn't suit" product is worth a review), through any of its shades or sizes or through a product they added themselves that is linked to it. Want alone isn't enough. The check is `can_rate_product()`, called by the `product_reviews_rules` trigger on insert (error `rate_what_you_have`, checked before the display name); editing or deleting your own review stays open after the product leaves your library, so "a review you shared stays" (D79) still holds. On the Reviews tab a Want product says "You can rate it once it's in Have or Empties" instead of Rate and review (`src/domain/rating.ts` mirrors the rule); a product page for something you don't have says "No ratings yet." rather than "be the first". Reviews already posted are kept. Also adds the two indexes the ownership lookups use (`library_items.catalog_variant_id`, `personal_products.linked_variant_id`). Migration `20261217000000_rate_what_you_have`, **not yet on hosted**.

## D101 · Admins see who wrote a review
*23 Dec 2026*

The console's Reviews page showed a review but not its author (D25), so one person rating everything, or rating what they never had, couldn't be spotted. Admins already see people's emails on People and Recently added, so this hid little. `admin_list_reviews(p_limit, p_offset, p_user_id)` now also returns the author (`user_id`, the name reviews show, email), how many products they've rated, and `has_it`: this product's place in their library, `owned`, `finished`, `wishlist` or null. Only that one product's status is shown; the rest of the library stays private (totals only, as before). Stars-only ratings are listed too ("Stars only"), since drive-by ratings are mostly stars. Each row links to the person's account and to all their ratings (`/reviews?user=…`); the account page links there too. "Only in Want" and "Not in their products" are red flags; after D100 they can only come from ratings posted before it, or from a product that has since left the library. Migration `20261218000000_reviews_with_author` (replaces the two-argument function), **not yet on hosted**; the admin's Reviews page needs it.

## D102 · Security tidy-up
*23 Dec 2026*

From the Supabase advisor (11 Dec test pass). The 11 functions without a fixed `search_path` get `public`, so a caller's search path can't change what a name means. Nobody gets EXECUTE on trigger functions any more (they can't be called over the API, and firing a trigger doesn't check it), as `product_reviews_rules` already had. `count_catalog` and `brand_key` lose their `anon` grant, so signed-out visitors can call nothing (D9). A database test now fails if any public function is callable by `anon` or has no fixed search path. Leaked-password protection is an Auth setting, turned on in the dashboard. Migration `20261219000000_security_tidy_up`.

## D103 · Tidy catalogue names, and other names
*23 Dec 2026*

Names from shop pages and Open Beauty Facts arrive in capitals ("SKIN LIKE TINTED MOISTURIZER") or only in the brand's own script ("头皮精华露"), and the app shows names as stored. The admin console now flags both, as "In capitals" and "Not in Latin letters", on Recently added and To publish. On a product's page it explains under Name and, for capitals, offers a tidied name (`src/lib/names.ts`: words capitalised, small words lower, SPF, PDRN, sizes and percentages kept) that fills the field for the admin to save. A name in capitals made only of words kept in capitals ("SPF 50 PA++++") isn't flagged; nor are mixed styles a brand uses ("milky GLAZED") or brand names (NARS, COSRX). Products get `other_names` (up to 10): search finds a product by any of them, the app shows only the name. So a product named in another script can take the brand's English name and keep the original as an other name (`admin_set_product_other_names`, logged). Migration `20261220000000_product_other_names`.

## D104 · Bugs from the 11 Dec test pass
*23 Dec 2026*

- **Category guessing.** Skincare names with no skincare word in them (spot patch, sleeping pack, toner pads, cleansing powder or balm, conditioning milk, mist) fell through to the description. There an ingredient list's "Parfum", or "no artificial fragrance", read as *fragrance*, and "Cleansing Powder" read as makeup. The skincare words now cover these, and a group of them is checked before makeup's "powder". Ingredient lists ("Ingredients: …", "INCI: …", to the end of the line), "no/without/free from … fragrance" with up to two words between, "Fragrance: none" and "unscented" no longer count. "Setting mist" is makeup. `supabase/functions/_shared/product-page.ts`, copied into the admin's `src/lib/product-page.ts`, which had fallen out of step (it lacked the lip-care rule); `product-from-link` and `import-catalogue` need redeploying.
- **Stars without a name.** A stars-only rating shows no name, so it no longer needs one; a written review does, including when text is added to stars later. The review screen asks for the name only once you write something. Copy: "Your stars are public. A review you write shows with your name."
- **The Empties date is the phone's.** `add_variant_to_library` and `create_personal_product` take `p_finished_at`; the app sends today in the phone's time zone when adding to Empties, so from midnight to 4 am in Yerevan it isn't yesterday. Without it the database stamps its own; more than a day ahead is taken as tomorrow at most.
- **Sign-up name** cut at 60 is trimmed after cutting; names saved with spaces at either end were trimmed.
- **Same product twice** stays possible on purpose: D84's "Two of the same" card already offers Make it one or Keep both (a spare). No database block.

Migration `20261221000000_small_fixes`.

## D105 · Products' read rule looks up your products once per query
*23 Dec 2026*

The products rule (D88) was `is_public or has_product(id) or is_admin()`, and Postgres ran `has_product()`, a lookup in the caller's library, once for every private product a query touched. Measured on a copy of the schema with 50,000 products, 5,000 of them private: a search took 709 ms, its count 631 ms, browsing with no words 676 ms, and Search makes two of these each time. `my_product_ids()` returns every product the caller has, through any shade or size or a product they added that's linked to the catalogue, in one lookup; the rule is now `is_public or id = any(coalesce((select my_product_ids()), '{}')) or (select is_admin())`, where the sub-selects make both run once per query. Same copy: 32 ms, 25 ms and 39 ms. Who can see what is unchanged (private-products tests, plus a new one: having it from the catalogue, admins, never having it, removing it). Shades and shop links follow their product as before, and get the same speed-up. `has_product()` stays for the functions that use it. Migration `20261222000000_products_rule_once`.

## D106 · Own photos are cached by where they're stored
*23 Dec 2026*

Own photos live in a private bucket and are shown through signed links that last an hour (D63). Every library refresh, so after every change, signed all of them again, and expo-image caches by link, so each new link meant downloading every own photo again; offline, the saved copy's links stopped working after an hour and the photos went blank. Now `imageSource()` (`src/lib/image-source.ts`) gives expo-image a cache key of the photo's storage path for any signed link (a new photo always gets a new path; a cut-out has its own), so a photo seen once comes from the phone, online or off. And `signPhotos()` reuses a link while it has more than 15 minutes left, signing only new or nearly expired paths in one request; the reused links are forgotten on sign-out. Used where library photos are drawn: the shelf (bottles and Polaroids), Home's Needs you, Diary, the product page and the photo field. Not checked on a phone yet.

## D107 · Catalogue photo housekeeping
*23 Dec 2026*

Measured 23 Dec: of 113 files in `catalog-images` (30 MB), 60 (27 MB, nearly all Open Beauty Facts originals from imports) were used by no product or shade, because replacing a photo never deleted the old file; 47 WebPs saved by the admin averaged 23 kB; 6 PNG cut-outs from `catalogue-photo` averaged 271 kB and were the only big photos the app downloads. (An earlier estimate that a Home shelf downloads several MB counted the unused files.)
- When the admin replaces or removes a photo (product or shade, picked, uploaded, approved, imported), the old file is deleted if nothing else uses it (`lib/catalog-photos.ts` `forgetIfUnused`, through `lib/photo-target.ts`).
- Products page: "N photos aren't used by any product or shade" with **Delete unused photos** (only files over a day old, so an add in progress keeps its file), and "N photos the app shows are large" with **Make them smaller**: each non-WebP over 100 kB becomes a WebP of at most 900 px, transparency kept (a 679 kB PNG cut-out became 15 kB in a test), and `admin_replace_catalog_photo` points every product and shade at the copy without touching credit or "needs a look".
- `catalogue-photo` caps the phone's cut-out at 900 px too (it was only capped when it cut the photo itself). It still saves PNG: its image library (imagescript 1.3.0) can't write WebP, and the versions that can were too new to install safely; Make them smaller handles what it saves.
Migration `20261223000000_catalogue_photo_cleanup` (`admin_catalog_photos`, `admin_replace_catalog_photo`); `catalogue-photo` needs redeploying.

**Follow-up, same day:** the first Make them smaller run (6 PNG cut-outs, 1.6 MB → 131 kB in WebP) repointed every product but left the old files: the Storage API only deletes objects the caller may also select, and admins had no select rule on `catalog-images`, so every delete from the console had quietly removed nothing (also `discardStored`). Migration `20261224000000_admins_read_catalogue_files` adds it; the console now counts what storage really deleted and says so when nothing went, instead of reporting the deletes it asked for. Big photos are also made smaller automatically: after any admin page is sent (Next's `after()`), at most every 10 minutes, up to 5 at a time; the button stays for doing it at once.

## D108 · Admin console tidy-up after the walk-through (23 Dec 2026)

- **The console opens on To publish**, and Recently added is in the menu. The old Review queue (from before D81) moved to `/review` and is only listed while something waits there.
- **Activity names products, not files:** "Made the photo of NAIRIAN Moisturizer… smaller (389 kB → 28 kB)", linked to the product; the six earlier lines were rewritten. "Delete unused photos" leaves one line ("Deleted 66 unused catalogue photos (27 MB)"). `admin_replace_catalog_photo` takes the two sizes; new `admin_log_unused_photos_deleted`.
- **Lists show what you need to spot mistakes:** Recently added shows the category; Products shows Public / Private (`admin_list_products` returns `is_public`).
- **Category words:** "spray" is skincare (after hair, setting and body sprays); BB/CC cream, tinted moisturiser/sunscreen/balm and skin tint are makeup; "body spray" is fragrance. Names lose a trailing shade count ("BB Cream - 6 Colors" → "BB Cream"). Same rules in the app's `_shared/product-page.ts` and the admin's copy.
- **Narrow windows:** the menu wraps instead of running off the edge; Reviews and Recently added rows keep their thumbnail column.
- Plurals fixed in Add from the web's summary ("1 bundle or set").

## D109 · Fonts built into the app (23 Dec 2026)

The app loaded its 8 font files (Geist 300–800, Caveat 500/600) before the first screen. They're now built into iOS and Android by the `expo-font` plugin in `app.json`, so the first screen doesn't wait for them, and the JS bundle no longer carries them. iOS finds a built-in font by its PostScript name ("Geist-Bold"), Android by its file name ("Geist_700Bold"), so `fonts` in `theme/tokens.ts` picks the name per platform. The web still loads them at start-up (`theme/fonts.ts`; `fonts.native.ts` is empty). Needs a new development or store build: a build made before this shows the system font.

## D110 · Swipe a product on Profile (24 Dec 2026)

In Profile's list view, swipe a product left to show its actions; nothing happens until one is tapped (a long swipe only stretches, it never acts). One row is open at a time; a tap on the row closes it.
- **Have:** Want (unless it's on the list already) · **Used up**.
- **Want:** Remove · **Got it** (to Have). Remove asks first when the product is only in Want, as it then leaves your products.
- **Empties:** Got it (while it's in Empties) · **Buy again** (unless it's in Want already).

After Used up, the message says "Marked as used up" with **Undo**, **Buy again** and **I have another one**. Undo clears the used-up date (the count goes back down, D71). I have another one moves it back to Have and clears the opening date, keeping the empty counted and dated; since moving out of Empties takes a product off the list, a Buy again tapped first is put back after. Once a follow-up is tapped, Undo goes. The rules are in `domain/swipe.ts` (tested); every action is also a screen-reader action on the row. The first row peeks once per device to show that rows swipe (`lib/swipe-hint.ts`). Shelf view doesn't swipe.

## D111 · "Recently added" means recently put on that tab (24 Dec 2026)

Profile's Recently added sorted each tab by when the product first entered your library, so a product moved from Want to Have (1025 Dokdo Toner, added 7 Dec) landed 9th of 19, below the fold, and looked as if the move hadn't happened. The database now keeps `moved_in_at` (when it arrived where it is: added, moved, used up, bought again or brought back from Archived) and `listed_at` (when it went on your list; cleared when it comes off). Only the database writes them; existing products got them from their history. Recently added uses: Have → moved_in_at; Want → moved_in_at, or listed_at for one you also have; Empties → moved_in_at, or the used-up date for one you have again (`arrivedOn` in `domain/profile.ts`). Edits to notes, dates or ratings don't move a product.

Data check the same day, every account: no product in Empties without a date or count, none in Want and on the list at once, no dates in the future or out of order, no duplicates, every shelf holds only products in Have (at most 18, once each). The only oddities were the 11 Dec QA seed (a review by qa-nare of a product she never had, made on purpose).

## D112 · The chosen photo's page names the product first (25 Dec 2026)

On New product, "Which one is it?" offered full names gathered from all of Find it online's results, grouped by how many sites used them, so they often didn't match the site of the photo just chosen. Every photo the search returns already carries its page's title and address, so no new request is needed: after a photo is picked (on Find it online or from the photos on the form), the name its own page gives (`nameFromTitle` on the title, or on the address when there's no title) is offered first, with that page as its shop; if other sites use the same name they're one choice. The other names follow. `nameForPhoto` and `chosenFirst` in `data/find-online.ts`.

Also found: on 24 Dec read-pack failed with "invalid x-api-key" from Anthropic, so photos couldn't be read. The app already says "Reading photos isn't available right now" when that happens; the fix is a new `ANTHROPIC_API_KEY` in the hosted project's Edge Function secrets.

## D113 · The cut-out made on Find it online comes back to the form (25 Dec 2026)

A photo picked on Find it online came back to New product as the plain photo: the cut-out made there (shown on its preview step) was dropped, so the form's thumbnail showed the photo, not how it will stand, and the add sent no cut-out either. Find it online now hands back its cut-out with the choice (`OnlineChoice.cutout`); the form shows it on the glass as it does for a photo picked on the form, and adds it with the product. If Find it online hadn't finished one, the form makes it ("Cutting out…").

## D114 · Taking a product out of Empties (25 Dec 2026)

"Not used up?" on the Empties row of "Where is it?" read as plain text; it's now an outlined button. Tapping it turns the same sheet into "Take it out of Empties? Its used-up date goes too." with three rows, each saying what it means: **Back to Have** (you still have it) · **Move to Want** (you'd like to get it) · **I never had it**, in red (removes it from your products, after the usual "Remove … from your products?" question) · and Cancel, which goes back. It replaces the iPhone alert, whose buttons had no explanation and no way to say it was never yours. One sheet that changes, not a second one on top. Canvas: "Taking a product out of Empties (25 Dec)".

## D115 · After removing a product: back where you came from, with a message (25 Dec 2026)

"I never had it" (D114) removed the product but left you on "This isn't in your products": the sheet that asked was gone as soon as the product left your list, and its "go back" never ran. Removing a product, from that sheet or from ⋯ › Remove from my products, now waits on the save itself, goes back to the screen you came from (Profile if there's none) and shows "Removed {name}" there, for 4 seconds, without Undo (it's deleted). The message comes from one app-wide spot (`lib/toast.ts`, `GlobalToast` in the root layout) that any screen can use. The "isn't in your products" page, for when you do land there, now has a Go to my products button.

## D116 · A night of using the app like a person (25 Dec 2026)

The whole app was read for bugs, then used screen by screen on the simulator against the local database, with an empty account, a small one, a normal one and a very full one (36 products, 18 on the shelf), offline, with very large text and in a 320-point-wide window. What changed, by area:

- **Shelf on Home:** a product held in edit mode could get stuck or jump back when the others moved to another ledge. A touch belongs to the view it started on, so the shelf you touched now stays put, out of sight, while a copy on top shows the new order. The page scrolls while you hold a product near its top or the tray. Tapping a product in the tray scrolls to where it lands. A full tray says so and hides its hint and filters.
- **Undo** for Used up and Toss it puts the product back in its place on the shelf with its note. It can't restore its place under Recently added, which the database sets.
- **Leaving with changes** asks Keep editing or Discard, on a product, a review and New product. Discard also clears an old error.
- **Dates:** opening a date row no longer fills in a date you didn't choose; 24 months no longer reads as 25; "No opening date" replaces "Not opened yet", which wasn't always true.
- **Adding:** New product, a link and a photo say when you already have the product, in every shade and place, and offer "Add another one". Brand's Next key goes to Product name. A refused camera offers Open Settings.
- **Signing in and out:** Log out and Delete account always finish, even offline or with an old sign-in, and clear the photos kept on the phone. Deleting says "Your account is deleted". The reset page names the account it's for. "Your name" replaces "What should we call you?" (D35).
- **Errors:** a struggling server is no longer called being offline. A waiting rating says you're offline instead of showing nothing, and on Search the offline pill sits at the top, off the search field.
- **Removing** a product you added that isn't public yet says you'd have to add it again; it used to say "It stays in Beauty Shelf", which was no help as search couldn't find it.
- **Same words everywhere:** "Buy again?" is Yes / Not sure / No on both pages (New product said Maybe).

## D117 · Text grows with the phone's setting, up to a limit (25 Dec 2026)

With the phone's largest text sizes, words broke letter by letter, tabs overlapped and notes covered products. All text now comes from `components/text.tsx`: reading text grows up to 1.6 times (`TEXT_GROWS`), and text in a fixed space (tabs, buttons, chips, notes over the shelf, stickers) up to 1.2 times (`TEXT_GROWS_LITTLE`). Import `Text` from there, not from `react-native`.

## D118 · Accents in search, and names from older shop pages: written, not on the hosted database yet (25 Dec 2026)

- `20261227000000_match_accents.sql` makes search and brand matching ignore accents and apostrophes ("loreal" finds L'Oréal), and gives brands in other alphabets (라운드랩) a key, so adding one no longer fails with "Add a brand."
- The `product-from-link` function reads pages in older encodings (windows-1251, euc-kr), so names from some Russian and Korean shops no longer come out garbled.

Both are tested locally. The app works the same without them until they're deployed.

**Brands typed as one word (27 Dec).** `20261227100848_search_joined_brands.sql` adds the brand as one word to what search looks through, so "roundlab" finds Round Lab in the catalogue; your own products already matched that way. Only the brand is joined, not product names, which would match by accident across two words. On the hosted database since 27 Dec 2026, as is `match_accents` above.

## D119 · A second round of using the app (25 Dec 2026)

- **Sheets close when you pull them down**, from the handle or, when everything fits, from anywhere on them. A short pull springs back.
- **A product's ⋯ menu is a sheet** like Profile's, instead of the iPhone alert: Where is it? · **Add another one** · Archive (or Bring it back) · Remove from my products. Each row says what it does. Add another one is for a spare or another shade or size; a spare starts as not opened and off the routine shelf. A product's shades end with **Mine isn't listed**.
- **"I have it now"** is a button on a product in Want.
- **Two of the same:** Home doesn't ask about a second one you added on purpose. **Make it one** keeps the one you've had longer when both are in the same place, so its dates, place on the shelf and Diary stay (it could keep the new one).
- **Home's reminders:** every answer now says what it did and has Undo, also Later, Skip, Still using it and Keep both, which hid the card for good without a word. An undone "Opened today" still leaves its line in the Diary; the database writes those.
- **A shelf that didn't save** says so under the title, where it's always in sight, for 8 seconds. It was at the top of the page, scrolled away, so a product you added offline just jumped back to the tray.
- **Small ones:** the Have tray lost a handle that did nothing; Archived rows show brand and shade and say nothing is deleted; Search's field and Browse tiles end at the page's edge; "Added to Have and the catalogue" is just "Added to Have", as a new product starts private (D88).

## D120 · A third round of using the app (25 Dec 2026)

- **A product whose photo can't be loaded is drawn** (`components/product-photo.tsx`), on the shelf, in lists, on Home's cards, in the Diary and on its own page. It left a gap.
- **Shop links:** the brand and name are tidied: "Anua US" and "COSRX Official" lose the ending, Amazon's long titles are cut to the name, and a brand we know is taken off the front of the name. A link that lands on the shop's front page says it couldn't be read. The app does the tidying itself too, so it works before `product-from-link` is deployed; the front-page check needs the deploy.
- **A shade you have:** the bar at the bottom says "Joy is already in Have." with **Open it** and **Add another**. The buttons used to vanish, with the answer below the list of shades. **Add another one** on a link or a photo goes straight to the form.
- **Adding from Search** fills in a brand we know, and + on Profile starts the product on the tab you're on.
- **Search in a category** with no match offers **Search all categories**, instead of saying the product isn't in Beauty Shelf.
- **Profile's sorting:** My rating is in rating order, and each tab offers only the orders that mean something there.
- **Lent products:** asking to be reminded again starts a new month. With the old date kept, no reminder came. A past reminder date isn't shown.
- **Archived products** promise no expiry reminder, and say "Expired · archived today" (it read as if it expired today).
- **A used-up product** asks less: no After opening or Date on the pack unless they were filled in.
- **Words:** Sign out, like Sign in; one privacy line in Sign-up and Settings ("Only ratings and reviews you share are public"); "Your email is confirmed" when the sign-up link opens the app; **Skip to the shops** when no photo is chosen.
- **Search ignores punctuation at the end of a word.** iPhones turn two spaces into a full stop, and "purito. cream" found nothing. The app cleans the words before it asks, so no deploy is needed.
- **A field's error goes as soon as you change the field**, on a review, a product, the add form and your name.
- **A link the app doesn’t know** opens a page of its own with a way back (`app/+not-found.tsx`). It was Expo’s black "Unmatched Route" page.
- **A connection that hangs counts as offline after 20 seconds** (`lib/read-timeout.ts`), for reads only: the app says "You're offline", shows its saved copy and carries on when the server answers. It used to spin for minutes. supabase-js would repeat the read three times, so the time-out is named an abort. Photos and saves keep the phone's own limit.
- **A save that got no answer in time** says to check whether it was saved. It said "Nothing was saved", which could be wrong.
- **A new day counts even when nothing else changed** (`lib/use-today.ts`): Home's reminders, Profile, the Diary, Archived and a product's page work out their dates again when you come back to the app, and at midnight. Home kept "Expires in 9 days" until your products changed or the app was fully closed.
- **What you're typing on a product's page survives the product changing underneath** (on another phone, or its photo being cut out): the editor starts fresh from the new version and gets your unsaved changes back, ready to save. Reload used to throw them away without saying so.
- **Two phones and Home**: when the routine changed elsewhere, Home says so and shows how it is now, instead of "Reload" with nothing to reload. A product removed elsewhere is said to be gone and leaves the Have tray; it used to stay and fail each time with "Something went wrong". Discard on its page fetches too.
- **A change refused because the product changed elsewhere fetches the newer version** (`useUpdateItem`), so the next try works: Profile's swipes, Archived, Home's cards, "Where is it?" and Archive said "Reload" with no such button, and failed the same way each time. Only the product page's editor keeps its own Reload.
- **A sign-in that ends elsewhere is noticed when you come back** (`lib/auth.tsx`), not only when the app starts: with the account deleted or signed out everywhere, every list came back empty, as if your products were gone. The app says you've been signed out on this phone, and drops the saved copy. Sign out and Delete account say nothing, since you asked.
- **Home's cards, the Diary and the question before removing one say which shade** when you have two of the same product ("Soft Pinch Liquid Blush, Grateful"), and a card refused because the product changed elsewhere names it: the next card may already be in its place.
- **Long lists are drawn a part at a time** (`lib/use-more.ts`): Profile, in both views, and the Have tray draw the first 24 products and add more two screens before the end. With 215 products in Have, every tap on a tab waited for all of them.
- **Search lists your own products that aren't in the catalogue** under "Only yours" (`ownMatches`). A product whose sending failed, or past the 40 a day, was "not in Beauty Shelf yet", with an invitation to add it again. The full stops of other alphabets (։ ، 。) are dropped like ours.
- **"I used it up" is a button on the Empties row of "Where is it?"** for a product in Have. From its page the only way was to turn Have off and answer the question, and Empties just said "Not yet". "Not used up?" in the same place takes it back, to its place on the routine shelf with its note, as Undo does on Profile and Home.
- **Bring it back, straight after Archive or Toss it on the same page,** puts the product in its old place on the routine shelf with its note. Later on it only comes back to Have, as before.
- **"Make it one" keeps the routine as it is:** when the copy that goes is the one on the shelf, its place and note go to the copy that stays. A photo that came across this way can be replaced or removed again.
- **Home's messages have a white edge,** so they don't melt into the black reminder cards.
- **Signing back in to the same account loads afresh:** its screens wait for its data, as for any other account, instead of opening and having it emptied underneath them.
- **A photo that couldn't be attached is said:** picking a catalogue product from the New product form now reports it, like the other parts that didn't save.
- **One check for the connection at a time:** coming back to the app while offline asks at once without leaving a second repeating check behind.
- **A refresh that fails keeps what's on the phone:** Home, Profile, the Diary, Archive and a product's page show "This didn't load" only when there's nothing saved to show; before, one failed answer from the server hid your products and a note being typed. When Search can't load its next page, it says so with Try again instead of ending there.
- **New product finds your shelf when it saves:** if the shelf hadn't loaded in the form, it made a second one that Home never shows. It also no longer says "0 of 18" when it doesn't know. The routine editor stays open, with your changes, when a refresh fails.
- **Each quick add in Search is followed on its own:** with two on their way, both show progress, and one that fails is named; before, only the last was followed. The Diary says "This didn't load" when it can't get your products' names.
- **Slow saves are visible, and a failed one is said wherever you are:** a swiped row on Profile and ⋯ on a product's page show a spinner while they save. A page still shows its own failures; if you left it (or tapped Done in "Where is it?") first, the message comes up at the bottom, starting with the product's name (`src/lib/unseen-failures.ts`). A removal, or a new photo, that finishes after you've gone back no longer closes the page you're on by then.
- **Closing a review while it's being posted doesn't ask to discard it:** posting carries on, so "What you wrote here isn't saved" wasn't true. Your own rating follows the stars you shared even if the page is closed by then.
- **Product name on New product starts one line tall**, like Brand, and grows with a long name. It had the height of the review box, which looked like a description and pushed the Add button off the screen.
- **A name's circle shows its first letter,** on Profile, by reviews and in Search's brands: "🌸 Mané" gives M, not a broken "?" (`src/domain/initial.ts`).
- **Search leaves out what no name matches:** brackets, quotes, a lone "&" or emoji, and the invisible characters that come with a name copied from a web page. Every word sent has to match, so "anua & toner" found nothing. A note shortened on Profile never cuts an emoji in half.
- **New product: the cursor goes to the field you tapped.** + Shade then + Size left it in Shade, and a shade read off a photo pulled the keyboard up by itself. Invisible characters pasted with a name are left out.
- **The page follows the cursor in a long note or review.** The field grows as you write, and its last lines went on behind the keyboard. Editing in the middle leaves the page where it is (`src/domain/caret.ts` estimates how far down the cursor is).
- **Save stays in sight while you write.** On a product's page the Discard / Save changes bar sits above the keyboard (it was behind it, and return only starts a new line); on the review form the page scrolls far enough to show Save review (`keyboardBar` and the card's top in `Screen`).
- **Signed-out pages scroll like the others when you type,** so Sign in, "Forgot password?" and Create account stay above the keyboard (they use `Screen` now). A drawn bottle prints a long first word a little smaller instead of leaving its label empty.
- **No spelling suggestions on names.** In brand, product, shade, search and your own name, iOS offered "Mana" for "Mané" right over the Save button, and a tap took it. `TextField` now passes `spellCheck` along with `autoCorrect`; notes and reviews keep both.
- **The message at the bottom stays above the keyboard,** and saving your name puts the keyboard away.
- **Every sentence in the app, read against what happens.** "Same brand and name" was also shown for a name that only looked alike, so it's gone. Delete account now says that products you added to the catalogue stay there, with a photo you shared for them. Past 40 new products in a day, "Add to the catalogue" said "Something went wrong"; it now says to do it tomorrow. VoiceOver says "we may cut it out", as the screen does.
- **Months on your jar:** past 60 the last digit isn't taken. Before, 99 showed an error but Save quietly removed the months you had. One month reads "1 month".
- **Two more promises made true:** removing a product only says "It leaves your shelf too" when it stands there, and the empty Empties page no longer promises how long a product lasted (the app never shows that).
- **"Get a reminder before it expires" says what's missing.** The opened date alone never gave one: a reminder needs After opening (or the date on the pack) too, and nothing said so. The hint now sits on the line that's still missing, on the product's page and on New product, and VoiceOver on Home's "When did you open…?" card says to add how long it lasts. After opening is still never guessed.
- **The Diary counts a product once.** Taking an opening date off and putting it back logs "Opened" twice, and the Diary folded that into "Opened · 2 products" with one product listed twice. The newest line now stands for both.
- **A new name shows everywhere at once.** After Save name, the field went back to the old name until the profile was read again, and your reviews kept it for up to 30 seconds. Search’s Top rated follows your own rating too, instead of up to 10 minutes later.
- **A long name of yours keeps clear of the menu button** on Profile.
- **The Edit routine page (`/shelf`) isn't linked from anywhere people go now**: the pencil edits on Home itself, and only the hidden collection pages open it. The fixes to it below keep it right for when it's linked again; nobody met these bugs in today's app.
- **"Save" on Edit routine ends at the page margin**, in line with everything below it. It sat 12 points further out, close to the edge of the screen.
- **Edit routine asks before it drops your changes.** Closing it, or pulling it down, threw away a new order, products and notes without a word. It asks Keep editing or Discard like the other pages; a first routine that starts filled in closes without asking until you change it.
- **Clear routine closes the page.** The routine was cleared, but the page stayed open and filled itself with everything in Have, ready to save, as if Clear had done the opposite.
- **Edit routine keeps your changes until you save or reload.** When the routine changed on another phone, or a first save failed half way, the page started afresh and your changes went without a message. Now the message shows, and after a half-failed first save, Save simply tries again.
- **Adding to a full routine takes you to the question.** With 18 products, tapping + only turned the button black: "Tap the product it should replace" and the products to pick from were several screens up.
- **Going back from Settings with a new name typed asks first**, like the other pages. It was dropped without a word. Signing out and deleting the account never wait for it.
- **Android's Back closes what's open first:** editing the routine on Home, Profile's sort menu, and a later step of Find a photo online. It left the app or the page instead. Read and tested in code only: there's no Android phone or emulator here.
- **On Android a product's photo can be removed, and its menu closed.** Android's dialog holds three buttons and dropped Remove and Cancel, so it asks in two steps there. iPhone is unchanged. Read and tested in code only.

## D121 · Home's products are your "routine", everywhere (25 Dec 2026)
Marina's choice. The same place was called "Routine", "your shelf" and "your shelf on Home"; now it's always **your routine**: the empty Home, adding and removing, the full message (18), the note ("Routine note"), New product's switch and what Remove says. "Shelf" stays for the whole collection ("Sign in to see your shelf", "Make your shelf"), for Profile's shelf view, and for how a product stands there (its photo, Polaroid or drawing). Code and database names keep `shelf`.

## D122 · No "new" count on the Diary (25 Dec 2026)
Marina's choice. Profile's menu said "18 new" next to Diary, with a dot on the menu button (D60, D61). It counted things you did yourself, so nothing in it was news. The label and the dot are gone, with the code that remembered when you last looked.

## D123 · Report a problem with a catalogue product (25 Dec 2026)
Marina's choice, from the mock. **Report a problem** sits in a product's ⋯ menu, above Remove, and opens "What's wrong?": Wrong photo, Wrong details, Listed twice or Something else, then Send report. It uses `report_product` from D81, which had no screen until now, and the admin console lists every reported product with its reasons (`admin_reported_products`), not only the ones people added themselves. The page of a product you don't have yet gets a ⋯ button for it, since mistakes are often noticed in search. Nothing is picked at first, so a quick tap doesn't send the wrong reason. A product only you see has no such line (D88: an admin checks it before publishing). Reports hold a reason but no note, so Something else says only that something is off. Migration `20261225111448_admin_reported_products` is on hosted.

## D124 · No page just for a message (25 Dec 2026)
Marina's choice. Tapping a product that had left the catalogue opened an empty page saying so. Now a pushed page with nothing to show closes itself, and the message at the bottom (D115) says why.
- **It isn't there any more:** "This product isn’t in the catalogue any more.", "…in your products any more.", "This collection / This routine isn’t here any more." The lists it was opened from are read again, so it leaves them.
- **It didn't load, and nothing saved has it:** "This product didn’t load. Check your connection." with **Try again**, which opens the page again. The connection is blamed only when it is the connection; a struggling server is said as such, and anything else is just "didn’t load". This takes the place of the "You're offline" page (D39) on these pages.
- **Opened from a link, with nothing behind it:** Search takes its place, with the same message.
- **Before saying it's gone, the server is asked.** The saved copy on the phone may be older than what you're opening.
- **No message for what you removed yourself.** Only the page in front closes; when two pages about the same thing close one after the other, it's said once.
- **Kept as they are:** Home, Search and Profile say it on the page, since there's nowhere to go back to; empty lists too ("No reviews yet"); and the page for a link the app doesn't know.
- One hook does it for every page (`src/lib/use-leave-empty-page.ts`); the rules are in `src/lib/empty-page.ts`, with tests. Without a connection it can take about 8 seconds to say so the first time, because the Supabase client tries four times before it gives up.

## D125 · Removing a product can be undone, and a public one stays (25 Dec 2026)
Marina's choice. Three fixes to taking a product out again.
- **Undo after Remove.** Removing deletes the product's notes, dates, used-up count, place in the routine and Diary lines, and nothing brought them back. It still asks first. Now "Removed …" comes with **Undo** for 8 seconds, on whatever screen is open, and the product is only hidden until then, so Undo brings everything back. It's deleted when the message goes: its time is up, another message takes its place, the app goes to the background, or a product is added or a routine saved. If the app is closed before that, the product is still there. Without a connection it's tried at once, and says it didn't work. Undo right after adding stays as it was. (`src/lib/removing.ts`)
- **A public product stays in the catalogue.** When the person who added a product removed it, and nobody else had it, the catalogue product went too, also after an admin had published it, though the app says "It stays in Beauty Shelf". Now only a private one goes (migration `20261225120945_keep_public_products`).
- **"I never had it" clears the opening and pack dates**, and so does Move to Want from "Not used up?". They came back with the one bought later, which could show as open or expired. How long it lasts after opening stays.

## D126 · My shelf: the routine, what else is open, and a drawer of spares (26 Dec 2026)
Marina's choice, from the mocks. The first step of the new design for having several of the same product. Home is now called **My shelf** and shows, from the top:
- **What needs you**, as before (D36), then **Routine** with its count and a pencil. A **+** beside the title opens Add a product; the pencil used to be there.
- **Also open:** everything in Have that isn't in your routine, newest first, two ledges at most; See all opens Have on Profile.
- **Spares:** a drawer with what you haven't opened. Tap it for the list, with **Open it** on each (opened today, with Undo). Several spares of one product are one row with ×2, the one with the earliest pack date first.
- **Empties** and **Want** as two tiles. They open those tabs on Profile until they get pages of their own.

**What counts as a spare** is worked out from what's saved already, so there's no migration (`src/domain/my-shelf.ts`): one in Have, not in the routine and without an opening date, when you have another of the same shade or size that's in use or that you've had longer. A product with no opening date and no twin counts as open, since most people never fill the date in.

**Edit mode is only for the routine.** Tap a product to write its note; the dashed note pills (D73) are gone and notes stay handwritten while you edit. The tray holds what's open; a spare is opened first.

**The kinds above the routine (D78) are gone.** The design moves the filter to a list of all products, which is a later step; until then there's no filter by kind.

## D127 · Several of the same product, everywhere (26 Dec 2026)
The rest of the design begun in D126: the product page, Want, Empties, Search and Profile. Marina asked to build everything already decided on the mocks. A routine of 20, daily logging, "getting ready" and friends are still open and are not built.

**No numbers on products.** Several of the same shade or size are told apart by what they are (a spare, in use, an empty), not by #1 and #2.

- **Product page (Yours):** Buy again, spares, using now, empties, each with one button (`bottle-timeline.tsx`, `bottle-actions.tsx`). The routine button and its note sit above it. The status chips (ItemPlaces) are gone.
- **Used up** asks at most one thing: open your spare, which takes the same place in the routine; or, with none left, buy it again or not. It asks neither when it's already in Want or marked Don't buy again. Before a spare is offered, it's saved as unopened, or it would count as the one in use.
- **Another one** is a personal product linked to the same shade, since a person can have a catalogue shade only once. That goes through `add_to_catalogue`, so it counts towards its limit of 40 a day.
- **Two open ones** stand as one with ×2 on My shelf.
- **Empties** come from the Diary's events, by month. An empty with no event still shows, without a date if none was saved.
- **Search:** yours first; + puts it on your shelf as opened, and the message offers It's a spare and Undo.
- **Profile:** numbers, All products, Diary, Your reviews, Archived. All products has the filter by kind that Home lost in D126.

**Out of Have without touching Empties.** "I never had it" would also have to answer for the ones used up before. "Take it out of Have" only takes out the one you have now: with empties, the product goes back to used up with its old date, and its count stays. It needs `take_out_of_have` (`20261226173707`, on hosted), because the trigger counts every change to used up. Without the function the app archives the product instead, and the count stays right too.

**⋯ acts on the one you have now (27 Dec).** Opened from Empties, the page is on the used-up one, and Remove took that and left the open one. Take it out of Have, Archive and Remove now go to the open one, else a spare (`menuActsOn`), and Empties stays as it is.

**The black message stays off the buttons (27 Dec).** Its Undo was right over Used up on the product page, and over Cancel in Search. On the product page it now sits on the photo; in Search it takes the place of "can't find it?" and the list ends above it (`useToastPlace`). Added from Search names the product, and that message closes when you leave Search, so "It's a spare" can't be read as another product.


**Text fields aren't reused on iPhone (27 Dec).** React Native keeps text fields that left the screen and gives them to the next page. iOS's yellow strong-password cover from Create account stayed on one, and the next field to get it ("Your name" on another page) hid what was typed. `modules/fresh-text-fields` tells React Native not to reuse text fields. It is native code, so it needs a new build. Remove it once React Native clears the cover itself.

## D128 · Confusing spots from the test report (27 Dec 2026)
Marina asked to fix the confusing parts of the whole-app test. Where this differs from an earlier decision, this one holds.

- **One way to remove one of several.** With another of the same in Have and no empties, "Take it out of Have" and "Remove" did the same thing. There is one row now, "Remove this one", and the page goes on to the other one (`outOfHaveRemoves`).
- **Undo after Used up, then Opened today,** takes back both. The message also says when it was your last spare and offers Add to Want.
- **A product only you can see** says so on every bottle of it, and by its rating and review ("Not public yet"). The Public label (D88) is gone: public is the normal case.
- **Add to your routine is off by default** in New product (was on, D49).
- **Found online keeps its height** from the moment brand and name are in, with or without photos (D86 showed it only with photos), so the form doesn't move under your finger.
- **Notes over a ledge are written out whole.** Each keeps to its own column, gets smaller if it must, and the ledge makes room (`placeNotes`). If the phone's text size changes while the app is open, they may fit badly until it is reopened.
- **Two notes, two names:** the routine note stands over the product, the private note is under its dates.
- **To rate** leaves out what you only have unopened.
- **Tools** are never asked for an opening or expiry date (`asksForDate`). You can still add one.
- **One empty ledge,** not two (D33), when you have products but no routine, so they show on the first screen.

## D129 · What the test report said to remove and to add (27 Dec 2026)
Marina asked for both lists of the whole-app test.

**Removed.** Nobody had a collection of their own on the hosted database, so nothing was lost. The tables stay, since the routine is one.
- **Collections and the shelf editor:** five screens nothing opened, with their looks, the drag list and the status picker.
- **"Used up. Buy again?" in Needs you.** Used up already asks (D127), and Empties and the product page have Buy again. "Don't buy again" stays.
- Components and functions nothing used.

**Added.**
- **Search** (`20261227120000_search_shades_and_typos`):
  - It looks in `find_text`, which is `search_text` plus the shades; a match in the brand or name comes first. `search_text` stays without them, because the duplicate checks compare it whole.
  - Sun cream, suncream, sunblock and sunscreen are one thing: named so, or SPF 30 and up on something for skin or body. Makeup with an SPF is left out.
  - **Typos:** only when nothing is found, words that aren't in the catalogue are swapped for the closest one that is (`correct_search`: one letter off, two from seven letters on; never short words or numbers). The page says "Results for “niacinamide”" and what didn't match. It only learns from products you can see.
- **Report someone else's review** (`20261227120100_report_reviews`): Report beside the date, four reasons, one open report per person and review, 20 a day. The admin console shows reported reviews first, with Remove and Keep it. It doesn't say who reported, and the author isn't told. A reported review stays up until an admin decides.
- **Search the catalogue** is the first row under +. From Want or Empties, what you add there goes to Want or Empties. On the page of a product with shades, that choice is the black button.
- **Names in Empties,** two lines at most, unless the page is about one product.

Until the two migrations are on the hosted database, Search works as before, and sending a report says it didn't work.

## D130 · The Journal, first part (29 Dec 2026)
A fourth tab for your days: photos of you, what you used, and a note. Private; nobody else sees it.

- **A day is its entries.** Each has a day, a time, up to ten photos, a note and any number of products, and needs a photo or a product. Several a day are fine. Past days can be added to, coming days can't. The time is when you save, also for a past day, and can't be edited yet.
- **The calendar** is the week, Monday first, or the whole month under its name. Swiping back lands on the last day with something saved. The day you're on has the same pen line as the plus.
- **Products are your own, not the catalogue's.** An entry points at your product. When you delete that product, the entry keeps its brand and name as they were. Archived and used-up products stay in old entries. Combining two of the same moves their entries over.
- **What it offers** is what you could have used that day, one tick for each product. Skin, Cheeks, Eyes, Brows and Lips are worked out from the name, because the catalogue only knows skincare, makeup and so on. A product it can't place is under All.
- **Same as last evening** (before 15:00, morning) is the last entry at that time of day with products. It opens as a list to untick, never saved straight away.
- **Photos** are in their own private bucket, `journal`, opened with links that expire, each with a small copy for the calendar. Deleting an entry or a photo deletes the files; when that fails, a list in the database (`journal_files_to_delete`) has the app try again. `delete-account` and `admin-users` empty the bucket too.
- **Leaving "What did you use?" asks first** (30 Dec) when photos you picked or ticks you changed would be lost: "Leave without saving?", in the phone's own popup, with Leave and Stay and no more words than that (`askToLeave`, shared with the add-product form). Just looking doesn't ask.
- **Taking a photo off asks first**: one taken with the app's camera is nowhere else.
- **Diary is now History** everywhere people read it, so it isn't mistaken for the Journal. The code and the `/diary` address keep the old name.

Needs `20261229150000_journal`, then `delete-account` and `admin-users` redeployed, before a build with the tab goes out. The camera and photo permission texts mention the Journal, which needs a new build.

## D131 · The Journal: videos and pins (29 Dec 2026)
- **Videos stand between the photos**, in the same ten places, up to 15 seconds each. The app allows half a second more, because cameras stop late, and saves 15. A longer one isn't cut: the app says how long it is and offers another, and keeps what was fine.
- **50 MB for a video.** 15 seconds in 720p, which the iPhone's picker makes, is around 10 MB, and a full HD original from Android fits too. 50 MB is also the most Supabase's free plan takes for one file. Photos stay at 5 MB, checked by the app; the bucket has one limit for both.
- **The iPhone's picker converts to H.264, 720p**: small, it plays everywhere, and iPhone doesn't ask for access to the whole library first.
- **A still picture beside each video** (`<name>.s.jpg`, up to 1280 on the long edge) is what the calendar, lists and product page show. The video itself loads only when you play it, and stops when you swipe or leave.
- **Recording isn't in the app**: it needs the microphone permission, which is off. The camera there takes photos; videos come from the library.
- **New package: `expo-video`**, Expo's own for this SDK. It has native code, so it needs a new build; an update over the air isn't enough.
- **A pin is a product of the entry on a photo of the entry**, one for each product, kept as a part of the photo's width and height, so it's the same spot at any size. Pinning a product again moves its pin, also from another photo. It goes with its photo or its product. Not on videos: things move.
- **You pin on the same part of the photo the entry shows**, so no pin ends up out of sight.

Part of the same migration, `20261229150000_journal`, which isn't on hosted yet.
