/**
 * ═══════════════════════════════════════════════════════════════════
 *  PERSONAL ORGANIZER — Gmail + Calendar + Texts assistant
 * ═══════════════════════════════════════════════════════════════════
 *
 *  What it does, automatically:
 *   • Sorts incoming mail into labels: Action Needed, Bills,
 *     Appointments, Receipts, Newsletters, Texts
 *   • Stars + flags anything urgent (or from your VIP list)
 *   • Spots dates/times in messages and builds one-tap
 *     "Add to Calendar" links (or auto-creates events if you opt in)
 *   • Watches threads you label "Assistant/Follow Up" and nags you
 *     when nobody has replied in a few days
 *   • Emails you a morning digest: flagged mail, new texts, bills,
 *     today's calendar, suggested events, overdue follow-ups
 *
 *  SETUP (one time):
 *   1. Go to https://script.google.com → New project
 *   2. Delete the placeholder code, paste this whole file, hit Save
 *   3. In the function dropdown pick `setup`, press Run, and approve
 *      the permissions (it's your own account granting itself access)
 *   4. Done. Triage runs every 30 minutes; digest arrives daily.
 *
 *  To stop everything: run `resetAssistant`.
 *  To customize: edit CONFIG below, save, and run `setup` again.
 */

var CONFIG = {
  // Hour (0–23) the daily digest email is sent
  DIGEST_HOUR: 7,

  // People whose email should always be flagged, e.g. ['boss@work.com', 'mom']
  // (matched against the From header, so partial names work)
  VIP_SENDERS: [],

  // Set true to auto-create calendar events when a message contains an
  // explicit date AND time. Default false = digest shows a one-tap
  // "Add to Calendar" link instead, so you confirm before it's booked.
  AUTO_CREATE_EVENTS: false,

  // Days to wait before nagging about a "Follow Up" thread with no reply
  FOLLOW_UP_DAYS: 3,

  // Subject prefixes that mark forwarded text messages
  // (match these to whatever your phone forwarding setup uses — see PHONE_SETUP.md)
  SMS_SUBJECT_MARKERS: ['SMS from', 'Text from', 'New text message', '[TEXT]'],

  // Keyword lists — tweak freely
  URGENT_KEYWORDS: [
    'urgent', 'asap', 'action required', 'action needed', 'past due',
    'overdue', 'final notice', 'time sensitive', 'respond by',
    'due today', 'due tomorrow', 'immediately', 'important:'
  ],
  BILL_KEYWORDS: [
    'invoice', 'payment due', 'amount due', 'balance due', 'autopay',
    'statement is ready', 'statement available', 'premium due',
    'payment reminder', 'billing'
  ],
  APPOINTMENT_KEYWORDS: [
    'appointment', 'reservation', 'is confirmed', 'rsvp', 'itinerary',
    'check-in', 'booking confirmed', 'your visit', 'scheduled for',
    'meeting invitation', 'invites you'
  ],
  RECEIPT_KEYWORDS: [
    'receipt', 'order confirmation', 'your order', 'has shipped',
    'out for delivery', 'was delivered', 'tracking number'
  ],

  // How many inbox threads to look at per triage run
  MAX_THREADS_PER_RUN: 50
};

// Label names (change if you like; slashes create nested labels in Gmail)
var LABELS = {
  PROCESSED:    'Assistant/Processed',
  FLAGGED:      'Assistant/Flagged',
  ACTION:       'Assistant/Action Needed',
  BILLS:        'Assistant/Bills',
  APPOINTMENTS: 'Assistant/Appointments',
  RECEIPTS:     'Assistant/Receipts',
  NEWSLETTERS:  'Assistant/Newsletters',
  TEXTS:        'Assistant/Texts',
  FOLLOW_UP:    'Assistant/Follow Up'
};

// ═══════════════════════════════════ SETUP / TEARDOWN ═══════════════

function setup() {
  // Create all labels
  Object.keys(LABELS).forEach(function (k) {
    getOrCreateLabel_(LABELS[k]);
  });

  // Wipe our old triggers, then install fresh ones
  removeAssistantTriggers_();
  ScriptApp.newTrigger('triageInbox').timeBased().everyMinutes(30).create();
  ScriptApp.newTrigger('sendDailyDigest').timeBased()
    .atHour(CONFIG.DIGEST_HOUR).everyDays(1).create();

  // Run once now so you see results immediately
  triageInbox();

  Logger.log('✓ Setup complete. Triage runs every 30 min; digest daily at ' +
    CONFIG.DIGEST_HOUR + ':00. Run resetAssistant() to stop everything.');
}

