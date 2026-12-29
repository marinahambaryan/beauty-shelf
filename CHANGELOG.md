# Changelog

## Unreleased — Home v2: Want · Have · Used up, one shelf (11 Nov 2026)

### Changed
- **Leaving a Journal entry you haven't saved asks first**, when photos or picked products would be lost. (D130)
- **Fixes from testing with several people**: a Journal note changed on another device now replaces the old one here, instead of being overwritten by it, and a note you're writing is saved when you switch to another app; deleting your account says the Journal and videos go too; a screen reader tells two shades apart on Got it, Open it and Add date.
- **Journal**, a fourth tab: your days as a week or a month, with photos and short videos of you, what you used and a note. Pin products on a photo where you used them. Add photos or just products, start from the same as last time, change or delete it later. A product's page shows the days you used it. Only you can see it. Diary in Profile is now called **History**. Needs the `journal` migration, and `delete-account` and `admin-users` redeployed; not on hosted yet. Videos bring `expo-video`, so a new build. (D130, D131)
- **Several of the same product**: a product's page shows them as one line of life: Buy again, spares, the one you're using, empties. **I got another one** asks where it goes, **Used up** offers to open your spare, or to buy it again (Add to Want, or Don't buy again). Two open ones of the same stand on My shelf as one with ×2. (D127)
- **Take it out of Have**: in a product's ⋯ menu, for one you don't have after all. Empties stays as it was, and there's Undo. Uses the `take_out_of_have` migration (applied to hosted). (D127)
- **Pages for Want and Empties**: Want has **Got it** on every product; Empties stand by month, with "Your 2nd" and how long each lasted. (D127)
- **Search starts with yours**: products you have come first with where they are; + adds in one tap with **It's a spare** and Undo, and the black label moves it. Ratings show in results. (D127)
- **Profile is new**: your numbers, All products (sorting, filters, dates, swipes), Diary by month, Your reviews and Archived. The Want · Have · Used up tabs are gone. (D127)
- **My shelf**: Home shows your routine, what else is open, a drawer with your spares, and Empties and Want. Tap the drawer to open a spare. + adds a product, and editing is only for the routine: tap a product there to write its note. The filter by kind is gone for now. (D126)
- **Undo after removing a product**: "Removed …" has Undo for 8 seconds, which brings back everything: notes, dates, its place in your routine and its Diary lines. A public product you added stays in the catalogue when you remove it from yours, and "I never had it" clears its opening and pack dates. D125
- **No page just for a message**: when a product, collection or routine isn't there any more, or didn't load, its page closes itself. You're back where you tapped, and a message at the bottom says why, with **Try again** when it didn't load. (D124)
- **Report a problem** in a product's ⋯ menu: wrong photo, wrong details, listed twice or something else. A product you don't have yet has a ⋯ button for it too. (D123)
- **No "18 new" next to Diary**, and no dot on Profile's menu button: it only counted what you did yourself. (D122)
- **One name for Home's products: your routine**, instead of "Routine", "your shelf" and "your shelf on Home". (D121)
- **More fixes from using the app**: a product whose photo can't be loaded is drawn instead of leaving a gap; choosing a shade you already have keeps the buttons in reach; reminders about lent products can start again; shop links give cleaner brands and names; Search offers all categories when one has no match. Search forgives a stray full stop and hyphens; a connection that hangs counts as offline after 20 seconds; unknown links open the app's own page. Part of the link reading needs `product-from-link` deployed. (D120)
- **Undo on every reminder, and an easier product menu**: each answer on Home's card says what it did and can be undone; sheets close when you pull them down; a product's menu has Add another one, for a spare or another shade; a product in Want has "I have it now". (D119)
- **A night of using the app like a person**: dragging on the shelf no longer gets stuck, and the page scrolls while you carry a product; Undo puts a product back on its shelf with its note; leaving with unsaved changes asks first; date rows no longer fill themselves in; adding says when you already have it; Log out always works; offline and server errors say what's wrong. (D116)
- **Large text stays readable**: text follows the phone's text size up to a limit, so nothing breaks apart or overlaps. (D117)
- **Search ignores accents and apostrophes** ("loreal" finds L'Oréal), and names from older Russian and Korean shop pages are no longer garbled. Needs the `match_accents` migration and the `product-from-link` function, not on hosted yet. (D118)
- **Catalogue photo housekeeping** (admin): a replaced photo's old file is deleted when nothing uses it; the Products page offers **Delete unused photos** and **Make them smaller** (big photos become WebPs of at most 900 px). Cut-outs from `catalogue-photo` are capped at 900 px. Needs the `catalogue_photo_cleanup` migration and `catalogue-photo` redeployed. (D107)
- **Your photos stay put**: your own photos are kept on the phone by where they're stored, so they no longer download again after every change, and they show offline. Links still good for a while are reused. (D106)
- **Faster search as the catalogue grows**: the products rule looks up your products once per query instead of once per private product; about 20 times faster at 50,000 products. Needs the `products_rule_once` migration. (D105)
- **Bug fixes from the test pass** (D104): skincare no longer guessed as fragrance or makeup (patches, sleeping packs, pads, cleansing powders; ingredient lists and "no fragrance" ignored); stars-only ratings need no display name; adding straight to Empties uses the phone's date; long sign-up names lose the trailing space. Needs the `small_fixes` migration, and `product-from-link` and `import-catalogue` redeployed.
- **Sign-up and Settings say where your name shows**: "Shown on your profile and with reviews you write."
- **Admin: tidy names**: names in capitals or not in Latin letters are flagged on Recently added and To publish; a product's page offers a tidied name and has **Other names**, which search also finds it by. Needs the `product_other_names` migration. (D103)
- **Security tidy-up**: fixed search paths on 11 functions, no EXECUTE on trigger functions, nothing callable signed out. Needs the `security_tidy_up` migration. (D102)
- **Admin Reviews shows who wrote it**: each rating or review (stars-only ones too) shows the author's name and email, how many products they've rated (tap to see them all) and whether they have the product (Has it, Used it up, Only in Want, Not in their products). Needs the `reviews_with_author` migration. (D101)
- **Rate what you have**: only people with a product in Have or Empties (archived too, any shade) can rate or review it; a Want product says "You can rate it once it's in Have or Empties". Reviews you already posted stay editable. Needs the `rate_what_you_have` migration. (D100)
- **can't find it? add it here**: Search's results end above a fixed strip with a handwritten note and a + that opens Take a photo · Paste a link · Type it in, starting from what you typed. The old Can't find it? list is gone. (D92)
- **See a found photo on the glass before adding**: pick a photo under FOUND ONLINE and the photo square shows it cut out and standing on the shelf's glass, with Cut out / Polaroid cards to choose how it stands; or why it stays a Polaroid. (D90)
- **Cleaner cut-outs, made on your phone**: shop and found photos are cut out by your phone itself (iPhone on iOS 17+, Android), so busy and white backgrounds work too and products stand the same size as the catalogue's. Needs a new development build. (D89)
- **Private until published**: a product you add is yours (and anyone's who adds it too) until an admin publishes it; nobody else finds it in search. Its page says **Only you** or **Public**, and Home tells you when it's public. Needs the `private_until_published` migration. (D88)
- **Found photos reach the catalogue**: a photo found online or on a shop's page now becomes the catalogue photo when you add a product that has none, so everyone who finds it sees it, not just you. Admins can see these photos and fill in products added before. New `catalogue-photo` function and `found_photos_in_catalogue` migration (both on hosted). (D87)
- **Photos found online, right on the form**: type the brand and name on New product and a few photos of it found online appear under them; tap one to use it, or More for others and shops. The photo square's menu also has Find online. (D86)
- **Shop photos stand cut out**: a photo from a shop link or found online is taken off its background and stands on your shelf like a catalogue bottle; Find it online shows it before you choose. Two picture cards, Cut out and Polaroid, let you pick how it stands, there and on the product page. Busy backgrounds, white-on-white, sets and very wide products stay Polaroids. New `cut-out` function and `show_polaroid` migration (both on hosted). (D85)
- **Two of the same**: if you end up with the same product twice (after an admin merge, say), a Home card offers **Make it one** (keeps the Have one, with both notes, dates and rating; a Want becomes "on your list") or **Keep both**. (D84)
- **Nothing asked twice**: picking a product Beauty Shelf already has adds it straight away to Empties, Have or Want with the date, note and photo from the form. Products with shades ask "Which shade?" (with "Mine isn't listed"); a shade Beauty Shelf doesn't know yet is added to the product. Your own products show the catalogue's name once they're in it. (D83)
- **Which one is it?**: type "roundlab" + "toner" and press Add: one sheet shows the Round Lab toner you have, then the brand's toners found online (Birch Juice Moisturizing Toner, Pine Calming Cica Toner…) with a photo and shops, then Keep "toner". One tap adds it. **Empties · Have · Want** sits above the button (Have by default). Brands typed another way join the existing brand. Short names kept as typed are flagged for admins. Needs the `catalogue_names` migration (applied to hosted) and the updated `find-online` (deployed). (D82)
- **Finds it however you type it**: before adding, "roundlab" + "toner", or the name's words in another order, still finds the product you have or the one in the catalogue, and asks "Is it this one?". (D81)
- **Straight into the catalogue**: a product you add yourself joins the catalogue at once, with no review first; the page says "Added to Have and the catalogue · Undo" and shows an "In the catalogue" chip. **Find it online** on New product looks for photos and shops; a photo you pick stands on your shelf only (others see a drawing or your own shared photo), and the shops you keep show under Where to buy. Pages with only a Polaroid or a drawing have **Find a better photo**. Makeup opens with Shade. Admins check additions on **Recently added** (duplicate, no photo, reported; Fix, Merge, Remove). Needs the `add_to_catalogue` migration (applied to hosted), the `find-online` function (deployed to hosted) and the `BRAVE_SEARCH_API_KEY` secret. (D81)
- **Profile → Settings**: tapping your picture or name at the top of Profile opens Settings (the ☰ menu still has it too).
- **Sign in without the shelves**: sign in and sign up open with "Beauty Shelf" large on two lines and one handwritten note with an arrow to the form ("start here", "make it yours"); the little shelves are gone. (D80)
- **A product you don't have yet** looks like your own products' page (photo, shops, title, rating) without the Yours | Reviews tabs: pick a shade or size, read the reviews, then **I have it · I want it** at the bottom ("Used it up already?" for Empties). Adding opens its page with the sticker on and "Added to Want · Undo". (D79) **Remove from my products** replaces "Delete from library", and the confirmation says the product stays in Beauty Shelf.
- **Show one kind on your shelf**: once your routine holds two kinds or more, a row of small caps (ALL · SKINCARE · MAKEUP…) sits above the shelf; tap one and a pen circle draws round it while only those products stay, in your order. Tap it again, or All, for the whole shelf. Home always opens on All, and edit mode shows the whole shelf. (D78)
- **When the name isn't printed**: a photo of a pack with only a logo (a Dior lipstick, say) now asks "Is it Dior Addict Lipstick?" from what the pack looks like. Yes looks for that product, or fills in New product with it; No, or no guess, shows that brand's products in the category. A stronger model takes one more look when the first finds no name. Redeploy `read-pack` (done on hosted). (D77)
- **Shade and size**: New product has separate Shade and Size fields; mixed text from a shop page or a photo is split into the two. Needs the `shade_and_size` migration (applied to hosted). (D76)
- **One way to add**: Take a photo · Paste a link · Type it in; the photo screen asks "Is it one of these?" before the New product form. "Search by photo" and "Add it yourself" are no longer separate names. (D75)
- **Search in a category**: Browse (or a chip) puts the category in the search bar as a tag you can remove; results load 20 at a time as you scroll, with the total in the heading. Needs the `count_catalog` migration (applied to hosted). (D74)
- **Notes on Home**: in edit mode each product has its note in a dashed pill above it ("+ note" when empty); tap it to write or change the note in a small sheet. (D73)
- **Routine = Have**: a product moved to Want or used up leaves your routine shelf. Needs the `routine_is_have` migration (applied to hosted). (D72)
- **Never had it**: turning Have off asks whether you used it up or never had it, so a mistake doesn't land in Empties; "Not used up?" takes one back out. Needs the `not_used_up` migration (applied to hosted). (D71)
- **Add from Profile, search by photo, no copies**: a + on Profile opens Take a photo · Paste a link · Add it yourself. The camera in Search now searches by photo: it reads the pack and shows matches in your library and the catalogue, or opens Add it yourself filled in. Adding a product that's already in your library or the catalogue asks first. (D69)
- **Better category guesses**: the name now counts before the description, "fragrance-free" no longer makes something a fragrance, and curl mascaras, lash conditioners, lash curlers and body powder land in the right category. (D68)
- **About when?**: dates are picked with a row of stops (Today, 3 days … 6 months) or an exact date on a small calendar, instead of typing YYYY-MM-DD. (D67)
- **Shop photo as your Polaroid**: adding from a link keeps the shop’s photo privately as your photo, shown as a Polaroid until the catalogue photo is approved. (D66)
- **Read from your photo**: adding a photo on Add it yourself fills in the brand, name, shade or size and category from the pack, only where they're empty. Needs the ANTHROPIC_API_KEY secret and the `pack_reads` migration (applied to hosted). (D65)
- **Empty tabs on Profile**: an empty Empties, Have or Want shows its icon large, a short line and one button. (D65)
- **Polaroids**: your own product photos stand on the shelf as small Polaroids with the name handwritten. Once a product you added is in the catalogue, its catalogue photo shows instead, and you can switch back to your Polaroid on its page. Needs the `keep_own_photo` migration (applied to hosted). (D63)
- **Smoother sheets**: the menu and “Where is it?” fade their background in while only the sheet slides up. (D62)
- **One menu on Profile**: a ☰ button opens Diary, Archived and Settings; it shows a dot when the Diary has something new. (D61)
- **Diary on Profile**: Home is just your routine; the Diary opens from a clock button next to Settings on Profile, with a dot when something new happened. (D60)
- **Want, not “On your list”**: the sticker, the “Where is it?” switch, Profile’s lines and the diary all say Want now. (D59)
- **Collection icons**: Have (tick), Want (cart with a heart) and Empties (empty jar) show next to their names on Profile’s tabs, the add choices, “Where is it?” and the stickers on a product’s photo. (D58)
- **Empties**: the Used up collection is now called Empties (Have · Want · Empties). The dates and “Mark used up” keep their wording. (D57)
- **Share with everyone, by default**: products you add yourself go to review for the catalogue unless you switch it off; their page shows Only you · In review · In the catalogue · Not added under the title. (D56)
- **Add it yourself, shorter**: small photo beside Brand and Name, one guessed category chip, Have and Used up as tappable lines with their answers, and Shade, Link and Note behind “+” chips. (D55)
- **Add it yourself, where it goes**: the top of the page reads “Adding something [I have it ▾]”; the pill opens a dropdown (I have it · I want it · I used it up) instead of the Used up · Have · Want switch further down. (D54)
- **Floating labels**: every text field shows its name inside the box, and the name moves up onto the border when you tap in or type, so a filled field still says what it is. (D53)
- **Add it yourself, grouped**: fields sit in titled groups (Details, Category, Where you found it, Add to, Note) and show their names as placeholders inside the boxes instead of labels above them. (D52)
- **Category, one row**: Add it yourself shows the categories as one sideways-scrolling row of chips with a small icon each, instead of two rows of plain chips. (D51)
- **When it expires**: After opening is now one light open-jar symbol with a wheel of months (or any number you type), starting on what packs like it usually say; and you can add the **date on the pack**. Best before uses whichever comes first, even before you open it. Needs the `pack_date` migration (applied to hosted). (D50)
- **Open-jar symbols**: "Lasts after opening" is picked by the symbol from the pack (a jar with 6M, 12M, 24M on it) instead of "12 months", on Add it yourself and the product page.
- **Add it yourself, as on the wireframe**: title beside Back, your photo on a white card, the link shown under Where to buy on the product page, Opened? starting on Today with 12 months, Buy again Yes · Maybe · No (Yes or Maybe puts it on your list). (D49)
- **Add it yourself, more of yours up front**: the form is now The product (with a new optional link) and Yours. For Have it asks when you opened it and how long it lasts, and can put it straight on your routine shelf; for Used up, when, whether you'd buy it again and your rating. (D49)
- **Add it yourself, tidied to the design system**: Add to is the same Used up · Have · Want switch as the product page; Category and Add to are labelled like the text fields; "This shop only shared part of the details" is an info note, not an error; the From the shop pill is a full tap target; spacing and corners use the tokens.
- **Shorter Diary**: each row is the product's picture with a small badge for what happened, a few words ("Opened", "Added to Have") and the product's short name on one line. The same thing done to several products on one day folds into one row, "Added to Have · 3 products", that opens to show them. Times show only for today. (D48)
- **Calmer product page**: two tabs under the title, **Yours** and **Reviews**. Yours is your note (tap it to edit) and a short list (Opened, Best before, Buy again?) whose rows open their editor underneath; Reviews has the ratings, your public rating and the newest reviews. The photo credit is an ⓘ on the photo, and the stickers open Where is it?. (D47)
- **Needs you, shorter**: the card shows the product's picture with the reminder's icon on its corner, a two- or three-word headline ("3 weeks left", "Opened yet?") and the product's short name on one line, instead of a long sentence with the full name. (D46)
- **One shelf look**: your routine on Home now stands on the same glass as Profile's shelves, with each note handwritten above its product and an arrow pointing down. Empty shelves use the glass too. (D45)
- **Where to buy**: the shops that sell a catalogue product sit on its photo as a small stack of initials; tap it and they fan out with their names, each opening the shop's page. The catalogue team adds and orders the links in the admin console, which can now also replace a product's photo with another Open Beauty Facts photo, a photo from a shop page (with permission) or an upload; the credit follows the photo. (D44)
- **Real catalogue**: the hosted catalogue is now 59 well-known products (CeraVe, La Roche-Posay, The Ordinary, Maybelline, NYX, Nivea and more) with photos from Open Beauty Facts. Product pages credit the photo and link to the source. New products can be imported by brand or barcode. (D43)
- **Stickers instead of the status switch**: a product's photo shows HAVE, ON YOUR LIST and USED UP ×2 when it's in more than one place, and **Where is it?** changes them. Profile lists it on every tab it's in. Buy it again keeps it in Used up and puts it on your list. Products from a link name their shop under the title and offer to use your own photo while the catalogue one is coming. (D42)
- **Have tray**: editing your routine opens a tray of what's in Have along the bottom. Tap a product to put it in the next spot, or hold and drag it up to the spot you want; chips narrow it by category. The pencil and "Choose from Have" open it right on Home; notes are under "Notes". (D41)
- **Copy pass**: the words now match the writing guide everywhere — Have / Want / Used up in Profile's empty states, "Add it yourself", "Suggest for the catalogue", "Later" on every reminder, "Remove" for the routine, and plainer error messages without "Please".
- **Design tokens everywhere**: one warm-grey scale and a fuller set of text styles, used by every screen instead of hand-picked values. Some greys and line spacing shift very slightly to match the wireframe. (D40)
- **Works offline**: the app opens on what you last saw — library, shelf, Diary, product pages — even with no connection, and says "Offline · showing what's saved". Saves don't pretend: offline they fail with "Nothing was saved" and keep your changes on screen. Back online, everything refreshes by itself. The saved copy is removed when you log out. (D39)
- **Photo coming soon**: products added from a link stand as a drawing instead of the shop's photo, and **Suggest it for the catalogue** (on by default) sends them for review. Once approved, the catalogue photo the team chose replaces the drawing, and Needs you and the Diary say it joined the catalogue. (D38)
- **Archive**: ⋯ → Archive takes a product out of Used up · Have · Want without deleting it; add a reason (expired, didn't suit, gave away, lent, lost, or your own words) whenever you like. Expired products get a bold band on their page and in Needs you with **Toss it** / **Still using it**. Lent products remember who has them and remind you; **Got it back** returns them to Have. Archived products are listed under Profile → Archived. (D37)
- **"Needs you", one at a time**: Home's reminders are now one black card above the shelf, with the answer and Later; the next one follows, then "All caught up". No more tags on the shelf, and buy-again reminders live in the card. (D36)
- **Sign in and sign up, redesigned**: the shelf shows from the first screen, with Welcome back / Make your shelf. **Forgot password?** emails a link that opens Set a new password in the app. Sign up asks what to call you (optional, private) and no longer asks to confirm the password. Check your email has Open Mail, Resend the link and Change the email. (D35)
- **Add from a link**: when Search finds nothing, Paste a link from any shop or brand site. Beauty Shelf reads the page and opens the form filled in (brand, name, shade or size, category, the shop's photo), or offers the catalogue product if it's already there. The link is saved, so the product page can open the shop. The shop's photo stays private and is never sent to the catalogue. Needs the new `product-from-link` server function deployed. (D34)
- **Empty states show the empty shelf**: dashed outlines on the ledge and a handwritten note, then a short title, a line and a small Find products button. Home with products in Have but no routine shows a peek at them and Choose from Have. Each Profile tab has its own message; Used up has no button. The count boxes are gone from Home. (D33)
- **Home: Routine · Diary tabs.** Home's title is now two tabs. Routine is your shelf, what needs you and the counts; Diary is everything you did, newest first, grouped by Today, Yesterday, This week and Earlier. The tab bar shows the current tab in a black circle, and Home's icon is a shelf. (D32)
- Statuses read **Want, Have, Used up** everywhere (labels only; the database keeps `wishlist / owned / finished`). They are listed in life order: want it, have it, used it up.
- Profile shows three tabs, Want · Have · Used up, opening on Have. "All" is gone from Profile.
- The product page sets status with one segmented control instead of chips. "Finished on" reads "Used up on".
- **Home v2, phase 2**: one shelf of up to 18 products (was 12), packed onto ledges by product size, so makeup fits about six to a ledge and bottles about four. No shelf switcher on Home. Below the shelf: your recent activity (last five things you did) and three count boxes linking to Want, Have and Used up. The shelf editor adds from Have only. (D23)
- **Home v2, phase 3**: products in Have or Used up can carry the date you opened them and how long they last after opening (3–24 months). The product page shows "Best before … · 3 weeks left". Home gains a **Needs you** strip, at most three cards: something expiring (Mark used up), something used up you'd buy again (Add to Want), something in use or just bought without an opening date (Opened today). Later / Skip hides a card on this device until its situation changes. Opening something shows in recent activity. (D24)
- **Home v2, phase 4: public ratings and reviews.** Catalogue products can be rated and reviewed for everyone; reviews show your display name, never your library, status, notes or dates. Product pages show "★ 4.3 (128)" under the name, **Your rating** (marked "Public, with your name") and **From everyone**: the average, how the stars spread, the three newest reviews and "See all". A rating you gave before stays private until you choose "Share my rating". The review sheet asks for a name the first time. Admins can list and remove reviews. Products added manually keep a private rating only. (D25)
- **Search, redesigned**: the search bar moves to the bottom, above the tab bar, and rides up with the keyboard; Cancel goes back. Idle, Search shows recent searches as chips (with Clear), six categories to browse, and **Top rated** (products at least three people rated). Results list matching brands, then products as rows with + to add, or where it already is in your library. The camera in the bar adds a product yourself. Same screen for Add product. (D26)
- **Profile, redesigned**: Want · Have · Used up tabs with counts; each shows as a shelf (your notes on the glass) or a list (expiry, opening date, used-up date). Sort by Custom order, Recently added, Expiring soon, Name, Brand or My rating. Touch and hold a product on the shelf, then drag it to set your own order; it saves when you let go. Settings is the sliders button; Log out is in Settings. (D27)
- **Rearrange like an iPhone**: touch and hold a product on My routine and the shelf jiggles; drag any product, tap − to take one out (it stays in Have), tap Done to finish. (D31)
- **My routine**: Home's shelf is now "My routine — what you use now · 14 of 18". Drag a product on the glass to reorder it; the order saves straight away. Edit routine adds from Have. Profile keeps its shelf and list views but drops drag and drop and Custom order; products in your routine show "In routine" in the list. (D30)
- **"Needs you" on Home, now tags on the shelf**: a small tag hangs over the product it's about ("3 wks", "opened?"); tap it for the action, Later, or the product. Used-up products to buy again get a line below the shelf, and a line under the title says how many things need you. Replaces the strip of cards. (D29)
- **Product page, redesigned after the v2 wireframe**: edge-to-edge photo with Back and More (…), brand above a large name, and a **Yours** section (only you see it) with Want / Have / Used up, your note in handwriting, an **Opened** card with a bar to best-before, and Would you buy it again. The Save changes bar sticks to the bottom while something is unsaved. Delete is in More. The Unopened / Using / Paused choice is gone; the opening date replaces it. (D28)
- **Collections hidden for now**: no Collections tab and no Save button on the product page. Nothing is deleted.
- Settings and delete messages now say that ratings and reviews you share are public, and that your name shows next to them.

## 0.8.0 — Send to the catalogue, admin console (2 Nov 2026)

### Added
- **Send to catalogue**: a product added manually can be sent for review from its page, with an optional note. The page says what is shared first, and shows when it's waiting, added or not added, with the reason. Notes, ratings and everything else in the library stay private.
- Admin console support (D22): migration for admins, submissions and the activity log, the `admin-users` Edge Function, and 30 database tests. The console itself is the separate `beauty-shelf-admin` project.

## 0.7.0 — Hosted project, builds, CI (31 Oct 2026)
- Hosted Supabase project `beauty-shelf` (Frankfurt) with all migrations, the catalogue and the delete-account function (D21).
- `eas.json` build profiles pointing at it; iOS export-compliance flag in `app.json`.
- GitHub Actions: typecheck, lint, unit and database tests on every push.
- The app signs out a saved login whose account no longer exists.

## 0.6.0 — Milestone 4: more shelves, drag to arrange (1 Nov 2026)

### Added
- **Several shelves**: tap the shelf's name on Home to switch shelves or start a **New shelf**. Each shelf has its own name, up to 12 products and its own notes; Home remembers which one you were looking at on this device (D20).
- **Drag to arrange**: in Edit shelf, drag a product by its handle (⋮⋮) to move it; the rest slide out of the way. Screen readers get Move earlier / Move later on the handle. A light tap of haptics on phones.
- **Full shelf**: adding a 13th product asks which product it replaces.
- **Rename and delete** a shelf from its editor (products stay in your library).
- Migration drops the one-shelf limit; `expo-haptics`. Tests: 1 database test (several shelves), 4 unit tests (drop position, which shelf Home shows).

## 0.5.0 — Milestone 3: collections and the Shopping List (31 Oct 2026)

### Added
- **New collection** (Profile → Collections → +): a name and a look — mini shelf, pouch, wire basket or board — previewed with your own products (D19).
- Collections are drawn in their look on your profile: mini shelves take a full row, pouches, baskets and boards sit two to a row.
- **Collection page**: the collection in its look, its products, **Add products** (pick several from your library at once), **Edit** to move products earlier/later or take them out, and a ••• menu to rename, change the look or delete (products stay in your library).
- **Shopping List**: tick things off, set how many (1–99), take things off, and **Bought it — add to library** puts the product in your library as Owned, then takes it off the list or keeps it ticked.
- **Save to collection** (+ on a product page): tick the collections and the shopping list the product belongs in, or start a new collection with it.
- Migration `collections.look`; tests: 2 database tests (looks, rename with version check, delete, membership, reorder, shopping items), 9 unit tests (collection rules, name check).

## 0.4.0 — Design: Shelf + Pinboard (30 Oct 2026)

### Changed
- New look: a Pinterest-simple black & white app around the glass shelves. Geist for everything, Caveat for handwriting on the glass; outlined search fields, pill buttons and chips, grey photo tiles.
- Floating tab bar with three icons: **Home**, **Search**, **Profile** (the separate Library and Collections tabs are gone).
- **Home**: "My shelf" on glass ledges with the notes written above products, a pencil button to edit the shelf, and the owned · wishlist · finished counts (each opens your products).
- **Search**: catalogue search with recent searches (kept on this device), category chips, "Can't find it? Add it manually", and a two-column photo board where each tile adds the product or shows its status if it's already yours.
- **Profile**: Products (3-column photo grid with All / Owned / Wishlist / Finished) and Collections (boards). Name and account moved to **Settings**.
- **Product page**: big photo card, "Add to shelf" toggle, status pill, usage and "buy again" chips, star rating.

### Added
- **Edit shelf**: choose what stands on the shelf (up to 12), move products earlier or later, write a short note on the glass above each, then Save (D17).
- Collection page (shelf shown as ledges, other collections as a grid).
- Migration `collection_items.note` and RPC `save_shelf_layout`; `react-native-svg`, `@expo-google-fonts/geist`, `@expo-google-fonts/caveat` (IBM Plex Mono and Inter Tight removed).
- Tests: 1 database test (notes per placement), 3 unit tests (recent searches).

## 0.3.1 — Catalogue images (29 Oct 2026)
- Five skincare products with packshots: Dr. Althea 345 Relief Cream, Purito Seoul Mighty Bamboo Panthenol Cream, Round Lab 1025 Dokdo Toner and Cleanser, Anua Azelaic Acid 10 Hyaluron Redness Soothing Serum.
- Public `catalog-images` bucket; image paths resolved against the configured Supabase URL (D16).
- Search results show a thumbnail. `npm run demo:user` adds the new products too.

## 0.3.0 — Milestone 2: adding products (28 Oct 2026)

### Added
- **Add product**: catalogue search (debounced, category filter) with "Can't find it? Add it manually" always visible.
- Product page with a shade/size picker (skipped for single-variant products), Owned / Wishlist / Finished and an optional note. Shades already in the library are marked, and adding one again opens the existing entry instead.
- **Add manually**: brand, name, shade or size, category, status, note and an optional photo (library or camera).
- **Library item editor**: status, usage, rating, "Would you buy it again?", finished date and notes, saved together with a version check; your own photo (add, change, remove); delete with a confirmation that says what's lost.
- Library cards, Home shelf bottles and Home index rows open the item; "+ Add" on Home and Library.
- Migration `library_items.photo_path`; `expo-image-picker` and `expo-image-manipulator`.
- Tests: 21 more unit tests (editing rules, form schemas, version-checked saves, photo upload and clean-up order), 3 more database tests (photo folder rule, version bump, stale save).

## 0.2.0 — Redesign and real catalogue (28 Oct 2026)
- Direction D "Apothecary" design on white; real 15-product seed catalogue without images (see D11, D13).

## 0.1.0 — Milestones 0 + 1 (27 Oct 2026)

### Added
- Expo SDK 58 app scaffold with Expo Router (`src/app`), typed routes, strict TypeScript, ESLint, Jest.
- Supabase schema: profiles, brands, products, product variants, personal products, library items, product events, collections, collection items.
- Invariants enforced in the database: exactly-one product reference, one library entry per user + variant, one Shopping List, one shelf (MVP), 12-slot shelf capacity, same-owner membership, usage state only when owned.
- RLS on every table, column-level grants, private photo bucket with per-user folder policies.
- RPCs: catalog search, duplicate-safe add, manual product creation, version-checked reorder, atomic shelf save, mark-purchased.
- Automatic profile + Shopping List provisioning on sign-up; append-only history events.
- Fictional seed catalog (7 brands, 15 products, shades and sizes).
- Email/password sign up, sign in, persisted session, sign out; profile display name; account deletion via Edge Function.
- Home (counts, recent items), Library (All/Owned/Wishlist/Finished, search, category filter, sort), Collections list, Profile — all reading live data with loading/error/empty states.
- Design tokens (ivory / charcoal / muted rose, editorial serif headlines) with verified AA contrast.
- 40 database tests, 14 unit tests.

### Known limitations
See `docs/PLAN.md` → Milestone 1.
