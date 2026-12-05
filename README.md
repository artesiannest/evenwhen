# Even When ♡
A private English-language web companion. Welcome artwork supplied by the creator. Nela is an AI, not Nest.

## Preview
Open the folder through a static HTTP server (e.g. `python -m http.server 8080`), then visit http://localhost:8080. With blank config only the public welcome and sign-in pages are available. Both private areas remain locked until Supabase is configured. There are no demo passwords or guest accounts.

## Deploy on GitHub Pages (no Vercel)
1. Create a free Supabase project. Run `supabase/schema.sql`, then `supabase/knowledge.sql` in SQL Editor.
2. In Authentication, disable public sign-ups. Create two invited users manually (creator and recipient). Copy their user UUIDs. In SQL Editor run:
   ```sql
   insert into public.profiles(id,role) values ('CREATOR-USER-UUID','creator'),('RECIPIENT-USER-UUID','recipient');
   ```
3. Copy your full project URL (https://PROJECT-REF.supabase.co) and public publishable key or legacy anon key into config.js. The supplied project URL and publishable key are prefilled in config.js. Never use a service role key in the frontend.
4. Install Supabase CLI, log in and link to your project. Set the Groq key in Edge Function secrets:
   ```sh
   supabase secrets set GROQ_API_KEY=YOUR_KEY
   supabase secrets set GROQ_MODEL=llama-3.3-70b-versatile
   supabase functions deploy smart-responder
   ```
   Choose a model available in your Groq account if the default is unavailable. Never add the Groq key to GitHub.
5. Create a repository named even-when and upload all project contents at its root. In Settings > Pages choose Deploy from a branch > main > /(root). The site should appear at https://YOUR-USERNAME.github.io/even-when/ after publishing. No Node build is necessary.
6. Verify both accounts, wrong-role sign-in, direct URL access while signed out, logout, private and shared check-ins, letter gate, journal isolation, photos, AI quota and mobile layout before sharing. GitHub Pages source assets are public; only publish artwork you are comfortable making public. For private artwork use Supabase private storage instead.

## Existing Edge Function
The configured function slug is smart-responder. It must be deployed at /functions/v1/smart-responder. To update it in Dashboard, open smart-responder > Code and paste supabase/functions/smart-responder/index.ts. Keep the existing auth validation; the legacy JWT gateway setting can be disabled if it rejects valid modern user tokens because the function itself validates membership through Supabase. No additional database changes are needed if schema and knowledge SQL were run.

## Privacy and limitations
Private by default. A picture and story unlock special letters; comfort letters and Nela remain available regardless. Check-ins require a photo and story to submit. Private save and explicit Send to Nest are separate actions; both open letters. On mobile, Take a photo requests the device camera (browser support varies), while Choose from gallery opens the file picker. Photo metadata is removed via canvas re-encoding. Chat stays in memory but is transmitted to Groq when live. The daily AI cap is 30 calls per user. The public welcome page contains no private data. Recipient sign-in is #login. Creator sign-in is at the separate admin/ directory (for example https://YOUR-USERNAME.github.io/even-when/admin/). No creator sign-in link appears on Welcome or Recipient Login. The admin URL is not a security boundary; Supabase role validation and RLS enforce access. Supabase validates both account credentials and the role from the protected profiles table. A recipient cannot access the creator dashboard, and a creator lands in Creator Studio. Sessions stay in memory (reload requires sign-in again) and expire automatically. Live credentials and actual cloud deployment are not included. The owner must configure the service and test it. Free quotas may change. If AI is unavailable, all static comfort features remain usable.

## Knowledge sources
The seed contains 15 brief original English notes from readable uploaded PDFs and accessible Google Books synopses. Two career article attachments are duplicate copies. Selected opening pages of the scanned Hidup Sekali Berarti Lalu Mati PDF were reviewed using OCR; the knowledge addition is explicitly limited to those pages. The FlipHTML5 and Scribd Buku Motivasi Hidup links could not be read substantively, so they are not represented as verified knowledge. Add reviewed, licensed paraphrases to the knowledge table when accessible. The supplied popular and religious books are reflective resources, not clinical evidence. Sources shown by Nela are retrieved reference notes, not guaranteed citations for every sentence.

## Daily content and gallery
Open When contains six categories and Little Joys contains four. Each has 365 unique combinations of category-specific opening, action, and closing text, with rotating titles (3,650 messages total). The same day's content is consistent and changes at local midnight; cycles repeat after 365 days. Home uses device-local date/time and updates every second. Our Little Memories displays authenticated user's private check-in photos grouped by date and filterable by month; photos are fetched with temporary signed URLs. No database changes are required.

## First-login welcome letter
Existing projects: run supabase/migrations/first_letter.sql in SQL Editor to remember acknowledgement across devices; without migration the app remembers it per browser and account. The letter is shown on the first recipient login after this update and is available again from the sidebar. Creator remains unaffected. Redeploy smart-responder to avoid U+2014 in AI responses; the frontend also sanitizes displayed text.

## Creator dashboard and daily encouragement (Build 17)
Run supabase/migrations/shared_content.sql to enable sharing and revocation of check-ins and explicitly selected diary, chat or general notes. No historical private content is exposed. Users may submit a photo and story privately or choose Send to Nest; both unlock special letters. Run supabase/migrations/knowledge_addition.sql once to add the reviewed OCR excerpt. Redeploy smart-responder with the updated prompt. There are 36 categories with 365 distinct title/message combinations per category (13,140 total). Each click advances to the next combination, in addition to daily rotation. Creator-written letters do not change; prepared encouragement letters are separately marked. The two original motivation-book links remain unverified and are not used to fabricate advice.

## Creator workspace (Build 18)
The admin sidebar groups Overview, shared inbox, daily stories, photo gallery, mood tracking, diary pages, Nela messages, other notes, personal letters, encouragement library, Nela knowledge, and Settings. Content filters include date range, search, mood, sort, and local read status. Read labels are browser-local, not shared with the recipient. All shared data uses existing Supabase policies; no new SQL is required if Build 17 migrations were installed. The knowledge and encouragement library pages are read-only previews.

## Creator content management (Build 19)
Run supabase/migrations/content_management.sql once in SQL Editor. The Creator can create, read, edit and delete personal letters and manage prepared encouragements with overrides, including hiding original messages, restoring/resetting variants and creating/deleting custom messages. The bank has 37 categories with 365 baseline variants (13,505), plus creator additions. Recipient loads published edits upon sign-in. The dedicated Shared Notes menu allows sending selected text and reviewing or revoking sharing. The gallery detail no longer shows sharing buttons. Check-in primary submit explicitly sends the photo, story and mood to Creator, with a private alternative. Historical private entries, diaries and chats are not silently exposed.

## Full encouragement catalog (Build 20)
The Creator bank now opens with all 13,505 baseline messages in 37 categories, searchable globally with status and category filters, 25/50/100-row pagination, and direct page navigation. Run supabase/migrations/seed_message_catalog.sql once; this creates or updates the content-management schema and inserts all baseline rows without overwriting previous customizations. The final SQL result should show baseline_count = 13505. Seed rows are filtered out of the authenticated client override fetch to avoid unnecessary bandwidth. The frontend renders the exact same prepared catalog with published overrides.

## Games catalog (Build 22)

For an existing Supabase project, run `supabase/migrations/games_catalog.sql` in SQL Editor. Creator Studio → Content Management → Games accepts a title, an HTTPS cover image URL, and an HTTPS game link. Recipients can open published entries from Games. The catalog starts empty. The game opens in a new tab.

## Game cover upload (Build 23)

For an existing project, run only `supabase/migrations/games_cover_upload.sql` for this update. Creator Studio → Games accepts JPG, PNG, and WebP covers from the device, up to 5 MB. Edit without selecting a new file to keep the current cover. Existing link-based covers remain readable until replaced. Storage serves uploaded covers via expiring signed links.