function resetAssistant() {
  removeAssistantTriggers_();
  PropertiesService.getScriptProperties().deleteProperty('eventSuggestions');
  Logger.log('✓ All assistant triggers removed. Labels were left in place.');
}

function removeAssistantTriggers_() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    var fn = t.getHandlerFunction();
    if (fn === 'triageInbox' || fn === 'sendDailyDigest') {
      ScriptApp.deleteTrigger(t);
    }
  });
}

// ═══════════════════════════════════ TRIAGE ═════════════════════════

function triageInbox() {
  var threads = GmailApp.search(
    'in:inbox -label:' + searchName_(LABELS.PROCESSED) + ' newer_than:3d',
    0, CONFIG.MAX_THREADS_PER_RUN
  );
  if (!threads.length) return;

  var processed = getOrCreateLabel_(LABELS.PROCESSED);
  var suggestions = loadSuggestions_();

  threads.forEach(function (thread) {
    try {
      var msgs = thread.getMessages();
      var msg = msgs[msgs.length - 1];
      var subject = msg.getSubject() || '';
      var from = msg.getFrom() || '';
      var body = safePlainBody_(msg);
      var haystack = (subject + '\n' + body).toLowerCase();

      var isText = isForwardedText_(subject);
      var isUrgent = matchesAny_(haystack, CONFIG.URGENT_KEYWORDS);
      var isVip = matchesAny_(from.toLowerCase(), CONFIG.VIP_SENDERS);

      // ── Category label (first match wins)
      if (isText) {
        thread.addLabel(getOrCreateLabel_(LABELS.TEXTS));
      } else if (matchesAny_(haystack, CONFIG.APPOINTMENT_KEYWORDS)) {
        thread.addLabel(getOrCreateLabel_(LABELS.APPOINTMENTS));
      } else if (matchesAny_(haystack, CONFIG.BILL_KEYWORDS)) {
        thread.addLabel(getOrCreateLabel_(LABELS.BILLS));
        thread.addLabel(getOrCreateLabel_(LABELS.ACTION));
      } else if (matchesAny_(haystack, CONFIG.RECEIPT_KEYWORDS)) {
        thread.addLabel(getOrCreateLabel_(LABELS.RECEIPTS));
      } else if (haystack.indexOf('unsubscribe') !== -1) {
        thread.addLabel(getOrCreateLabel_(LABELS.NEWSLETTERS));
      }

      // ── Urgency / VIP flagging
      if (isUrgent || isVip) {
        thread.addLabel(getOrCreateLabel_(LABELS.FLAGGED));
        if (!isText) thread.addLabel(getOrCreateLabel_(LABELS.ACTION));
        GmailApp.starMessage(msg);
        thread.markImportant();
      }

      // ── Date/time detection → calendar suggestions
      // (skip newsletters/receipts — their dates are mostly noise)
      var isNoise = !isText &&
        (haystack.indexOf('unsubscribe') !== -1 ||
         matchesAny_(haystack, CONFIG.RECEIPT_KEYWORDS));
      if (!isNoise) {
        extractEventCandidates_(subject, body, msg.getDate()).forEach(function (c) {
          if (CONFIG.AUTO_CREATE_EVENTS && c.hasTime) {
            autoCreateEvent_(c);
          } else {
            suggestions.push({
              title: c.title,
              startMs: c.start.getTime(),
              endMs: c.end.getTime(),
              source: from.replace(/<.*>/, '').trim() || from,
              snippet: c.snippet
            });
          }
        });
      }

      thread.addLabel(processed);
    } catch (e) {
      Logger.log('Triage error on thread "' + thread.getFirstMessageSubject() +
        '": ' + e);
    }
  });

  saveSuggestions_(suggestions);
}

function isForwardedText_(subject) {
  var s = (subject || '').toLowerCase();
  return CONFIG.SMS_SUBJECT_MARKERS.some(function (m) {
    return s.indexOf(m.toLowerCase()) !== -1;
  });
}

// ═══════════════════════════════════ DAILY DIGEST ═══════════════════

