# To-do Calendar

An Android to-do app with a month calendar, live countdowns and an AI assistant that runs on a small model,
on the phone itself or on your PC. English and Khmer.

**Download:** the APK is on the [Releases](../../releases/latest) page. It installs over older versions and keeps your tasks.

**Updates:** the app checks this repo once a day. When a new release is out it downloads the APK, checks it is the same app signed with the same key, and opens Android's installer (tap *Update*). The first time, Android asks you to allow "Install unknown apps" for To-do Calendar. Turn it off in Settings > About. If a download fails it tries again, then uses a second GitHub address; if the phone blocks the app's own installer (some vivo/iQOO phones do), the update opens in the phone's normal installer instead. The last attempt is shown in Settings > About.

## Birthdays, automatic copies and the big screen (2.0.18)
- **Birthdays and anniversaries:** make a countdown with the date of birth and *Every year*. The app shows the age, also in the reminder.
- **Days since:** a countdown can go on after its day. Switch on *Count up after this day*; for a past day it is on by itself. Tick
  *Show in the big countdown* to see it on Today and in the widget.
- **Whole days:** a countdown without a time says *4 days*, *Tomorrow* and *Today*, and ends when its day begins. (Before, it counted to the
  end of that day.) The widget and the countdown notification show days for anything two or more days away.
- **Automatic copies in a folder:** *Settings > Backup & sync > Choose a folder*, on the phone or a memory card. The app saves a copy there
  for each day you use it, and again when you leave it after a change. The newest 10 stay, even if you uninstall the app. They
  leave out your PIN and pay, and are not encrypted. If the folder is gone or full, the app tells you.
- **Public holidays** are shown up to 2040. After 2027 the lunar ones and the Khmer New Year are worked out and marked *(expected)*.
- **Big screens** (PC, tablet, phone on its side): a side bar, Today in two columns, the month with the names of the tasks, and a week plan
  with hours. Drag a task to another day, another hour or both. With a mouse, double-click a day to add a task there.
- **On the PC:** reminders in the browser (switch them on in *Settings > Reminders*; they come while the page is open), `Ctrl+P` prints the
  calendar or the list on one clean sheet, `?` shows the keyboard shortcuts, and Chrome and Edge can install the page as an app.
- Fixes: *Keep reminding* stops when the task is done, deleted or moved; the *Time's up* message comes when the big countdown reaches zero;
  `ម៉ោង 3:30 រសៀល` is the afternoon, not the night; dates about a year away or more name their year.

## Phone calendars, a month widget and more repeats (2.0.17)
- **Calendars on this phone:** switch on *Settings > Language & calendar > Show their events here* to see the events of the phone's
  own calendars (for example Google Calendar) on Today and in Calendar. *What now?*, *Plan my day* and the clash warning keep those
  times free. The app only reads them: they are not in backups, not synced and not given to the AI. Android asks you first.
- **Month widget:** a month calendar for the home screen, with dots for your tasks, public holidays and holy days. Tap a day to open
  it in the app. Add it in *Settings > Appearance > Home screen widgets*. Both widgets now have the app's colour.
- **More ways to repeat:** the first Monday (or 2nd, 3rd, 4th, last) of the month, the last day of the month, and every Khmer holy
  day. Choose it in the task or type it: `every first monday`, `every last day of the month`, `every holy day`.
- **Quick add understands more,** in English and Khmer: `every other monday 6pm`, `every day until jan 10`, `every day for 5 days`,
  `tonight at 8`, `noon`, `រាល់ថ្ងៃច័ន្ទ ម៉ោង 3:30 រសៀល`, `រាល់ថ្ងៃសីល`.
- **What you typed stays:** a form closed by accident comes back with *Undo*, also after Android has closed the app.
- **Text size** in *Settings > Appearance* works now; before, it changed nothing. The screens make room for large text.
- **PC companion, please update it:** copy the new `companion/server.py` to the PC and start it again. Before, any website open in the
  PC's browser could read and even erase the tasks there. Now only the app's own page can, and other devices need the key.
- **PC page:** changes from the phone show up by themselves, changes made on both sides are joined, and a change made just before the
  tab was closed is no longer lost.
- **AI:** *Stop* also stops an answer from the PC, a quiet PC no longer blocks the panel, and steps go into the right task.
- Fixes: after a change to a repeating task the calendar stays where you are; the clash warning looks at the right day; Settings shows
  at once what you allowed in Android; a closed screen no longer keeps running with old data; the AI model and your pay are left out
  of Android's own Google backup.

## Khmer lunar calendar, reminders and backups (2.0.16)
- **Khmer lunar calendar:** Calendar shows the moon day, the lunar month and the Buddhist year (for example *1 waning, Migasir · BE 2570*).
  Small moons mark the holy days: 8 and 15 waxing, 8 waning and the last day of the month. The morning summary and the evening
  preview name them too. It covers 1900 to 2100. Turn it off in *Settings > Language & calendar*.
