# 📱 Getting your text messages into the organizer

The organizer lives in your Gmail, so texts get organized by **routing a copy
of them into your inbox**. Once they arrive with a recognizable subject line
(like `Text from Mom`), the script labels them `Assistant/Texts`, flags urgent
ones, and includes them in your morning digest.

> **Why forwarding?** No app or cloud service is allowed to silently read an
> iPhone's or Android's messages remotely — Apple and Google block that by
> design (which is good!). So the reliable, privacy-sane pattern is: your own
> phone forwards messages to your own email, and your own script organizes them.

Pick the section for your phone:

---

## iPhone

### Option A — Share-sheet shortcut (2 minutes, works for any message)

Best for: forwarding the messages *you* decide matter, with two taps.

1. Open the **Shortcuts** app → **+** to create a new shortcut.
2. Add action: **Send Email**
   - **To:** your own Gmail address
   - **Subject:** `Text from (ask each time)` — or just `[TEXT]` to keep it simple
   - **Body:** select the **Shortcut Input** variable
   - Turn **Show Compose Sheet** OFF so it sends silently.
3. Tap the ⓘ info icon → enable **Show in Share Sheet**.
4. Name it "Forward to Organizer".

Now in Messages: long-press a message → **More…** → select → **Share** →
**Forward to Organizer**. It lands in Gmail and gets triaged within 30 minutes.

### Option B — Auto-forward texts from specific people

Best for: always capturing texts from your VIPs (partner, boss, kids' school).

1. Shortcuts app → **Automation** tab → **+** → **New Automation**.
2. Choose **Message** → **When I get a message from** → pick the sender
   (iOS requires you to pick a sender or a keyword — it won't do "everyone").
3. Choose **Run Immediately** (so it doesn't ask each time).
4. Add action: **Send Email** to yourself:
   - **Subject:** `Text from <that person's name>`
   - **Body:** **Shortcut Input**
5. Repeat for each VIP. Add those same names to `VIP_SENDERS` in `Code.gs`
   so their texts also get starred.

### Option C — Messages in iCloud + a Mac (fully automatic, everything)

If you have a Mac that stays on, it can watch the Messages database and
forward everything automatically — ask Claude to build that companion script
if you want it. Without a Mac, Options A/B are what iOS allows.

---

## Android

### Option A — Auto-forwarding app (fully automatic, ~5 minutes)

1. Install an SMS auto-forward app from the Play Store — search
   **"SMS forwarder auto forward email"** (several free ones exist; pick one
   with good reviews and email support).
2. Create a rule: **All senders → forward to email → your Gmail address**.
   - If the app lets you set a subject template, use `Text from {sender}`.
   - If you'd rather not forward everything, make rules for key contacts only.
3. Grant it SMS permission when asked. Done — every text now lands in Gmail
   and gets triaged automatically.

### Option B — Google Voice (no apps at all)

If you use (or switch to) a **Google Voice** number for texting:
Voice settings → **Email** → turn on **Forward messages to email**.
Every text arrives in Gmail natively with subject `New text message from …` —
already one of the markers the script recognizes.

---

## Matching subjects to the script

`Code.gs` recognizes these subject markers out of the box:

```
SMS from …
Text from …
New text message …
[TEXT]
```

If your forwarding app uses a different subject, either change the app's
template or add your marker to `SMS_SUBJECT_MARKERS` in the CONFIG block,
save, and run `setup` again.

## Keeping forwarded texts out of your face

Want texts organized but *not* cluttering the inbox? Add a Gmail filter:

1. Gmail → search `subject:("Text from" OR "SMS from" OR "[TEXT]")`
2. Click the filter icon → **Create filter** → check **Skip the Inbox** and
   **Apply label: Assistant/Texts**.

They'll still appear in your morning digest — just not in your inbox.