function sendDailyDigest() {
  var me = Session.getActiveUser().getEmail();
  var tz = Session.getScriptTimeZone();
  var today = new Date();
  var sections = [];

  // ⚑ Flagged + Action Needed (last 24h)
  var urgentThreads = dedupeThreads_(
    GmailApp.search('label:' + searchName_(LABELS.FLAGGED) + ' newer_than:1d', 0, 15)
      .concat(GmailApp.search('label:' + searchName_(LABELS.ACTION) + ' newer_than:1d', 0, 15))
  );
  sections.push(threadSection_('⚑ Needs your attention', urgentThreads,
    'Nothing flagged in the last 24 hours. 🎉'));

  // 📱 Texts (last 24h)
  var textThreads = GmailApp.search(
    'label:' + searchName_(LABELS.TEXTS) + ' newer_than:1d', 0, 20);
  sections.push(threadSection_('📱 Text messages', textThreads, null));

  // 💳 Bills (last 2 days)
  var billThreads = GmailApp.search(
    'label:' + searchName_(LABELS.BILLS) + ' newer_than:2d', 0, 10);
  sections.push(threadSection_('💳 Bills & payments spotted', billThreads, null));

  // 📅 Today's calendar
  var events = CalendarApp.getDefaultCalendar().getEventsForDay(today);
  var evHtml = events.length
    ? '<ul>' + events.map(function (ev) {
        var when = ev.isAllDayEvent() ? 'All day'
          : Utilities.formatDate(ev.getStartTime(), tz, 'h:mm a');
        return '<li><b>' + when + '</b> — ' + esc_(ev.getTitle()) + '</li>';
      }).join('') + '</ul>'
    : '<p style="color:#888">No events on the calendar today.</p>';
  sections.push('<h3>📅 Today (' +
    Utilities.formatDate(today, tz, 'EEEE, MMMM d') + ')</h3>' + evHtml);

  // ➕ Suggested calendar events (from triage), with one-tap add links
  var suggestions = loadSuggestions_();
  if (suggestions.length) {
    var sugHtml = '<ul>' + suggestions.slice(0, 10).map(function (s) {
      var start = new Date(s.startMs), end = new Date(s.endMs);
      return '<li><b>' + esc_(s.title) + '</b> — ' +
        Utilities.formatDate(start, tz, 'EEE M/d h:mm a') +
        ' <span style="color:#888">(from ' + esc_(s.source) + ')</span> ' +
        '<a href="' + calendarLink_(s.title, start, end, s.snippet) +
        '">➕ Add to Calendar</a></li>';
    }).join('') + '</ul>';
    sections.push('<h3>➕ Dates spotted in your messages</h3>' + sugHtml);
    saveSuggestions_([]); // clear once surfaced
  }

  // ⏰ Follow-ups gone quiet
  var stale = findStaleFollowUps_(me);
  if (stale.length) {
    sections.push('<h3>⏰ Waiting on a reply (' + CONFIG.FOLLOW_UP_DAYS +
      '+ days)</h3><ul>' + stale.map(function (t) {
        return '<li><a href="' + threadUrl_(t) + '">' +
          esc_(t.getFirstMessageSubject() || '(no subject)') + '</a>' +
          ' <span style="color:#888">— last activity ' +
          Utilities.formatDate(t.getLastMessageDate(), tz, 'MMM d') +
          '</span></li>';
      }).join('') + '</ul>');
  }

  var html =
    '<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;' +
    'line-height:1.5;max-width:640px">' +
    '<h2 style="border-bottom:2px solid #ddd;padding-bottom:6px">' +
    '🗂 Your Morning Digest</h2>' +
    sections.filter(Boolean).join('<hr style="border:none;border-top:1px solid #eee">') +
    '<p style="color:#aaa;font-size:12px;margin-top:24px">Sent by your ' +
    'Personal Organizer script · edit CONFIG in Apps Script to tune it</p>' +
    '</div>';

  GmailApp.sendEmail(me,
    '🗂 Digest — ' + Utilities.formatDate(today, tz, 'EEE, MMM d'),
    'Your digest (open in an HTML mail client).', { htmlBody: html });
}