- **Overdue tasks** are now at the top of Today, with one button to move them all to today.
- **Tap to open:** a tap on a reminder, on the countdown or on a task in the widget opens that task. *Complete* is at the top of it.
- **Your own reminder times:** tap *+ Other time* in a task or in *Settings > Reminders*, for example 3 days or 90 minutes before.
- **Export as a calendar (.ics):** open tasks and countdowns with their repeats, skipped days and reminders, for Google Calendar and
  others. *Import .ics* now also reads reminders, the length, days taken out of a series and "10 times".
- **Backups** now hold your settings too: look, reminders, work hours and templates, but not the PIN or your pay. When you restore a
  file, the app asks before it changes your settings.
- **24-hour clock** in *Settings > Language & calendar*. The **clash** warning also looks at the time a task needs.
- Fixes: tasks repeating every 3 years or more were not found; a running focus session was lost when Android closed the app; items
  deleted for good came back from the PC at the next sync (copy the new `companion/server.py` to the PC too); quick add for
  another day moved the Today page to that day; countdowns could be ticked off by *Select*; deleting a list in Settings can be undone.

## Fixes and one-day changes (2.0.15)
- **Skip or move one day of a repeating task:** open it and tap *Skip Dec 24*, or hold it in the calendar and drag it to another
  day or time. Only that day changes; the others stay, and a streak goes on over a skipped day.
- The **widget** shows the right day each morning without opening the app, and keeps a week of work times and tasks.
- A **snooze** from a notification survives a restart. **Done** in the notification shade shows at once in the open app.
- Tasks that repeat **monthly or yearly** always have their next two reminders set.
- Reminders are set in the background and only where something changed, so the app no longer freezes after a restart or update.

## Khmer font (2.0.14)
Khmer text and all numbers are drawn in **Kantumruy Pro**, which is inside the app, so it looks the same on every phone and works
offline. Other letters stay in Roboto. The font is by The Kantumruy Pro Project Authors, under the SIL Open Font License 1.1
(`assets/fonts/OFL.txt`). `tools/make-tab-font.py` makes the even-width digits for the countdowns. Notifications, the
home-screen widget and Android's own date and time pickers use the phone's font: Android does not let an app change it there.

## Pay, habits, lists and daily backups (2.0.13)
- **Pay:** *Settings > Work hours > Pay*. Set an hourly, daily or monthly amount ($ or ៛) and the payday. The work card then counts
  what you earned today and this month while you work, and the days to payday. Tap the amount to hide it. It is an estimate from the
  work hours: a short day earns its share of a full day, and a monthly salary is shared over the planned hours of that month.
  It stays on the phone: it is not in backups, not in the sync and not in Android's own Google backup.
- **Habits:** Stats shows every repeating task with its last 7 days, streak, best streak and 12 weeks. Tap a day you forgot to tick.
- **Add many tasks:** paste a list into quick add, share one into the app, or use the list menu. One line is one task (bullets and
  numbers are removed, days and times are understood), or make one task with steps.
- **Daily backups:** a copy of the tasks for each of the last 8 days the app was used. *Settings > Backup & sync > Go back* restores one;
  newer tasks go to the trash. The copies are lost when the app is uninstalled, so save a backup file or choose a folder for automatic copies (2.0.18) too.
- **Slide tasks on the Day view:** hold a task and move it to change its time in steps of 15 minutes.
- **Stretch and water reminders** during work hours: *Settings > Work hours*.

## Day planner (2.0.12)
- **Plan my day:** gives today's (or tomorrow's) tasks a time in your free hours, most important first. Tasks in the
  Work list go inside your work hours, all others outside them, around tasks that already have a time and your travel.
  You see the plan first, untick what you do not want, and can undo it. Find it in the tips on Today, in *What now?* and in the Day view.
- **Day view** in Calendar: a time line with work hours shaded, tasks as tall as the time they need, and a line for now.
  Tap an empty place to add a task at that time.
- **Tick tasks on the home-screen widget** without opening the app. *Settings > Appearance > Add the widget* places it.
- **Repeat after done:** turn on *Count from the day I finish it* for things like watering plants or changing a filter.
  The task stays (and becomes late) until you do it, then the next date is counted from that day. In quick add: `every 3 days after done`.
- **Change many tasks at once:** Select > *Change* sets the date (or no date), list or star.
- **Links, phone numbers and e-mail addresses** in the title or notes become buttons in the task.
- **Quick Settings tile** (*New task*): edit the panel you pull down from the top of the screen and drag it in.

