# 🗂 Personal Organizer

A set-and-forget assistant that lives **inside your own Google account** and
keeps your email, calendar, and text messages organized. No servers to run,
no subscriptions, no passwords handed to a third party — it's a single script
running under your own Gmail with permissions you grant yourself.

## What it does

Every 30 minutes it triages new mail:

| It sees… | It does… |
|---|---|
| Urgent language ("past due", "action required", "asap"…) | ⚑ Stars it, marks important, labels **Assistant/Flagged** |
| Email from your VIP list | ⚑ Same flag treatment |
| Bills & payment notices | Labels **Assistant/Bills** + **Action Needed** |
| Appointment / reservation confirmations | Labels **Assistant/Appointments** |
| Receipts & shipping updates | Labels **Assistant/Receipts** |
| Newsletters | Labels **Assistant/Newsletters** (out of your way) |
| Forwarded text messages | Labels **Assistant/Texts**, flags urgent ones |
| A date + time in a message | Builds a one-tap **➕ Add to Calendar** link for your digest (or auto-creates the event if you opt in) |

Every morning it emails you a **digest**:

- ⚑ Everything that needs your attention from the last 24 hours
- 📱 Text messages that came in
- 💳 Bills spotted
- 📅 Today's calendar
- ➕ Dates it found in your messages, each with an add-to-calendar link
- ⏰ Emails you sent that nobody answered in 3+ days (see Follow Up below)

## Setup — about 5 minutes

1. Open <https://script.google.com> and click **New project**.
2. Delete the placeholder code and paste in the entire contents of
   [`Code.gs`](Code.gs). Click 💾 Save (name it "Personal Organizer").
3. In the toolbar's function dropdown, choose **`setup`** and click **▶ Run**.
4. Google will ask you to authorize — this is *you* granting *your own script*
   access to *your own* Gmail and Calendar. Click through **Advanced →
   Go to Personal Organizer (unsafe)** → **Allow**. (The "unsafe" warning
   just means the script isn't a published app — it's yours.)
5. That's it. Triage starts immediately; your first digest arrives tomorrow
   at 7 AM.

Then set up text-message forwarding: **[PHONE_SETUP.md](PHONE_SETUP.md)**
(iPhone and Android instructions).

## Everyday use

- **Nothing required.** Labels appear in Gmail's left sidebar under
  **Assistant/**; flagged mail is starred.
- **Waiting on someone?** Apply the **Assistant/Follow Up** label to a thread
  you sent. If no one replies within 3 days, the digest nags you about it.
  Remove the label when it's resolved.
- **Add a calendar event** by tapping the ➕ link in the digest — it opens
  Google Calendar pre-filled; you just hit Save.

## Customizing

Everything lives in the `CONFIG` block at the top of `Code.gs`. After editing,
save and run `setup` once more.

| Setting | What it controls |
|---|---|
| `DIGEST_HOUR` | When the morning digest arrives (default 7 AM) |
| `VIP_SENDERS` | People whose email/texts always get flagged, e.g. `['boss@work.com', 'mom']` |
| `AUTO_CREATE_EVENTS` | `true` = auto-book events when a date **and** time are found; default `false` = suggest links instead |
| `FOLLOW_UP_DAYS` | How long before a Follow Up thread counts as stale |
| `SMS_SUBJECT_MARKERS` | Subject lines that identify forwarded texts |
| `*_KEYWORDS` | Word lists that drive each category — tune to your mail |

## Turning it off

Open the script → run **`resetAssistant`**. All timers stop; your labels stay
(delete them in Gmail if you want them gone too).

## Privacy notes

- The script runs on Google's servers under **your** account, with scopes you
  approved. Nothing is sent anywhere except the digest email — to you.
- Text forwarding is entirely under your control: your phone sends email to
  your own address. Turn it off anytime by deleting the shortcut/app rule.
- Revoke everything anytime at <https://myaccount.google.com/permissions>.

## Files

| File | Purpose |
|---|---|
| [`Code.gs`](Code.gs) | The whole assistant — paste into Apps Script |
| [`PHONE_SETUP.md`](PHONE_SETUP.md) | iPhone & Android text-forwarding recipes |