function threadSection_(title, threads, emptyText) {
  if (!threads.length && emptyText === null) return ''; // skip section
  var tz = Session.getScriptTimeZone();
  var body = threads.length
    ? '<ul>' + threads.slice(0, 15).map(function (t) {
        var from = t.getMessages()[t.getMessageCount() - 1].getFrom()
          .replace(/<.*>/, '').trim();
        return '<li><a href="' + threadUrl_(t) + '">' +
          esc_(t.getFirstMessageSubject() || '(no subject)') + '</a>' +
          ' <span style="color:#888">— ' + esc_(from) + ', ' +
          Utilities.formatDate(t.getLastMessageDate(), tz, 'h:mm a') +
          '</span></li>';
      }).join('') + '</ul>'
    : '<p style="color:#888">' + emptyText + '</p>';
  return '<h3>' + title + '</h3>' + body;
}

function findStaleFollowUps_(me) {
  var threads = GmailApp.search('label:' + searchName_(LABELS.FOLLOW_UP), 0, 30);
  var cutoff = Date.now() - CONFIG.FOLLOW_UP_DAYS * 24 * 60 * 60 * 1000;
  return threads.filter(function (t) {
    var last = t.getMessages()[t.getMessageCount() - 1];
    return last.getFrom().indexOf(me) !== -1 &&
           t.getLastMessageDate().getTime() < cutoff;
  });
}

// ═══════════════════════════════════ DATE DETECTION ═════════════════

var MONTHS = ['january','february','march','april','may','june','july',
  'august','september','october','november','december'];
var WEEKDAYS = ['sunday','monday','tuesday','wednesday','thursday',
  'friday','saturday'];

/**
 * Scans subject+body for date expressions; pairs each with a nearby
 * time if present. Returns up to 3 candidates:
 * {title, start, end, hasTime, snippet}
 */
function extractEventCandidates_(subject, body, receivedDate) {
  var text = (subject + '. ' + body).slice(0, 4000);
  var found = [];
  var seen = {};

  collectDateMatches_(text, receivedDate).forEach(function (m) {
    if (found.length >= 3) return;

    // Look for a time within 60 chars after (or 25 before) the date
    var windowStr = text.slice(Math.max(0, m.index - 25), m.index + 60);
    var timeMatch = windowStr.match(/\b(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)\b/i);

    var start = new Date(m.date.getTime());
    var hasTime = false;
    if (timeMatch) {
      var hh = parseInt(timeMatch[1], 10) % 12;
      if (/p/i.test(timeMatch[3])) hh += 12;
      start.setHours(hh, timeMatch[2] ? parseInt(timeMatch[2], 10) : 0, 0, 0);
      hasTime = true;
    } else {
      start.setHours(9, 0, 0, 0);
    }

    // Skip clearly-past dates
    if (start.getTime() < Date.now() - 24 * 60 * 60 * 1000) return;

    var key = start.getTime();
    if (seen[key]) return;
    seen[key] = true;

    var snippet = text.slice(Math.max(0, m.index - 60), m.index + 80)
      .replace(/\s+/g, ' ').trim();

    found.push({
      title: (subject || 'Event from message').slice(0, 80),
      start: start,
      end: new Date(start.getTime() + 60 * 60 * 1000),
      hasTime: hasTime,
      snippet: snippet
    });
  });

  return found;
}