## Lists, stars and What now? (2.0.11)
- **Lists:** the Tasks page has a tab for each list (these were the categories), a **★ Starred** tab and **+ New list**.
  The ⋮ menu renames, recolours, shares or deletes a list, and clears its completed tasks. Deleting a list keeps its tasks.
- **Tasks with no date:** they wait in their list, never become late and never ring. Quick add on the Tasks page makes
  one unless you type a day; the editor has *Today*, *Tomorrow*, *Next Monday* and *No date* buttons.
- **My order:** hold a task in *All* or *No date* and drag it. Sorting by time groups tasks under Overdue, Today,
  Tomorrow, Next 7 days, Later and No date.
- **Steps in the list:** tick a task's steps without opening it. A repeating task starts each time with fresh steps.
- **Completed** tasks fold away under the list.
- **Time needed:** set it in the task or type `~30m` in quick add (`*` adds a star). Today shows the total planned.
- **What now?** on Today picks the best task for this moment: overdue, due soon, important or starred, and short enough
  for the time left until your next break, leave time or timed task.
- **Import Google Tasks:** export only Tasks at takeout.google.com, then Settings > Backup & sync > *Import Google Tasks*
  and pick `Tasks.json`. Importing twice adds nothing twice.
- Fix: a search or list chosen on Tasks no longer hides tasks on Today and Calendar.

## Settings (2.0.10)
Settings opens on a short list of groups, each showing its current setting: **Work hours**, **Reminders**,
**Appearance**, **Language & calendar**, **Smart features**, **Lists & templates**, **AI assistant**,
**Backup & sync**, **App lock**, **Focus timer** and **About**. Tap a group to open its page; the back arrow or the
phone's Back button returns to the list. If a phone setting stops reminders from ringing, a warning sits at the top.
Theme, text size, language and the AI engine are one-tap buttons.

## New in 2.0.9
- **Travel time to work:** set how long it takes to get to work. The work card shows *Leave home in …* before work,
  the start reminder becomes *Time to go to work* that much earlier, and the widget lists *Leave home for work*.
- **Evening preview:** pick a time (for example 8 PM) to get tomorrow's work hours, a holiday, and tomorrow's tasks
  the evening before.
- **Work hours report** in Stats: worked this week and this month against the plan, late starts, overtime, and a bar
  for each day of the week (pale = planned).
- **Templates:** in a task, tap *Save as template*; new tasks then show your templates at the top, and one tap fills
  in the title, time, repeat, reminders, priority, category, checklist and notes. Remove them in Settings.
- **Share into the app:** share text from Telegram, Chrome or any app and pick *Add as a task*. The first line
  becomes the task (dates and times are understood) and the whole text goes into the notes.

## Days off (2.0.8)
- **Public holidays are days off** for the work countdown and work reminders (Cambodian holidays are built in; switch it off in Settings > Work hours if you work them). Settings shows the next holiday that falls on a work day.
- **Day off today** on the work card before work starts (sick day, leave); **Work today** undoes it, and also lets you work a holiday. Tapping *Start now* on a day off counts it as worked.
- **My days off** in Settings: add future days off, tap one to remove it.
- **Widget and countdown notification** show your next work moment (*Work starts*, *Break*, *Back to work*, *Leave work*) alongside your tasks. Switch it off in Settings > Work hours.
- Fixes: the widget moves on by itself when a countdown ends; the bottom bar hides while you type; the status bar matches the lock and welcome screens and no longer flashes red at start; a lone "!" in quick add means high priority; the morning summary also lists that day's work hours (or the holiday); the Morning summary setting had the wrong hint.

## Screens (2.0.7)
Three pages, switched with the bar at the bottom (at the side on a big screen):
- **Today:** your work card, the next thing coming up with its countdown, countdown chips, quick add and today's tasks.
- **Calendar:** month, week, agenda or year; tap a day to see its tasks below.
- **Tasks:** Upcoming, Overdue (with a badge on the tab), No date, Countdowns, All and Done, with lists, search and sort.

The work card's big number is **work left today**: all of today's remaining work time, without breaks. It runs while you work and waits during lunch. Under it are today's work blocks (✓ when finished) and the next step, such as *Break in 1:29:58 · 11:30 AM* or *Leave work in*. If work hours are off, the Today page offers to turn them on with one tap.

## Smart features (2.0.3)
- **Work hours (2.0.4):** set your work times for each day, with a break between (for example Mon–Fri 7:30–11:30 and 13:30–17:30, Saturday 7:30–11:30). The top of the app always counts down: *Work starts in*, *Break in*, *Back to work in*, *Leave work in*, or *Next work starts in*. Tap *Start now* if you arrive late (your end time moves so you still work the full time) and *Break* / *Leave* when you go. Notifications come before work starts (10 min by default), at each break and when you can leave. Stats show your work time this week.
- **Smart tips** on today's view: move overdue tasks to today, spread out a busy tomorrow, keep a habit streak, and the hours you usually get things done.
- **Smart guessing** in quick add: the category you usually use for those words, and high priority for words like *urgent*, *exam*, *deadline* (or បន្ទាន់).
- **Clash warning** when a new task is within 30 minutes of another one, and a 🔥 streak on repeating tasks.
All of this works offline and learns only from your own tasks on the phone.