function collectDateMatches_(text, ref) {
  var out = [];
  var m;

  // "tomorrow"
  var tomorrowRe = /\btomorrow\b/gi;
  while ((m = tomorrowRe.exec(text)) !== null) {
    var d = new Date(ref.getTime() + 24 * 60 * 60 * 1000);
    out.push({ index: m.index, date: d });
  }

  // Weekday names → next occurrence after the received date
  var wdRe = new RegExp('\\b(' + WEEKDAYS.join('|') + ')\\b', 'gi');
  while ((m = wdRe.exec(text)) !== null) {
    var target = WEEKDAYS.indexOf(m[1].toLowerCase());
    var d2 = new Date(ref.getTime());
    var delta = (target - d2.getDay() + 7) % 7;
    if (delta === 0) delta = 7;
    d2.setDate(d2.getDate() + delta);
    out.push({ index: m.index, date: d2 });
  }

  // "July 15" / "Jul 15th"
  var monRe = new RegExp(
    '\\b(' + MONTHS.map(function (mo) { return mo.slice(0, 3); }).join('|') +
    ')[a-z]*\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b', 'gi');
  while ((m = monRe.exec(text)) !== null) {
    var mon = MONTHS.findIndex(function (mo) {
      return mo.slice(0, 3) === m[1].toLowerCase();
    });
    var day = parseInt(m[2], 10);
    if (day < 1 || day > 31) continue;
    var d3 = new Date(ref.getFullYear(), mon, day);
    // Rolled way past (e.g. "Jan 5" received in December) → next year.
    // Recently past (e.g. "July 1" received July 13) → a past reference;
    // leave it and the past-date filter will drop it.
    if (d3.getTime() < ref.getTime() - 60 * 24 * 60 * 60 * 1000) {
      d3.setFullYear(d3.getFullYear() + 1);
    }
    out.push({ index: m.index, date: d3 });
  }

  // "7/15" or "7/15/2026"
  var slashRe = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/g;
  while ((m = slashRe.exec(text)) !== null) {
    var mo2 = parseInt(m[1], 10), dy = parseInt(m[2], 10);
    if (mo2 < 1 || mo2 > 12 || dy < 1 || dy > 31) continue;
    var yr = m[3] ? parseInt(m[3], 10) : ref.getFullYear();
    if (yr < 100) yr += 2000;
    var d4 = new Date(yr, mo2 - 1, dy);
    if (!m[3] && d4.getTime() < ref.getTime() - 60 * 24 * 60 * 60 * 1000) {
      d4.setFullYear(d4.getFullYear() + 1);
    }
    out.push({ index: m.index, date: d4 });
  }

  return out.sort(function (a, b) { return a.index - b.index; });
}

// ═══════════════════════════════════ CALENDAR ═══════════════════════

function autoCreateEvent_(c) {
  var cal = CalendarApp.getDefaultCalendar();
  // Skip if a same-title event already sits within ±12h (dedupe)
  var nearby = cal.getEvents(
    new Date(c.start.getTime() - 12 * 60 * 60 * 1000),
    new Date(c.start.getTime() + 12 * 60 * 60 * 1000));
  var dup = nearby.some(function (ev) { return ev.getTitle() === '📌 ' + c.title; });
  if (dup) return;
  cal.createEvent('📌 ' + c.title, c.start, c.end,
    { description: 'Auto-created by Personal Organizer.\n\nContext: ' + c.snippet });
}

function calendarLink_(title, start, end, details) {
  var tz = Session.getScriptTimeZone();
  var fmt = function (d) { return Utilities.formatDate(d, tz, "yyyyMMdd'T'HHmmss"); };
  return 'https://calendar.google.com/calendar/render?action=TEMPLATE' +
    '&text=' + encodeURIComponent(title) +
    '&dates=' + fmt(start) + '/' + fmt(end) +
    '&ctz=' + encodeURIComponent(tz) +
    '&details=' + encodeURIComponent(details || '');
}

// ═══════════════════════════════════ HELPERS ════════════════════════

function getOrCreateLabel_(name) {
  return GmailApp.getUserLabelByName(name) || GmailApp.createLabel(name);
}

// Gmail search syntax wants "Assistant/Action Needed" as assistant-action-needed
function searchName_(labelName) {
  return labelName.toLowerCase().replace(/[\/\s]+/g, '-');
}

function matchesAny_(text, keywords) {
  return (keywords || []).some(function (k) {
    return k && text.indexOf(k.toLowerCase()) !== -1;
  });
}

function safePlainBody_(msg) {
  try { return (msg.getPlainBody() || '').slice(0, 8000); }
  catch (e) { return ''; }
}

function threadUrl_(thread) {
  return 'https://mail.google.com/mail/u/0/#all/' + thread.getId();
}

function dedupeThreads_(threads) {
  var seen = {};
  return threads.filter(function (t) {
    var id = t.getId();
    if (seen[id]) return false;
    seen[id] = true;
    return true;
  });
}

function esc_(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function loadSuggestions_() {
  try {
    var raw = PropertiesService.getScriptProperties().getProperty('eventSuggestions');
    return raw ? JSON.parse(raw) : [];
  } catch (e) { return []; }
}

function saveSuggestions_(arr) {
  // Cap stored suggestions so the property never overflows
  PropertiesService.getScriptProperties().setProperty(
    'eventSuggestions', JSON.stringify((arr || []).slice(-30)));
}