## What it does

- **Countdown:** the next task (or the one you pin) counts down in days, hours, minutes and seconds, with a strip
  of upcoming events below it. A flash and a buzz when it reaches zero. Also in the notification bar and on a
  home-screen widget.
- **Calendar:** month, week, agenda and year views. Dots show priorities, a ring shows how much of the day is done,
  Cambodian public holidays are marked. Swipe to change month; long-press a day to add a task;
  long-press a task and drag it onto another day to move it.
- **Tasks:** date, optional time, several reminders, repeat (daily, weekdays, weekly on chosen days, monthly by date or
  weekday, yearly, Khmer holy days, every N, until a date), priority, category, checklist, notes. Swipe right to complete, left to delete,
  with undo. Bulk select, search, sort, tabs for day, upcoming, overdue, countdowns, all and done. Trash keeps
  deleted tasks for 30 days.
- **Quick add:** type `Dentist tomorrow 3pm #home !high` or speak it; English and Khmer dates and times are understood.
- **Reminders that ring:** exact alarms, Done / Snooze buttons on the notification, keep-reminding until done, a
  full-screen alarm style, a morning summary, and re-arming after a reboot or time-zone change.
- **AI assistant:** turn a sentence into tasks, break a task into steps, plan your day, choose what to do first,
  summarise your week. Answers come from:
  - **the phone:** a small GGUF model (for example `gemma3:1b`, or `qwen3.5:4b` for Khmer on phones with 8 GB+
    RAM) running offline through [llama.cpp](https://github.com/ggml-org/llama.cpp);
  - **your PC:** any [Ollama](https://ollama.com) model, through the companion server, when the phone is on the same Wi-Fi.
- **Focus timer:** a 25/5-minute timer linked to a task, which keeps running in the background.
- **Stats:** done per week, streak, on-time rate, by category, focus minutes.
- **Your data:** everything stays on the phone. Backup and restore to a file, automatic copies in a folder, CSV export, `.ics` calendar import and export,
  sync with the PC companion. Optional PIN or fingerprint lock.
- Light, dark or system theme; five colours; text size; Khmer numerals.

## The PC companion

`companion/server.py` needs only Python 3.8+. Run `companion/start-companion.bat` (or `python companion/server.py`). It prints:

- the address and key to enter in the app (Settings → AI assistant);
- `http://localhost:8787`, the same app in a PC browser, sharing its tasks with the phone through sync. Only this page, opened on
  the PC itself, works without the key. It can also show reminders and be installed as an app.

It serves the phone the PC's Ollama chat (Ollama itself stays on localhost), copies a small installed model to the
phone, and keeps the synced tasks in `companion/data/`. Windows asks once whether to allow it on private networks:
allow it, or the phone cannot connect.

## Building

No Gradle. You need JDK 17, the Android SDK (platform 34, build-tools 34.0.0) and, for the phone AI engine, the NDK
(r27) and CMake 3.22, under `%USERPROFILE%\android-tools` (or set `ANDROID_TOOLS`).

```powershell
# once, for the on-phone AI engine (llama.cpp source in android-tools\llama.cpp)
powershell -ExecutionPolicy Bypass -File native\build-native.ps1
# every time
powershell -ExecutionPolicy Bypass -File build.ps1
```

`build.ps1` runs the tests (`node --test`), then aapt2, javac, d8, packs the native libraries, aligns and
signs. The first build creates `todo-release.keystore` and `signing.local.ps1`; keep both private and safe, since
updates only install over the app when signed with the same key.

## Layout

| Path | What |
| --- | --- |
| `assets/` | the app's interface: `index.html`, `js/logic.js` (dates, repeats, reminders, parsing, sync, stats), `js/app.js`, `js/ai.js`, `js/i18n.js`, `js/holidays.js`, `js/lunar.js` (Khmer lunar calendar), `js/native.js` |
| `src/app/todocalendar/` | Android side: WebView, reminders, alarm screen, widgets, countdown notification, phone calendars, on-phone AI |
| `native/` | JNI wrapper around llama.cpp |
| `companion/` | the PC server |
| `tests/` | unit tests for `logic.js` |

Holiday dates come from the published Cambodian sub-decrees for 2026 and 2027. Later years are worked out by the same rules and are
only expected; lunar holidays can move, so check official announcements.
