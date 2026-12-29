/* English and Khmer text, plus date/number formatting that follows the language setting. */
(function (root) {
'use strict';
const D = {
  app: ['To-do Calendar', 'ប្រតិទិនការងារ'],
  nextUp: ['Next up', 'បន្ទាប់'], pinned: ['Pinned', 'បានខ្ទាស់'], nothingUp: ['Nothing coming up', 'គ្មានអ្វីខាងមុខ'],
  allClear: ['All clear', 'ទំនេរ'], addHint: ['Add a task with a date to start a countdown', 'បន្ថែមការងារដែលមានកាលបរិច្ឆេទ ដើម្បីចាប់ផ្តើមរាប់ថយក្រោយ'],
  days: ['days', 'ថ្ងៃ'], hours: ['hours', 'ម៉ោង'], min: ['min', 'នាទី'], sec: ['sec', 'វិនាទី'],
  leftToday: ['{n} left today', 'នៅសល់ {n} ថ្ងៃនេះ'], overdueN: ['{n} overdue', 'ហួសកំណត់ {n}'], timesUp: ["Time's up", 'ដល់ពេលហើយ'],
  today: ['Today', 'ថ្ងៃនេះ'], month: ['Month', 'ខែ'], week: ['Week', 'សប្តាហ៍'], agenda: ['Agenda', 'កាលវិភាគ'], year: ['Year', 'ឆ្នាំ'],
  prev: ['Previous', 'មុន'], next: ['Next', 'បន្ទាប់'],
  tDay: ['Day', 'ថ្ងៃ'], tUp: ['Upcoming', 'ខាងមុខ'], tLate: ['Overdue', 'ហួសកំណត់'], tAll: ['All', 'ទាំងអស់'], tDone: ['Done', 'រួចរាល់'], tEvents: ['Countdowns', 'រាប់ថយក្រោយ'],
  search: ['Search tasks', 'ស្វែងរកការងារ'], quickPh: ['Quick add: "Gym tomorrow 6pm #Personal"', 'បន្ថែមរហ័ស៖ "ប្រជុំ ថ្ងៃស្អែក ម៉ោង៩ ព្រឹក"'],
  add: ['Add', 'បន្ថែម'], sortTime: ['By time', 'តាមពេល'], sortPrio: ['By priority', 'តាមអាទិភាព'], sortName: ['By name', 'តាមឈ្មោះ'],
  select: ['Select', 'ជ្រើសរើស'], allCats: ['All', 'ទាំងអស់'],
  eDay: ['Nothing on this day. Tap + to add a task.', 'គ្មានការងារនៅថ្ងៃនេះទេ។ ចុច + ដើម្បីបន្ថែម។'],
  eUp: ['No upcoming tasks.', 'គ្មានការងារខាងមុខទេ។'], eLate: ['Nothing overdue. Nice work.', 'គ្មានអ្វីហួសកំណត់ទេ។ ល្អណាស់!'],
  eAll: ['No tasks yet. Tap + to add your first one.', 'មិនទាន់មានការងារទេ។ ចុច + ដើម្បីបន្ថែម។'],
  eDone: ['Finished tasks will show up here.', 'ការងារដែលបានធ្វើរួចនឹងបង្ហាញនៅទីនេះ។'],
  eEvents: ['Count down to an exam, a trip or a birthday, or count the days since a big day.', 'រាប់ថយក្រោយទៅកាន់ការប្រឡង ដំណើរកម្សាន្ត ឬថ្ងៃកំណើត ឬរាប់ចំនួនថ្ងៃតាំងពីថ្ងៃសំខាន់មួយ។'],
  noMatch: ['No tasks match your search.', 'រកមិនឃើញការងារទេ។'],
  allDay: ['All day', 'ពេញមួយថ្ងៃ'], late: ['late', 'យឺត'], doneW: ['Done', 'រួច'], missed: ['Missed', 'ខកខាន'], ago: ['{t} ago', '{t} មុន'], daysAgo: ['{n} days ago', '{n} ថ្ងៃមុន'], yesterdayW: ['Yesterday', 'ម្សិលមិញ'], pastW: ['Past', 'កន្លងផុត'], moreN: ['{n} more', '{n} ទៀត'], nowW: ['now', 'ឥឡូវ'],
  holiday: ['Holiday', 'ថ្ងៃឈប់សម្រាក'], repeats: ['Repeats', 'ធ្វើម្តងទៀត'],
  newTask: ['New task', 'ការងារថ្មី'], editTask: ['Edit task', 'កែការងារ'], newEvent: ['New countdown', 'ការរាប់ថយក្រោយថ្មី'], editEvent: ['Edit countdown', 'កែការរាប់ថយក្រោយ'],
  kindTask: ['To-do', 'ការងារ'], kindEvent: ['Countdown', 'រាប់ថយក្រោយ'],
  fTitle: ['Title', 'ចំណងជើង'], fTitlePh: ['What needs doing?', 'ត្រូវធ្វើអ្វី?'], fDate: ['Date', 'កាលបរិច្ឆេទ'], fTime: ['Time', 'ម៉ោង'],
  fSince: ['Count up after this day', 'បន្តរាប់ឡើងក្រោយថ្ងៃនោះ'], sinceW: ['Counting up', 'កំពុងរាប់ឡើង'], sinceD: ['Since {d}', 'តាំងពី {d}'],
  nYears: ['{n} years', '{n} ឆ្នាំ'], nYear1: ['{n} year', '{n} ឆ្នាំ'], nMonths: ['{n} months', '{n} ខែ'], nMonth1: ['{n} month', '{n} ខែ'], evNext: ['Next: {d}', 'បន្ទាប់៖ {d}'],
  evHint: ['A birthday: pick the date of birth and repeat it every year to see the age. A past day can count the days since.', 'ថ្ងៃកំណើត៖ ជ្រើសថ្ងៃខែឆ្នាំកំណើត ហើយធ្វើម្តងទៀតរាល់ឆ្នាំ ដើម្បីឃើញអាយុ។ ថ្ងៃកន្លងផុតអាចរាប់ចំនួនថ្ងៃដែលបានកន្លងទៅ។'],
  timeHint: ['Leave the time empty for all day.', 'ទុកម៉ោងទទេ សម្រាប់ពេញមួយថ្ងៃ។'],
  fRepeat: ['Repeat', 'ធ្វើម្តងទៀត'], rNone: ['Never', 'មិនធ្វើម្តងទៀត'], rDay: ['Every day', 'រាល់ថ្ងៃ'], rWkd: ['Weekdays (Mon–Fri)', 'ថ្ងៃធ្វើការ (ច័ន្ទ–សុក្រ)'],
  rWeek: ['Every week', 'រាល់សប្តាហ៍'], rMonth: ['Every month', 'រាល់ខែ'], rYear: ['Every year', 'រាល់ឆ្នាំ'],
  rHoly: ['Every holy day', 'រាល់ថ្ងៃសីល'], dayN: ['Day {n}', 'ថ្ងៃទី {n}'], nth1: ['1st', 'ទី១'], nth2: ['2nd', 'ទី២'], nth3: ['3rd', 'ទី៣'], nth4: ['4th', 'ទី៤'], nthL: ['last', 'ចុងក្រោយ'], nthDay: ['day', 'ថ្ងៃ'], nthOf: ['{n} {d}', '{d}{n}'], untilD: ['until {d}', 'រហូតដល់ {d}'],
  everyN: ['Every', 'រៀងរាល់'], uday: ['days', 'ថ្ងៃ'], uweek: ['weeks', 'សប្តាហ៍'], umonth: ['months', 'ខែ'], uyear: ['years', 'ឆ្នាំ'],
  until: ['Until (optional)', 'រហូតដល់ (ស្រេចចិត្ត)'], onDays: ['On', 'នៅថ្ងៃ'],
  fRems: ['Reminders', 'ការរំលឹក'], remAt: ['At time', 'ទាន់ពេល'], uMin: ['{n} min', '{n} នាទី'], uHr: ['{n} h', '{n} ម៉ោង'], uDays: ['{n} days', '{n} ថ្ងៃ'], uDay1: ['{n} day', '{n} ថ្ងៃ'], uWk1: ['{n} week', '{n} សប្តាហ៍'], uWks: ['{n} weeks', '{n} សប្តាហ៍'], remOther: ['Other time', 'ពេលផ្សេង'],
  before: ['before', 'មុន'], fNag: ['Keep reminding until done', 'រំលឹករហូតដល់ធ្វើរួច'], off: ['Off', 'បិទ'], nagEvery: ['Every {n} min', 'រៀងរាល់ {n} នាទី'],
  fAlarm: ['Alarm style: full screen and loud', 'ជាសំឡេងរោទិ៍៖ ពេញអេក្រង់ និងឮខ្លាំង'],
  fPrio: ['Priority', 'អាទិភាព'], pLow: ['Low', 'ទាប'], pNormal: ['Normal', 'ធម្មតា'], pHigh: ['High', 'ខ្ពស់'],
  fCat: ['List', 'បញ្ជី'], noCat: ['None', 'គ្មាន'], fSubs: ['Checklist', 'បញ្ជីជំហាន'], addStep: ['Add a step', 'បន្ថែមជំហាន'],
  aiSteps: ['Break into steps with AI', 'បំបែកជាជំហានដោយ AI'], fNotes: ['Notes', 'កំណត់ចំណាំ'], fPin: ['Show in the big countdown', 'បង្ហាញក្នុងការរាប់ថយក្រោយធំ'],
  save: ['Save', 'រក្សាទុក'], cancel: ['Cancel', 'បោះបង់'], del: ['Delete', 'លុប'], dup: ['Duplicate', 'ចម្លង'], share: ['Share', 'ចែករំលែក'],
  focus: ['Focus', 'ផ្តោតអារម្មណ៍'], later: ['Remind me later', 'រំលឹកពេលក្រោយ'], in5: ['In 5 minutes', '៥ នាទីទៀត'], in60: ['In 1 hour', '១ ម៉ោងទៀត'],
  tmrMorning: ['Tomorrow morning', 'ព្រឹកស្អែក'], close: ['Close', 'បិទ'],
  added: ['Task added', 'បានបន្ថែមការងារ'], saved: ['Saved', 'បានរក្សាទុក'], trashed: ['Moved to trash', 'បានដាក់ក្នុងធុងសំរាម'],
  markedDone: ['Marked done', 'បានធ្វើរួច'], undo: ['Undo', 'មិនធ្វើវិញ'], movedTo: ['Moved to {d}', 'បានផ្លាស់ទៅ {d}'],
  snoozed: ['I\'ll remind you at {t}', 'នឹងរំលឹកនៅ {t}'], copied: ['Copied', 'បានចម្លង'], nSelected: ['{n} selected', 'បានជ្រើស {n}'],
  complete: ['Complete', 'ធ្វើរួច'], move: ['Move', 'ផ្លាស់'], moveTo: ['Move to date', 'ផ្លាស់ទៅថ្ងៃ'],
  settings: ['Settings', 'ការកំណត់'], sGeneral: ['General', 'ទូទៅ'], language: ['Language', 'ភាសា'], khNum: ['Khmer numerals', 'លេខខ្មែរ'],
  weekStart: ['Week starts on', 'សប្តាហ៍ចាប់ផ្តើមថ្ងៃ'], sunday: ['Sunday', 'អាទិត្យ'], monday: ['Monday', 'ច័ន្ទ'],
  holidays: ['Show Cambodian public holidays', 'បង្ហាញថ្ងៃឈប់សម្រាកសាធារណៈ'],
  h24: ['24-hour clock (18:30)', 'នាឡិកា ២៤ ម៉ោង (18:30)'],
  lunar: ['Show the Khmer lunar calendar and holy days', 'បង្ហាញប្រតិទិនចន្ទគតិ និងថ្ងៃសីល'],
  lunarNote: ['The small moons on the calendar are holy days: 8 waxing, 15 waxing, 8 waning and the last day of the moon month.', 'រូបព្រះចន្ទតូចៗលើប្រតិទិនជាថ្ងៃសីល៖ ៨កើត ១៥កើត ៨រោច និង ១៥រោច (ឬ ១៤រោច ក្នុងខែដាច់)។'],
  moonUp: ['{d} waxing, {m}', '{d}កើត ខែ{m}'], moonDown: ['{d} waning, {m}', '{d}រោច ខែ{m}'], moonUpS: ['{d} waxing', '{d}កើត'], moonDownS: ['{d} waning', '{d}រោច'], holyDay: ['Holy day', 'ថ្ងៃសីល'], beY: ['BE {y}', 'ព.ស. {y}'],
  phCalT: ['Calendars on this phone', 'ប្រតិទិនក្នុងទូរស័ព្ទនេះ'], phCal: ['Show their events here', 'បង្ហាញព្រឹត្តិការណ៍របស់ពួកវានៅទីនេះ'],
  phCalNote: ['For example Google Calendar. The app only reads the events. They are not in backups, not synced and not given to the AI.', 'ឧទាហរណ៍ Google Calendar។ កម្មវិធីគ្រាន់តែអានព្រឹត្តិការណ៍ប៉ុណ្ណោះ។ វាមិនចូលក្នុងការបម្រុងទុក មិនធ្វើសមកាលកម្ម និងមិនផ្តល់ទៅ AI ទេ។'],
  phCalNone: ['There is no calendar on this phone yet.', 'មិនទាន់មានប្រតិទិនក្នុងទូរស័ព្ទនេះទេ។'], phCalNo: ['Android has not allowed it. Tap "Open app settings", then Permissions > Calendar > Allow.', 'Android មិនទាន់អនុញ្ញាតទេ។ ចុច «បើកការកំណត់កម្មវិធី» រួច ការអនុញ្ញាត > ប្រតិទិន > អនុញ្ញាត។'],
  phCalApp: ['No calendar app can open this event', 'គ្មានកម្មវិធីប្រតិទិនណាអាចបើកព្រឹត្តិការណ៍នេះទេ'], phNoName: ['(no title)', '(គ្មានចំណងជើង)'], phN: ['{n} from the phone\'s calendars', '{n} ពីប្រតិទិនក្នុងទូរស័ព្ទ'],
  holNote: ['2026 and 2027 from the published schedule. Later years (to 2040) are worked out from the lunar calendar: the government can still move a day.', 'ឆ្នាំ 2026 និង 2027 តាមអនុក្រឹត្យ។ ឆ្នាំបន្ទាប់ៗ (ដល់ 2040) គណនាតាមចន្ទគតិ៖ រដ្ឋាភិបាលអាចប្តូរថ្ងៃបាន។'], expectedW: ['expected', 'រំពឹងទុក'],
  theme: ['Theme', 'រចនាប័ទ្ម'], tSystem: ['Phone setting', 'តាមទូរស័ព្ទ'], tLight: ['Light', 'ភ្លឺ'], tDark: ['Dark', 'ងងឹត'],
  accent: ['Colour', 'ពណ៌'], textSize: ['Text size', 'ទំហំអក្សរ'],
  sReminders: ['Reminders', 'ការរំលឹក'], defRems: ['Default reminders for new tasks', 'ការរំលឹកលំនាំដើមសម្រាប់ការងារថ្មី'],
  allDayTime: ['Reminder time for all-day tasks', 'ម៉ោងរំលឹកសម្រាប់ការងារពេញមួយថ្ងៃ'], snoozeLen: ['Snooze length', 'រយៈពេលពន្យារ'],
  summaryT: ['Morning summary', 'សេចក្តីសង្ខេបពេលព្រឹក'], ongoing: ['Countdown in the notification bar', 'រាប់ថយក្រោយក្នុងរបារជូនដំណឹង'],
  badge: ['Overdue count on the app icon', 'ចំនួនហួសកំណត់លើរូបកម្មវិធី'],
  badgeNote: ['Uses a silent notification: that is how Android shows a count on the icon.', 'ប្រើការជូនដំណឹងស្ងាត់ ដែល Android ប្រើដើម្បីបង្ហាញចំនួនលើរូប។'],
  testRem: ['Send a test reminder', 'ផ្ញើការរំលឹកសាកល្បង'], testSent: ['A test reminder arrives in 5 seconds', 'ការរំលឹកសាកល្បងនឹងមកក្នុង ៥ វិនាទី'],
  soundRem: ['Reminder sound and vibration', 'សំឡេង និងការញ័រនៃការរំលឹក'], soundAlarm: ['Alarm sound', 'សំឡេងរោទិ៍'],
  ckNotif: ['Notifications', 'ការជូនដំណឹង'], ckExact: ['Exact reminder times', 'ពេលវេលារំលឹកត្រឹមត្រូវ'], ckBatt: ['Runs in the background', 'ដំណើរការនៅផ្ទៃខាងក្រោយ'],
  ckFull: ['Full-screen alarms', 'សំឡេងរោទិ៍ពេញអេក្រង់'], ckOk: ['On', 'បើក'], ckFix: ['Off: tap to fix', 'បិទ៖ ចុចដើម្បីកែ'],
  battNote: ['Oppo, Vivo, Xiaomi and Samsung phones often stop reminders to save battery. Let the app run in the background.', 'ទូរស័ព្ទ Oppo, Vivo, Xiaomi និង Samsung តែងបញ្ឈប់ការរំលឹកដើម្បីសន្សំថ្ម។ សូមអនុញ្ញាតឱ្យកម្មវិធីដំណើរការនៅផ្ទៃខាងក្រោយ។'],
  vivoNote: ['On iQOO and vivo phones: open Settings → Battery → Background power consumption management, find To-do Calendar and choose Allow. Then turn on Autostart for it under Settings → Apps.', 'នៅលើទូរស័ព្ទ iQOO និង vivo៖ បើក ការកំណត់ → ថ្ម → ការគ្រប់គ្រងការប្រើថាមពលនៅផ្ទៃខាងក្រោយ ស្វែងរក To-do Calendar ហើយជ្រើស អនុញ្ញាត។ បន្ទាប់មកបើក ចាប់ផ្តើមដោយស្វ័យប្រវត្តិ ក្នុង ការកំណត់ → កម្មវិធី។'],
  appInfo: ['Open app settings', 'បើកការកំណត់កម្មវិធី'],
  dlModel: ['Model to copy from the PC', 'ម៉ូដែលសម្រាប់ចម្លងពីកុំព្យូទ័រ'], recFor: ['Recommended for this phone: {m}', 'ណែនាំសម្រាប់ទូរស័ព្ទនេះ៖ {m}'],
  connectFirst: ['Connect to your PC first to see its models.', 'សូមភ្ជាប់កុំព្យូទ័រជាមុនសិន ដើម្បីមើលម៉ូដែល។'],
  sCats: ['Lists', 'បញ្ជី'], addCat: ['Add list', 'បន្ថែមបញ្ជី'], catName: ['Name', 'ឈ្មោះ'],
  sAI: ['AI assistant', 'ជំនួយការ AI'], aiEngine: ['Run AI on', 'ដំណើរការ AI លើ'],
  eAuto: ['PC when reachable, otherwise phone', 'កុំព្យូទ័រពេលភ្ជាប់បាន បើមិនដូច្នោះទេ ទូរស័ព្ទ'], ePhone: ['Phone only', 'តែទូរស័ព្ទ'], ePC: ['PC only', 'តែកុំព្យូទ័រ'],
  phoneModel: ['Phone model', 'ម៉ូដែលលើទូរស័ព្ទ'], notInstalled: ['Not installed', 'មិនទាន់ដំឡើង'], installedSz: ['Installed, {s}', 'បានដំឡើង {s}'],
  getFromPC: ['Download from PC', 'ទាញយកពីកុំព្យូទ័រ'], importModel: ['Import .gguf file', 'នាំចូលឯកសារ .gguf'], removeModel: ['Remove', 'លុប'],
  downloading: ['Downloading {p}%', 'កំពុងទាញយក {p}%'], copying: ['Copying {p}%', 'កំពុងចម្លង {p}%'],
  noEngine: ['This phone build has no AI engine.', 'កំណែនេះគ្មានម៉ាស៊ីន AI ទេ។'],
  pcAddr: ['PC address', 'អាសយដ្ឋានកុំព្យូទ័រ'], pcKey: ['PC key', 'លេខកូដកុំព្យូទ័រ'], pcModel: ['PC model', 'ម៉ូដែលលើកុំព្យូទ័រ'],
  testConn: ['Test connection', 'សាកល្បងការតភ្ជាប់'], connOk: ['Connected to {n}', 'បានភ្ជាប់ទៅ {n}'], connFail: ["Can't reach the PC: {e}", 'មិនអាចភ្ជាប់កុំព្យូទ័រ៖ {e}'],
  pcOff: ['the PC does not answer. Is the companion open there, and are both on the same Wi-Fi?', 'កុំព្យូទ័រមិនឆ្លើយតបទេ។ តើ companion កំពុងបើកនៅលើកុំព្យូទ័រឬទេ ហើយទាំងពីរនៅលើ Wi-Fi តែមួយឬទេ?'],
  pcBadKey: ['wrong key. The right one is in the companion window on the PC.', 'លេខកូដមិនត្រឹមត្រូវ។ លេខកូដត្រឹមត្រូវមាននៅក្នុងផ្ទាំង companion លើកុំព្យូទ័រ។'],
  pcNoAI: ['Ollama is not running on the PC.', 'Ollama មិនដំណើរការលើកុំព្យូទ័រទេ។'], pcNoAddr: ['type the PC address first.', 'សូមវាយអាសយដ្ឋានកុំព្យូទ័រជាមុនសិន។'],
  pcHelp: ['On the PC, open start-companion.bat in the todo-calendar folder. It shows the address and the key. The phone and PC must be on the same Wi-Fi.', 'នៅលើកុំព្យូទ័រ បើក start-companion.bat ក្នុងថត todo-calendar។ វាបង្ហាញអាសយដ្ឋាន និងលេខកូដ។ ទូរស័ព្ទ និងកុំព្យូទ័រត្រូវនៅលើ Wi-Fi តែមួយ។'],
  sSync: ['Sync with PC', 'ធ្វើសមកាលកម្មជាមួយកុំព្យូទ័រ'], syncNow: ['Sync now', 'ធ្វើសមកាលកម្មឥឡូវ'], autoSync: ['Sync when the app opens', 'ធ្វើសមកាលកម្មពេលបើកកម្មវិធី'],
  lastSync: ['Last sync: {t}', 'សមកាលកម្មចុងក្រោយ៖ {t}'], never: ['never', 'មិនទាន់'], synced: ['Synced with PC', 'បានធ្វើសមកាលកម្ម'], syncFail: ["Sync failed: {e}", 'សមកាលកម្មបរាជ័យ៖ {e}'],
  sData: ['Your data', 'ទិន្នន័យរបស់អ្នក'], backup: ['Back up to a file', 'បម្រុងទុកជាឯកសារ'], restore: ['Restore from a backup', 'ស្តារពីឯកសារបម្រុង'],
  taskGone: ['That task is no longer here', 'ការងារនោះលែងមានទៀតហើយ'], saveFirst: ['Save or cancel this one first', 'សូមរក្សាទុក ឬបោះបង់ការងារនេះសិន'],
  notSaved: ['Closed without saving', 'បានបិទដោយមិនបានរក្សាទុក'], draftBack: ['You had not saved this yet', 'អ្នកមិនទាន់បានរក្សាទុកនេះទេ'],
  exportCsv: ['Export as a spreadsheet (CSV)', 'នាំចេញជាតារាង (CSV)'], exportIcs: ['Export as a calendar (.ics)', 'នាំចេញជាប្រតិទិន (.ics)'],
  icsNote: ['The calendar file has your open tasks and countdowns, with repeats and reminders. To put it into Google Calendar, use a computer: Settings → Import & export.', 'ឯកសារប្រតិទិនមានការងារដែលនៅសល់ និងការរាប់ថយក្រោយ ព្រមទាំងការធ្វើម្តងទៀត និងការរំលឹក។ ដើម្បីដាក់ចូល Google Calendar សូមប្រើកុំព្យូទ័រ៖ Settings → Import & export។'],
  icsSaved: ['Saved {n} tasks and countdowns', 'បានរក្សាទុកការងារ និងការរាប់ថយក្រោយ {n}'],
  setT: ['Settings in this backup', 'ការកំណត់ក្នុងឯកសារបម្រុងនេះ'],
  setQ: ['Your tasks are back. The file also has settings: language, look, reminders, work hours and templates. Use them on this phone?', 'ការងាររបស់អ្នកបានត្រឡប់មកវិញហើយ។ ឯកសារនេះក៏មានការកំណត់ដែរ៖ ភាសា រូបរាង ការរំលឹក ម៉ោងធ្វើការ និងគំរូ។ ប្រើវានៅលើទូរស័ព្ទនេះឬទេ?'],
  setYes: ['Use them', 'ប្រើ'], setNo: ['Keep mine', 'ទុករបស់ខ្ញុំ'], setDone: ['Settings restored', 'បានស្តារការកំណត់'],
  importIcs: ['Import a calendar (.ics)', 'នាំចូលប្រតិទិន (.ics)'],
  backupNote: ['Has your tasks, lists and settings, but not your PIN or pay. Pick Google Drive in the file picker to keep it online.', 'មានការងារ បញ្ជី និងការកំណត់របស់អ្នក ប៉ុន្តែគ្មាន PIN ឬប្រាក់ឈ្នួលទេ។ ជ្រើស Google Drive ក្នុងផ្ទាំងជ្រើសឯកសារ ដើម្បីរក្សាទុកលើអ៊ីនធឺណិត។'],
  backedUp: ['Backup saved', 'បានរក្សាទុកការបម្រុង'], restored: ['Merged {n} tasks from the backup', 'បានបញ្ចូល {n} ការងារពីការបម្រុង'],
  imported: ['Imported {n} events', 'បាននាំចូល {n} ព្រឹត្តិការណ៍'], badFile: ["That file couldn't be read", 'មិនអាចអានឯកសារនេះបានទេ'],
  trash: ['Trash', 'ធុងសំរាម'], trashEmpty: ['Trash is empty.', 'ធុងសំរាមទទេ។'], restoreW: ['Restore', 'ស្តារ'], delForever: ['Delete forever', 'លុបជារៀងរហូត'],
  trashNote: ['Items are deleted for good after 30 days.', 'ធាតុនឹងត្រូវលុបជារៀងរហូតបន្ទាប់ពី ៣០ ថ្ងៃ។'], emptyTrash: ['Empty trash', 'សម្អាតធុងសំរាម'],
  sSecurity: ['App lock', 'សោកម្មវិធី'], lockOn: ['Lock the app with a PIN', 'ចាក់សោកម្មវិធីដោយ PIN'], changePin: ['Change PIN', 'ប្តូរ PIN'],
  useBio: ['Unlock with fingerprint or face', 'ដោះសោដោយស្នាមម្រាមដៃ ឬមុខ'], enterPin: ['Enter your PIN', 'បញ្ចូល PIN'],
  newPin: ['Choose a 4 to 6 digit PIN', 'ជ្រើស PIN ៤ ដល់ ៦ ខ្ទង់'], confirmPin: ['Enter the PIN again', 'បញ្ចូល PIN ម្តងទៀត'],
  wrongPin: ['Wrong PIN', 'PIN មិនត្រឹមត្រូវ'], pinMismatch: ["The PINs don't match", 'PIN មិនដូចគ្នា'], unlock: ['Unlock', 'ដោះសោ'], useFinger: ['Use fingerprint', 'ប្រើស្នាមម្រាមដៃ'],
  sFocus: ['Focus timer', 'ម៉ោងផ្តោតអារម្មណ៍'], focusWork: ['Focus length', 'រយៈពេលផ្តោត'], focusBreak: ['Break length', 'រយៈពេលសម្រាក'],
  start: ['Start', 'ចាប់ផ្តើម'], pause: ['Pause', 'ផ្អាក'], resume: ['Resume', 'បន្ត'], stop: ['Stop', 'បញ្ឈប់'], focusing: ['Focus', 'ផ្តោត'], breakW: ['Break', 'សម្រាក'],
  focusDone: ['Focus session done. Take a break.', 'ចប់ពេលផ្តោតហើយ។ សម្រាកបន្តិច។'], breakDone: ['Break over. Ready for the next one?', 'ចប់ពេលសម្រាកហើយ។ ត្រៀមខ្លួនសម្រាប់លើកបន្ទាប់?'],
  sAbout: ['About', 'អំពី'], version: ['Version {v}', 'កំណែ {v}'], checkUpd: ['Check for updates', 'ពិនិត្យរកកំណែថ្មី'], autoUpd: ['Check for updates once a day', 'ពិនិត្យរកកំណែថ្មីម្តងក្នុងមួយថ្ងៃ'],
  upToDate: ['You have the latest version.', 'អ្នកមានកំណែចុងក្រោយហើយ។'],
  autoInst: ['Download and install updates automatically', 'ទាញយក និងដំឡើងកំណែថ្មីដោយស្វ័យប្រវត្តិ'], update: ['Update', 'ធ្វើបច្ចុប្បន្នភាព'],
  updDl: ['Downloading {v}… {p}', 'កំពុងទាញយក {v}… {p}'], updConfirm: ['Tap Update / Install when Android asks', 'ចុច «ធ្វើបច្ចុប្បន្នភាព» ឬ «ដំឡើង» នៅពេល Android សួរ'],
  updDone: ['Update installed', 'បានដំឡើងកំណែថ្មីហើយ'],
  updOpened: ['Tap Install / Update on the next screen', 'ចុច «ដំឡើង» ឬ «ធ្វើបច្ចុប្បន្នភាព» នៅអេក្រង់បន្ទាប់'],
  updCancelled: ["The update was stopped. Tap Update to try with the phone's installer", 'ការធ្វើបច្ចុប្បន្នភាពបានឈប់។ ចុច «ធ្វើបច្ចុប្បន្នភាព» ដើម្បីសាកល្បងជាមួយកម្មវិធីដំឡើងរបស់ទូរស័ព្ទ'],
  updNet: ["Couldn't download. Check the internet and try again", 'មិនអាចទាញយកបាន។ សូមពិនិត្យអ៊ីនធឺណិត ហើយសាកម្តងទៀត'],
  openBrowser: ['Open in browser', 'បើកក្នុងកម្មវិធីរុករក'], updLast: ['Last update attempt: {t} · {s}', 'ការធ្វើបច្ចុប្បន្នភាពចុងក្រោយ៖ {t} · {s}'],
  eToday: ['Nothing today. Type a task in the box above to add it.', 'ថ្ងៃនេះគ្មានអ្វីទេ។ វាយកិច្ចការក្នុងប្រអប់ខាងលើដើម្បីបន្ថែម។'],
  wHolOff: ['Public holidays are days off', 'ថ្ងៃបុណ្យជាតិជាថ្ងៃឈប់សម្រាក'], wDaysOff: ['My days off', 'ថ្ងៃឈប់របស់ខ្ញុំ'],
  wNoDaysOff: ['None', 'គ្មាន'], wAddOff: ['Add a day off', 'បន្ថែមថ្ងៃឈប់'], wOffToday: ['Day off today', 'ឈប់ថ្ងៃនេះ'], wWorkToday: ['Work today', 'ធ្វើការថ្ងៃនេះ'],
  wOffT: ['Today is a day off. Work reminders for today are off.', 'ថ្ងៃនេះជាថ្ងៃឈប់។ ការរំលឹកការងារសម្រាប់ថ្ងៃនេះត្រូវបានបិទ។'],
  wOnT: ['Today is a work day again', 'ថ្ងៃនេះជាថ្ងៃធ្វើការវិញ'], wOffAdded: ['{d} is a day off', '{d} ជាថ្ងៃឈប់'],
  wNextHol: ['Next holiday off: {d} · {n}', 'ថ្ងៃបុណ្យឈប់បន្ទាប់៖ {d} · {n}'],
  wsWidget: ['Show work times on the widget and countdown notification', 'បង្ហាញម៉ោងធ្វើការលើវិជិត និងការជូនដំណឹងរាប់ថយក្រោយ'],
  wmStart: ['Work starts', 'ចូលធ្វើការ'], wmBack: ['Back to work', 'ត្រឡប់ទៅធ្វើការ'], wmBreak: ['Break', 'សម្រាក'], wmLeave: ['Leave work', 'ចេញពីការងារ'],
  sumHint: ["Pick a time to get the day's tasks and work hours each morning. Leave it empty to turn it off.", 'ជ្រើសម៉ោង ដើម្បីទទួលកិច្ចការ និងម៉ោងធ្វើការប្រចាំថ្ងៃរៀងរាល់ព្រឹក។ ទុកទទេ ដើម្បីបិទ។'],
  wRemGo: ['Time to go to work 🚗', 'ដល់ម៉ោងចេញទៅធ្វើការហើយ 🚗'], wRemGoT: ['Work starts at {t}. Travel time: {n} min.', 'ចូលធ្វើការនៅម៉ោង {t}។ រយៈពេលធ្វើដំណើរ៖ {n} នាទី។'],
  wGoIn: ['Leave home in', 'ចេញពីផ្ទះក្នុងរយៈពេល'], wGoAt: ['leave home {t}', 'ចេញពីផ្ទះម៉ោង {t}'], wStartsAt: ['work starts {t}', 'ចូលធ្វើការម៉ោង {t}'],
  wmGo: ['Leave home for work', 'ចេញពីផ្ទះទៅធ្វើការ'],
  wTravel: ['Travel time to work', 'រយៈពេលធ្វើដំណើរទៅកន្លែងធ្វើការ'],
  wTravelHint: ['Shows when to leave home, and the work start reminder comes that much earlier.', 'បង្ហាញពេលត្រូវចេញពីផ្ទះ ហើយការរំលឹកចូលធ្វើការនឹងមកមុនតាមរយៈពេលនោះ។'],
  eveT: ['Evening preview of tomorrow', 'មើលថ្ងៃស្អែកជាមុននៅពេលល្ងាច'],
  eveHint: ["Pick a time to see tomorrow's work hours and tasks the evening before. Leave it empty to turn it off.", 'ជ្រើសម៉ោង ដើម្បីមើលម៉ោងធ្វើការ និងកិច្ចការថ្ងៃស្អែកនៅល្ងាចមុន។ ទុកទទេ ដើម្បីបិទ។'],
  eveTitle: ['Tomorrow · {d}', 'ថ្ងៃស្អែក · {d}'], eveNone: ['No tasks', 'គ្មានកិច្ចការ'],
  wrTitle: ['Work hours', 'ម៉ោងធ្វើការ'], wrWeek: ['this week, of {d}', 'សប្តាហ៍នេះ ក្នុងចំណោម {d}'], wrMonth: ['this month · {n} days', 'ខែនេះ · {n} ថ្ងៃ'],
  wrLate: ['late starts this month', 'ចូលយឺតក្នុងខែនេះ'], wrOver: ['overtime this month', 'ថែមម៉ោងក្នុងខែនេះ'],
  wrNote: ['Pale bar: planned time. Late starts and overtime count when you tap Start now and Leave on the work card.', 'របារស្រាល៖ ម៉ោងគ្រោងទុក។ ការចូលយឺត និងការថែមម៉ោង រាប់នៅពេលអ្នកចុច ចាប់ផ្តើមឥឡូវ និង ចេញ លើកាតការងារ។'],
  saveTpl: ['Save as template', 'រក្សាទុកជាគំរូ'], tplSaved: ['Template saved: {t}', 'បានរក្សាទុកគំរូ៖ {t}'],
  tpls: ['Templates', 'គំរូ'], tplNone: ['None yet', 'មិនទាន់មាន'],
  tplNote: ['In a task, tap Save as template. New tasks then show your templates at the top: tap one to fill in the task. Tap ✕ here to remove one.', 'នៅក្នុងកិច្ចការ ចុច រក្សាទុកជាគំរូ។ ពេលបង្កើតកិច្ចការថ្មី គំរូនឹងបង្ហាញនៅខាងលើ៖ ចុចមួយ ដើម្បីបំពេញកិច្ចការ។ ចុច ✕ នៅទីនេះ ដើម្បីលុប។'],
  on: ['On', 'បើក'], back: ['Back', 'ថយក្រោយ'],
  sLook: ['Appearance', 'រូបរាង'], sLang: ['Language & calendar', 'ភាសា និងប្រតិទិន'], sSmart: ['Smart features', 'មុខងារឆ្លាតវៃ'],
  sCatsT: ['Lists & templates', 'បញ្ជី និងគំរូ'], sDataT: ['Backup & sync', 'បម្រុងទុក និងសមកាលកម្ម'],
  nDaysWk: ['{n} days a week', '{n} ថ្ងៃក្នុងមួយសប្តាហ៍'], nCats: ['{n} lists', '{n} បញ្ជី'], nTpls: ['{n} templates', '{n} គំរូ'], nCat1: ['1 list', '1 បញ្ជី'], nTpl1: ['1 template', '1 គំរូ'],
  needsFix: ['Needs attention', 'ត្រូវការកែ'],
  remWarnT: ['Reminders may not ring', 'ការរំលឹកអាចនឹងមិនរោទ៍'], remWarn: ['Some phone settings are off. Tap to fix them.', 'ការកំណត់ទូរស័ព្ទខ្លះត្រូវបានបិទ។ ចុចដើម្បីកែ។'],
  dataSum: ['Backup, restore and export', 'បម្រុងទុក ស្តារ និងនាំចេញ'],
  lockPin: ['PIN', 'PIN'], lockBio: ['PIN and fingerprint', 'PIN និងស្នាមម្រាមដៃ'],
  lockNote: ['Asks for your PIN when you open the app after 30 seconds away.', 'សួររក PIN ពេលអ្នកបើកកម្មវិធីវិញ ក្រោយចាកចេញលើស ៣០ វិនាទី។'],
  focusSum: ['{w} min · {b} min break', '{w} នាទី · សម្រាក {b} នាទី'],
  cWeekly: ['Weekly hours', 'ម៉ោងប្រចាំសប្តាហ៍'], cDaysOff: ['Days off', 'ថ្ងៃឈប់'], cTravel: ['Getting to work and reminders', 'ការធ្វើដំណើរ និងការរំលឹក'],
  cCheck: ['Make sure reminders ring', 'ធ្វើឱ្យប្រាកដថាការរំលឹករោទ៍'], cDefaults: ['For new tasks', 'សម្រាប់កិច្ចការថ្មី'],
  cDaily: ['Daily summaries', 'សេចក្តីសង្ខេបប្រចាំថ្ងៃ'], cBar: ['Notification bar and icon', 'របារជូនដំណឹង និងរូបតំណាង'], cSound: ['Sound', 'សំឡេង'],
  sizePrev: ['This is how big the text will be.', 'អក្សរនឹងមានទំហំប៉ុណ្ណេះ។'], cCal: ['Calendar', 'ប្រតិទិន'],
  cPhoneAI: ['AI on this phone', 'AI នៅលើទូរស័ព្ទនេះ'], cPC: ['AI on your PC', 'AI នៅលើកុំព្យូទ័រ'],
  cMove: ['Export and import', 'នាំចេញ និងនាំចូល'], nInTrash: ['{n} in the trash, kept for 30 days', '{n} នៅក្នុងធុងសំរាម រក្សាទុក ៣០ ថ្ងៃ'],
  cUpd: ['Updates', 'ការធ្វើបច្ចុប្បន្នភាព'],
  cPay: ['Pay', 'ប្រាក់ឈ្នួល'], payType: ['I am paid', 'ខ្ញុំទទួលប្រាក់'], payHour: ['Per hour', 'ក្នុងមួយម៉ោង'], payDay_: ['Per day', 'ក្នុងមួយថ្ងៃ'], payMon: ['Per month', 'ក្នុងមួយខែ'],
  payRate: ['Amount', 'ចំនួនទឹកប្រាក់'], payCur: ['Currency', 'រូបិយប័ណ្ណ'], payDayL: ['Payday (day of the month)', 'ថ្ងៃបើកប្រាក់ (ថ្ងៃទីនៃខែ)'], payLast: ['Last day', 'ថ្ងៃចុងខែ'],
  payHint: ['The work card counts what you earn while you work. It is an estimate from your work hours, before tax. A monthly salary is shared over the hours of that month. It stays on this phone.', 'កាតការងាររាប់ប្រាក់ដែលអ្នករកបានពេលកំពុងធ្វើការ។ វាជាការប៉ាន់ស្មានតាមម៉ោងធ្វើការ មុនបង់ពន្ធ។ ប្រាក់ខែត្រូវបែងចែកតាមម៉ោងក្នុងខែនោះ។ វារក្សានៅលើទូរស័ព្ទនេះប៉ុណ្ណោះ។'],
  payToday: ['{m} today', '{m} ថ្ងៃនេះ'], payWeek: ['{m} this week', '{m} សប្តាហ៍នេះ'], payMonth: ['{m} this month', '{m} ខែនេះ'], payIn: ['Payday in {n} days', 'បើកប្រាក់ក្នុង {n} ថ្ងៃទៀត'], payIn1: ['Payday tomorrow', 'បើកប្រាក់ថ្ងៃស្អែក'], payNow: ['Payday today 🎉', 'ថ្ងៃនេះបើកប្រាក់ 🎉'],
  payTap: ['Show or hide the amount', 'បង្ហាញ ឬលាក់ចំនួនទឹកប្រាក់'],
  wBreaks: ['Remind me to stretch and drink water', 'រំលឹកឱ្យសម្រាកខ្លួន និងផឹកទឹក'], everyMin: ['Every {n} min', 'រៀងរាល់ {n} នាទី'], wRest: ['💧 Stretch and drink water', '💧 សម្រាកខ្លួន និងផឹកទឹក'], wRestT: ['Stand up for a minute and rest your eyes.', 'ក្រោកឈរមួយនាទី ហើយសម្រាកភ្នែក។'],
  habT: ['Habits', 'ទម្លាប់'], habBest: ['best {n}', 'ល្អបំផុត {n}'], habRate: ['Done {a} of {b} times in {d} days', 'ធ្វើបាន {a} ក្នុង {b} ដង ក្នុង {d} ថ្ងៃ'], habDone: ['Done', 'រួចរាល់'], habMiss: ['Missed', 'ខកខាន'], habOpen: ['Not done yet', 'មិនទាន់ធ្វើ'], habNone: ['Not planned', 'មិនបានគ្រោង'],
  habKey: ['✓ done · ○ missed · small dot: not planned that day. The last {w} weeks, one column each.', '✓ រួចរាល់ · ○ ខកខាន · ចំណុចតូច៖ មិនបានគ្រោងថ្ងៃនោះ។ {w} សប្តាហ៍ចុងក្រោយ មួយជួរឈរមួយសប្តាហ៍។'],
  habNote: ['Forgot to tick one? Tap the day.', 'ភ្លេចគូសមែនទេ? ចុចលើថ្ងៃនោះ។'], habEmpty: ['Make a task that repeats, such as "Read every day", and its streak shows here.', 'បង្កើតការងារដែលធ្វើឡើងវិញ ដូចជា "អានរាល់ថ្ងៃ" រួចភាពជាប់គ្នារបស់វានឹងបង្ហាញនៅទីនេះ។'],
  pasteT: ['Add many tasks', 'បន្ថែមការងារច្រើន'], pasteS: ['Paste or type a list, one task per line', 'បិទភ្ជាប់ ឬសរសេរបញ្ជី មួយបន្ទាត់មួយការងារ'], pastePh: ['One task per line', 'មួយបន្ទាត់មួយការងារ'],
  pasteNote: ['Bullets and numbers are removed. Each line can have a day and time, like in quick add: "Gym tomorrow 6pm".', 'សញ្ញាចំណុច និងលេខរៀងត្រូវដកចេញ។ បន្ទាត់នីមួយៗអាចមានថ្ងៃ និងម៉ោង ដូចការបន្ថែមរហ័ស៖ "Gym tomorrow 6pm"។'],
  pasteMany: ['Add {n} tasks', 'បន្ថែម {n} ការងារ'], pasteMany1: ['Add 1 task', 'បន្ថែម 1 ការងារ'], pasteOne: ['One task with steps', 'ការងារមួយមានជំហាន'], pastedN: ['{n} tasks added', 'បានបន្ថែម {n} ការងារ'],
  foldT: ['Automatic copies in a folder', 'បម្រុងទុកស្វ័យប្រវត្តិក្នុងថត'], foldPick: ['Choose a folder', 'ជ្រើសរើសថត'], foldOther: ['Another folder', 'ថតផ្សេង'], foldOff: ['Turn off', 'បិទ'],
  foldNote: ['A copy for each day you use the app, saved again when you leave after a change. The newest 10 stay, even if you uninstall the app. It leaves out your PIN and pay, and is not encrypted. To use one, tap “Restore from a backup”.', 'ច្បាប់ចម្លងមួយសម្រាប់ថ្ងៃនីមួយៗដែលអ្នកប្រើកម្មវិធី ហើយរក្សាទុកម្តងទៀតពេលអ្នកចាកចេញក្រោយមានការកែប្រែ។ ច្បាប់ថ្មីៗ 10 នៅរក្សាទុក ទោះបីអ្នកលុបកម្មវិធីក៏ដោយ។ គ្មាន PIN ឬប្រាក់ឈ្នួលក្នុងនោះទេ ហើយវាមិនបានអ៊ិនគ្រីបទេ។ ដើម្បីប្រើវា សូមចុច «ស្តារពីឯកសារបម្រុង»។'],
  foldLast: ['Last copy: {t}', 'ចម្លងចុងក្រោយ៖ {t}'], foldNone: ['No copy yet', 'មិនទាន់មានច្បាប់ចម្លងទេ'], foldOn: ['Copies in {f}', 'បម្រុងទុកក្នុង {f}'], foldSet: ['Automatic copies are on', 'បានបើកការបម្រុងស្វ័យប្រវត្តិ'], fix: ['Fix', 'កែ'],
  foldStop: ['Automatic copies have stopped', 'ការបម្រុងស្វ័យប្រវត្តិបានឈប់'], foldBad: ["Can't save in this folder. Choose it again.", 'មិនអាចរក្សាទុកក្នុងថតនេះបានទេ។ សូមជ្រើសរើសម្តងទៀត។'], foldNo: ["This phone has no folder picker", 'ទូរស័ព្ទនេះគ្មានកម្មវិធីជ្រើសរើសថតទេ'],
  bkT: ['Daily backups', 'ការបម្រុងប្រចាំថ្ងៃ'], bkNote: ['The app keeps a copy of your tasks for each of the last days you used it. Going back puts newer tasks in the trash. These copies are lost if you uninstall the app, so also save a backup file sometimes.', 'កម្មវិធីរក្សាច្បាប់ចម្លងការងាររបស់អ្នក សម្រាប់ថ្ងៃចុងក្រោយៗដែលអ្នកបានប្រើ។ ពេលត្រឡប់ទៅវិញ ការងារថ្មីៗនឹងចូលធុងសំរាម។ ច្បាប់ចម្លងទាំងនេះនឹងបាត់ ប្រសិនបើអ្នកលុបកម្មវិធី ដូច្នេះសូមរក្សាទុកឯកសារបម្រុងម្តងម្កាលផង។'],
  bkN: ['{n} tasks', '{n} ការងារ'], bkN1: ['1 task', '1 ការងារ'], bkBefore: ['Before going back', 'មុនពេលត្រឡប់'], bkGo: ['Go back', 'ត្រឡប់ទៅ'], bkDone: ['Back to {d}. Newer tasks are in the trash.', 'បានត្រឡប់ទៅ {d}។ ការងារថ្មីៗនៅក្នុងធុងសំរាម។'],
  widgetT: ['Home screen widgets', 'វិជិតលើអេក្រង់ដើម'], addWidget: ['Countdown and today', 'រាប់ថយក្រោយ និងថ្ងៃនេះ'], addMonthW: ['Month calendar', 'ប្រតិទិនខែ'],
  widgetNote: ['Tap one to add it. In "Countdown and today", tap a circle to finish a task without opening the app. In "Month calendar", tap a day to open it. A dot is a task, a small moon a holy day, and a yellow number a public holiday.', 'ចុចមួយដើម្បីបន្ថែម។ ក្នុង «រាប់ថយក្រោយ និងថ្ងៃនេះ» ចុចរង្វង់ ដើម្បីបញ្ចប់ការងារដោយមិនបាច់បើកកម្មវិធី។ ក្នុង «ប្រតិទិនខែ» ចុចថ្ងៃណាមួយដើម្បីបើកវា។ ចំណុចជាការងារ ព្រះចន្ទតូចជាថ្ងៃសីល និងលេខពណ៌លឿងជាថ្ងៃឈប់សម្រាក។'],
  widgetNo: ['Hold an empty place on the home screen, then Widgets, then To-do Calendar.', 'ចុចឱ្យយូរលើកន្លែងទំនេរនៃអេក្រង់ដើម រួច Widgets រួច To-do Calendar។'],
  skipOne: ['Skip {d}', 'រំលង {d}'], skipped: ['Skipped on {d}. The other days stay.', 'បានរំលងថ្ងៃ {d}។ ថ្ងៃផ្សេងទៀតនៅដដែល។'], movedOne: ['Only this one moved to {d}', 'បានផ្លាស់តែមួយនេះទៅ {d}'],
  planDay: ['Plan my day', 'រៀបចំថ្ងៃខ្ញុំ'], planFrom: ['Earliest', 'ចាប់ពីម៉ោង'], planTo: ['Latest', 'ដល់ម៉ោង'], estGuess: ['(guess)', '(ប៉ាន់ស្មាន)'],
  planUse: ['Use this plan ({n})', 'ប្រើផែនការនេះ ({n})'], planDone: ['{n} tasks have a time now', 'ការងារ {n} មានម៉ោងហើយ'],
  planNone: ['No open tasks without a time on this day.', 'គ្មានការងារដែលមិនមានម៉ោងនៅថ្ងៃនេះទេ។'], planNoRoom: ['No free time left for these tasks. Try tomorrow or a later end time.', 'គ្មានពេលទំនេរសម្រាប់ការងារទាំងនេះទេ។ សាកថ្ងៃស្អែក ឬម៉ោងបញ្ចប់យឺតជាងនេះ។'],
  planLeft: ['No room for: {x}', 'គ្មានពេលសម្រាប់៖ {x}'],
  planNote: ['The most important tasks come first. Tasks with no time needed get 30 minutes.', 'ការងារសំខាន់មកមុន។ ការងារគ្មានរយៈពេលកំណត់ បាន ៣០ នាទី។'],
  planNoteW: ['Tasks in the Work list go into your work hours, the others outside them. Tasks with no time needed get 30 minutes.', 'ការងារក្នុងបញ្ជីការងារ ដាក់ក្នុងម៉ោងធ្វើការ ហើយផ្សេងទៀតនៅក្រៅម៉ោង។ ការងារគ្មានរយៈពេលកំណត់ បាន ៣០ នាទី។'],
  tipPlan: ['{n} tasks today have no time yet.', 'ការងារ {n} ថ្ងៃនេះមិនទាន់មានម៉ោង។'], tlHint: ['Tap an empty place to add a task at that time. Hold a task and slide it to change its time.', 'ចុចកន្លែងទំនេរ ដើម្បីបន្ថែមការងារនៅម៉ោងនោះ។ ចុចលើការងារឱ្យយូរ រួចអូស ដើម្បីប្តូរម៉ោងរបស់វា។'],
  fAfter: ['Count from the day I finish it', 'រាប់ពីថ្ងៃដែលខ្ញុំធ្វើរួច'], afterDone: ['after done', 'ក្រោយធ្វើរួច'], nextOn: ['Done. Next: {d}', 'រួចរាល់។ បន្ទាប់៖ {d}'],
  change: ['Change', 'កែប្រែ'], unstar: ['Remove star', 'ដកផ្កាយ'], listChanged: ['List changed', 'បានប្តូរបញ្ជី'], noneChanged: ['Nothing to change', 'គ្មានអ្វីត្រូវកែ'],
  starW: ['Star', 'ដាក់ផ្កាយ'], starred: ['Starred', 'មានផ្កាយ'], allTasks: ['All tasks', 'ការងារទាំងអស់'], noDate: ['No date', 'គ្មានកាលបរិច្ឆេទ'],
  tomorrowW: ['Tomorrow', 'ថ្ងៃស្អែក'], nextMon: ['Next Monday', 'ថ្ងៃចន្ទក្រោយ'], gWeek: ['Next 7 days', '៧ ថ្ងៃខាងមុខ'], gLater: ['Later', 'ពេលក្រោយ'],
  sortMy: ['My order', 'លំដាប់ខ្ញុំ'], orderOn: ['Now sorted in your own order', 'ឥឡូវតម្រៀបតាមលំដាប់របស់អ្នក'], orderSaved: ['Order saved', 'បានរក្សាទុកលំដាប់'],
  completedN: ['Completed ({n})', 'បានធ្វើរួច ({n})'], stepsDone: ['All steps done', 'ធ្វើរួចគ្រប់ជំហាន'],
  newList: ['New list', 'បញ្ជីថ្មី'], listName: ['List name', 'ឈ្មោះបញ្ជី'], listMenu: ['List options', 'ជម្រើសបញ្ជី'],
  shareList: ['Share this list', 'ចែករំលែកបញ្ជីនេះ'], shareListN: ['Send the open tasks as text', 'ផ្ញើការងារដែលនៅសល់ជាអក្សរ'],
  clearDone: ['Delete completed tasks', 'លុបការងារដែលធ្វើរួច'], clearDoneN: ['{n} tasks go to the trash', 'ការងារ {n} ទៅធុងសំរាម'], clearedN: ['{n} moved to the trash', '{n} បានទៅធុងសំរាម'],
  delList: ['Delete this list', 'លុបបញ្ជីនេះ'], delListN: ['Its tasks stay in All tasks', 'ការងារនៅតែមានក្នុងការងារទាំងអស់'], listGone: ['List deleted. Its tasks are kept.', 'បានលុបបញ្ជី។ ការងារនៅដដែល។'],
  eNone: ['Ideas and tasks with no date wait here.', 'គំនិត និងការងារគ្មានកាលបរិច្ឆេទ រង់ចាំនៅទីនេះ។'], eStar: ['Tap the star on a task to keep it here.', 'ចុចផ្កាយលើការងារ ដើម្បីទុកវានៅទីនេះ។'],
  eList: ['This list is empty. Add a task above.', 'បញ្ជីនេះទទេ។ បន្ថែមការងារនៅខាងលើ។'], eAllDone: ['All done here. Nice work!', 'ធ្វើរួចអស់ហើយ។ ល្អណាស់!'],
  undatedHint: ['No date: it waits in its list and does not remind you.', 'គ្មានកាលបរិច្ឆេទ៖ វារង់ចាំក្នុងបញ្ជី ហើយមិនរំលឹកទេ។'],
  fEst: ['Time needed', 'រយៈពេលត្រូវការ'], estNone: ['Not set', 'មិនបានកំណត់'], planned: ['{t} planned', 'គ្រោង {t}'],
  whatNow: ['What now?', 'ធ្វើអ្វីឥឡូវ?'], freeFor: ['You have {t} until: {x}', 'អ្នកមាន {t} មុន៖ {x}'], freeOpen: ['Nothing fixed is coming up in the next hours.', 'គ្មានអ្វីកំណត់ម៉ោងក្នុងប៉ុន្មានម៉ោងខាងមុខទេ។'],
  yLate: ['Overdue', 'ហួសកំណត់'], ySoon: ['Due within the hour', 'ដល់កំណត់ក្នុង ១ ម៉ោង'], yToday: ['Due today', 'ដល់កំណត់ថ្ងៃនេះ'], yQuick: ['Quick to finish', 'ធ្វើបានលឿន'],
  yFits: ['Fits: needs {t}', 'គ្រប់ពេល៖ ត្រូវការ {t}'], yLong: ['Needs {t}: too long for now', 'ត្រូវការ {t}៖ យូរពេកសម្រាប់ឥឡូវ'],
  another: ['Another one', 'មួយទៀត'], openW: ['Open', 'បើក'], nowNone: ['Nothing open for the next days. Enjoy the free time!', 'គ្មានការងារសម្រាប់ថ្ងៃខាងមុខទេ។ សម្រាកឱ្យសប្បាយ!'],
  importGt: ['Import Google Tasks', 'នាំចូល Google Tasks'], importedT: ['Imported {n} tasks', 'បាននាំចូលការងារ {n}'],
  gtNote: ['To move from Google Tasks: at takeout.google.com export only Tasks, unzip it, then pick Tasks.json here.', 'ដើម្បីផ្ទេរពី Google Tasks៖ នៅ takeout.google.com នាំចេញតែ Tasks ពន្លាឯកសារ រួចជ្រើស Tasks.json នៅទីនេះ។'],
  pCal: ['Calendar', 'ប្រតិទិន'], pTasks: ['Tasks', 'កិច្ចការ'], todayTasks: ["Today's tasks", 'កិច្ចការថ្ងៃនេះ'],
  wTodayLeft: ['Work left today', 'ម៉ោងធ្វើការនៅសល់ថ្ងៃនេះ'], wsWork: ['Working', 'កំពុងធ្វើការ'], wsBreak: ['On break', 'កំពុងសម្រាក'],
  wsBefore: ['Not started', 'មិនទាន់ចូលធ្វើការ'], wsOver: ['Overtime', 'ថែមម៉ោង'], wsDone: ['Done for today', 'ថ្ងៃនេះធ្វើរួចហើយ'],
  wSetup: ['Count down your work hours', 'រាប់ថយក្រោយម៉ោងធ្វើការរបស់អ្នក'], wSetupB: ['Turn on', 'បើក'],
  workOnT: ['Work countdown is on. Change your hours in Settings', 'បានបើកការរាប់ម៉ោងធ្វើការ។ កែម៉ោងបាននៅក្នុងការកំណត់'],
  sWork: ['Work hours', 'ម៉ោងធ្វើការ'], workOn: ['Show my work countdown', 'បង្ហាញការរាប់ថយក្រោយម៉ោងធ្វើការ'],
  workNote: ['Set your work times for each day (add a second time for after lunch). The Today page shows how much work is left today and counts down to your next break or leaving time.', 'កំណត់ម៉ោងធ្វើការសម្រាប់ថ្ងៃនីមួយៗ (បន្ថែមម៉ោងទីពីរសម្រាប់ក្រោយបាយថ្ងៃត្រង់)។ ទំព័រថ្ងៃនេះបង្ហាញម៉ោងធ្វើការដែលនៅសល់ថ្ងៃនេះ ហើយរាប់ថយក្រោយដល់ពេលសម្រាក ឬពេលចេញពីការងារ។'],
  wFrom: ['Start', 'ចូល'], wTo: ['End', 'ចេញ'], dayOff: ['Day off', 'ថ្ងៃឈប់'], addPeriod: ['Add time', 'បន្ថែមម៉ោង'],
  copyWk: ['Copy {d} to all weekdays', 'ចម្លង {d} ទៅថ្ងៃធ្វើការទាំងអស់'],
  workRemind: ['Notify me when to start, break and leave', 'ជូនដំណឹងពេលចូល សម្រាក និងចេញ'], workAhead: ['Remind me before work starts', 'រំលឹកមុនម៉ោងចូលធ្វើការ'],
  wBefore: ['Work starts in', 'ចូលធ្វើការក្នុងរយៈពេល'], wBreakIn: ['Break in', 'សម្រាកក្នុងរយៈពេល'], wLeaveIn: ['Leave work in', 'ចេញពីការងារក្នុងរយៈពេល'],
  wBack: ['Back to work in', 'ត្រឡប់ទៅធ្វើការក្នុងរយៈពេល'], wNext: ['Next work starts in', 'ការងារបន្ទាប់ចាប់ផ្តើមក្នុងរយៈពេល'], wOver: ['Overtime', 'ម៉ោងបន្ថែម'],
  wLeaveAt: ['Leave at {t}', 'ចេញនៅម៉ោង {t}'], wUntil: ['Until {t}', 'ដល់ម៉ោង {t}'], wBackAt: ['back {t}', 'ត្រឡប់ {t}'],
  wDayLeft: ['{d} left today', 'ថ្ងៃនេះនៅសល់ {d}'], wStarted: ['started {t}', 'បានចូល {t}'], wWorkedToday: ['worked today {d}', 'ថ្ងៃនេះបានធ្វើ {d}'],
  wCanLeave: ['Your hours are done. You can leave.', 'អ្នកធ្វើការគ្រប់ម៉ោងហើយ។ អាចចេញបាន។'], wCanBreak: ['Break time. Back at {t}', 'ដល់ម៉ោងសម្រាក។ ត្រឡប់នៅម៉ោង {t}'],
  wStart: ['Start now', 'ចាប់ផ្តើមឥឡូវ'], wLeave: ['Leave', 'ចេញ'], wBreakNow: ['Break', 'សម្រាក'],
  wStartedT: ['Work started. Until {t}', 'បានចាប់ផ្តើមធ្វើការ។ ដល់ម៉ោង {t}'], wLeftT: ['You worked {d}', 'អ្នកបានធ្វើការ {d}'],
  durHM: ['{h}h {m}m', '{h} ម៉ោង {m} នាទី'], dShort: ['{n}d', '{n} ថ្ងៃ'],
  wRemIn: ['Work starts soon 💼', 'ជិតដល់ម៉ោងចូលធ្វើការ 💼'], wRemInT: ['Work starts at {t}.', 'ចូលធ្វើការនៅម៉ោង {t}។'],
  wRemBack: ['Back to work soon 💼', 'ជិតដល់ម៉ោងត្រឡប់ទៅធ្វើការ 💼'], wRemBackT: ['Break ends at {t}.', 'ការសម្រាកបញ្ចប់នៅម៉ោង {t}។'],
  wRemBreak: ['Break time ☕', 'ដល់ម៉ោងសម្រាក ☕'], wRemBreakT: ['Back to work at {t}.', 'ត្រឡប់ទៅធ្វើការនៅម៉ោង {t}។'],
  wRemOut: ['Time to leave work 🎉', 'ដល់ម៉ោងចេញពីការងារ 🎉'], wRemOutT: ['Your work day is done.', 'ថ្ងៃធ្វើការរបស់អ្នកបានបញ្ចប់ហើយ។'],
  workWeek: ['Work this week: {d}', 'ធ្វើការសប្តាហ៍នេះ៖ {d}'],
  tipsTitle: ['Smart tips', 'គន្លឹះឆ្លាតវៃ'], hideToday: ['Hide for today', 'លាក់សម្រាប់ថ្ងៃនេះ'],
  toToday: ['Move to today', 'ផ្លាស់ទៅថ្ងៃនេះ'],
  tipBusy: ['Tomorrow is busy ({n} tasks). Move {m} less important one(s) to lighter days?', 'ថ្ងៃស្អែករវល់ ({n} ការងារ)។ ផ្លាស់ការងារមិនសូវសំខាន់ {m} ទៅថ្ងៃដែលទំនេរជាង?'],
  spreadOut: ['Spread out', 'បែងចែក'], spreadDone: ['Moved {n} task(s) to lighter days', 'បានផ្លាស់ការងារ {n} ទៅថ្ងៃដែលទំនេរជាង'],
  movedN: ['Moved {n} task(s) to today', 'បានផ្លាស់ការងារ {n} មកថ្ងៃនេះ'],
  tipHabit: ['Keep your {n}-day streak: {x}', 'រក្សាការធ្វើជាប់ៗគ្នា {n} ដង៖ {x}'],
  tipBest: ['You usually get things done {a}–{b}', 'អ្នកច្រើនធ្វើការងាររួចនៅម៉ោង {a}–{b}'],
  clash: ['clashes with "{x}" at {time}', 'ជាន់ម៉ោងជាមួយ «{x}» នៅម៉ោង {time}'],
  smartTips: ['Smart tips on today\'s view', 'គន្លឹះឆ្លាតវៃនៅលើទិដ្ឋភាពថ្ងៃនេះ'], smartGuess: ['Guess list and priority when adding', 'ទាយបញ្ជី និងអាទិភាព ពេលបន្ថែម'],
  smartNote: ['Works offline and learns only from your own tasks on this phone.', 'ដំណើរការដោយគ្មានអ៊ីនធឺណិត ហើយរៀនតែពីការងាររបស់អ្នកនៅលើទូរស័ព្ទនេះប៉ុណ្ណោះ។'], updErr: ['Update failed: {e}', 'ធ្វើបច្ចុប្បន្នភាពមិនបានសម្រេច៖ {e}'],
  updPerm: ['Allow "Install unknown apps" for To-do Calendar, then come back: the update carries on by itself', 'សូមអនុញ្ញាត «ដំឡើងកម្មវិធីមិនស្គាល់» សម្រាប់ To-do Calendar រួចត្រឡប់មកវិញ៖ ការធ្វើបច្ចុប្បន្នភាពនឹងបន្តដោយខ្លួនឯង'], updAvail: ['Version {v} is available', 'មានកំណែ {v} ហើយ'], download: ['Download', 'ទាញយក'],
  updFail: ["Couldn't check for updates", 'មិនអាចពិនិត្យរកកំណែថ្មីបានទេ'], projectPage: ['Project page on GitHub', 'ទំព័រគម្រោងលើ GitHub'],
  stats: ['Stats', 'ស្ថិតិ'], guide: ['Show the quick guide', 'បង្ហាញការណែនាំខ្លី'],
  doneWeek: ['Done this week', 'រួចសប្តាហ៍នេះ'], streak: ['Day streak', 'ថ្ងៃជាប់គ្នា'], onTime: ['On time', 'ទាន់ពេល'], focusWeek: ['Focus this week', 'ផ្តោតសប្តាហ៍នេះ'],
  weeksTitle: ['Tasks done per week', 'ការងារបានធ្វើរួចក្នុងមួយសប្តាហ៍'], byCat: ['Done by list', 'បានធ្វើរួចតាមបញ្ជី'], totalDone: ['{n} done in total', 'សរុប {n} បានធ្វើរួច'],
  aiTitle: ['AI assistant', 'ជំនួយការ AI'], aiPh: ['Plan or ask: "Exam Friday, gym 3 times this week"', 'រៀបចំ ឬសួរ៖ "ប្រឡងថ្ងៃសុក្រ ហាត់ប្រាណ ៣ ដង"'],
  aiSend: ['Ask', 'សួរ'], aiMake: ['Make tasks', 'បង្កើតការងារ'], aiPlanDay: ['Plan my day', 'រៀបចំថ្ងៃនេះ'], aiFirst: ['What should I do first?', 'គួរធ្វើអ្វីមុន?'],
  aiWeek: ['Summarise my week', 'សង្ខេបសប្តាហ៍នេះ'], aiAddSel: ['Add {n} tasks', 'បន្ថែម {n} ការងារ'], aiThinking: ['Thinking…', 'កំពុងគិត…'],
  aiLoading: ['Loading the phone model…', 'កំពុងផ្ទុកម៉ូដែល…'], aiOnPhone: ['Phone · {m}', 'ទូរស័ព្ទ · {m}'], aiOnPC: ['PC · {m}', 'កុំព្យូទ័រ · {m}'],
  aiNone: ['No AI is ready. In Settings, download the phone model or connect your PC.', 'មិនទាន់មាន AI ទេ។ ក្នុងការកំណត់ ទាញយកម៉ូដែល ឬភ្ជាប់កុំព្យូទ័រ។'],
  aiKhmer: ["This phone model can't write Khmer well. In Settings, copy qwen3.5:4b from your PC, or connect to the PC.", 'ម៉ូដែលនេះមិនអាចសរសេរខ្មែរបានល្អទេ។ ក្នុងការកំណត់ ចម្លង qwen3.5:4b ពីកុំព្យូទ័រ ឬភ្ជាប់កុំព្យូទ័រ។'],
  aiErr: ['AI problem: {e}', 'បញ្ហា AI៖ {e}'], aiAdded: ['Added {n} tasks', 'បានបន្ថែម {n} ការងារ'], aiNoTasks: ["The AI didn't find any tasks in that.", 'AI រកមិនឃើញការងារទេ។'],
  aiStepsAdded: ['Added {n} steps', 'បានបន្ថែម {n} ជំហាន'], aiCheck: ['AI can make mistakes. Check the dates before adding.', 'AI អាចខុស។ សូមពិនិត្យកាលបរិច្ឆេទមុនបន្ថែម។'],
  ob1t: ['Plan your days', 'រៀបចំថ្ងៃរបស់អ្នក'], ob1b: ['Add tasks with a date and a time. The calendar shows each day at a glance, with Cambodian holidays.', 'បន្ថែមការងារជាមួយកាលបរិច្ឆេទ និងម៉ោង។ ប្រតិទិនបង្ហាញថ្ងៃនីមួយៗ រួមទាំងថ្ងៃឈប់សម្រាក។'],
  ob2t: ['Never miss a deadline', 'កុំឱ្យខកខានពេលកំណត់'], ob2b: ['Every task counts down. Reminders arrive on time, even when the app is closed.', 'ការងារនីមួយៗរាប់ថយក្រោយ។ ការរំលឹកមកទាន់ពេល ទោះបិទកម្មវិធីក៏ដោយ។'],
  ob3t: ['Let AI help', 'ឱ្យ AI ជួយ'], ob3b: ['Type or say a plan and the assistant turns it into tasks. It runs on your phone or on your PC.', 'វាយ ឬនិយាយផែនការ ហើយជំនួយការនឹងបង្កើតជាការងារ។ វាដំណើរការលើទូរស័ព្ទ ឬកុំព្យូទ័រ។'],
  begin: ['Get started', 'ចាប់ផ្តើម'], allowBg: ['Allow background reminders', 'អនុញ្ញាតការរំលឹកនៅផ្ទៃខាងក្រោយ'], skip: ['Skip', 'រំលង'],
  voiceFail: ["Voice input isn't available on this phone.", 'ទូរស័ព្ទនេះមិនមានការបញ្ចូលសំឡេងទេ។'], speak: ['Speak', 'និយាយ'],
  remDue: ['Due {t}', 'ដល់កំណត់ {t}'], sumTitle: ['Today: {n} tasks', 'ថ្ងៃនេះ៖ {n} ការងារ'], sumTitle1: ['Today: {n} task', 'ថ្ងៃនេះ៖ {n} ការងារ'],
  late1: ['overdue', 'ហួសកំណត់'], focusOn: ['Focusing on {t}', 'កំពុងផ្តោតលើ {t}'], focusFree: ['Focus session', 'ពេលផ្តោតអារម្មណ៍'],
  minutesW: ['minutes', 'នាទី'], doneOf: ['{a}/{b}', '{a}/{b}'], noTitle: ['Add a title first', 'សូមបញ្ចូលចំណងជើងសិន'],
  keysT: ['Keyboard shortcuts', 'ផ្លូវកាត់ក្ដារចុច'], kQuick: ['Quick add', 'បន្ថែមរហ័ស'], kDay: ['Another day', 'ថ្ងៃផ្សេងទៀត'], kPage: ['Another month or week', 'ខែ ឬសប្តាហ៍ផ្សេងទៀត'],
  kPrint: ['Print the calendar or the list', 'បោះពុម្ពប្រតិទិន ឬបញ្ជី'], kMouse: ['Mouse: double-click a day to add a task there. Drag a task to move it to another day or time.', 'កណ្ដុរ៖ ចុចពីរដងលើថ្ងៃ ដើម្បីបន្ថែមការងារ។ អូសការងារ ដើម្បីផ្លាស់ទៅថ្ងៃ ឬម៉ោងផ្សេង។'],
  testBody: ['It works. Your reminders look like this.', 'ដំណើរការហើយ។ ការរំលឹករបស់អ្នកមានរូបរាងបែបនេះ។'],
  webRemT: ['Reminders on this PC', 'ការរំលឹកនៅលើកុំព្យូទ័រនេះ'], webRem: ['Show reminders in this browser', 'បង្ហាញការរំលឹកក្នុងកម្មវិធីរុករកនេះ'], webRemOff: ['Off in this browser', 'បិទក្នុងកម្មវិធីរុករកនេះ'],
  webRemNote: ['They come while this page is open, also when it is in the background. Your phone reminds you too.', 'វាលេចឡើងពេលទំព័រនេះបើក ទោះបីវានៅផ្ទៃខាងក្រោយក៏ដោយ។ ទូរស័ព្ទរបស់អ្នកក៏រំលឹកដែរ។'],
  webRemNo: ['The browser allows this only at http://localhost:8787, on the PC where the companion runs.', 'កម្មវិធីរុករកអនុញ្ញាតតែនៅ http://localhost:8787 លើកុំព្យូទ័រដែលបើក companion ប៉ុណ្ណោះ។'],
  webRemDenied: ['The browser has blocked notifications for this page. Click the icon to the left of the address, allow notifications, then switch this on.', 'កម្មវិធីរុករកបានបិទការជូនដំណឹងសម្រាប់ទំព័រនេះ។ ចុចរូបតូចនៅខាងឆ្វេងអាសយដ្ឋាន អនុញ្ញាតការជូនដំណឹង រួចបើកមុខងារនេះ។'],
  wkHint: ['Click an empty place to add a task at that time. Drag a task to another time or day.', 'ចុចកន្លែងទំនេរ ដើម្បីបន្ថែមការងារនៅម៉ោងនោះ។ អូសការងារទៅម៉ោង ឬថ្ងៃផ្សេង។'],
  dragHint: ['Drop on a day to move', 'ទម្លាក់លើថ្ងៃដើម្បីផ្លាស់'], loadFail: ['Loading took too long', 'ផ្ទុកយូរពេក']
};

const S = { lang: 'en', khNum: false, h24: false };
function t(k, v) {
  const e = D[k]; let s = e ? (S.lang === 'km' ? e[1] : e[0]) : k;
  if (v) s = s.replace(/\{(\w+)\}/g, (_, n) => v[n] != null ? num(v[n]) : '');
  return s;
}
const KH = '០១២៣៤៥៦៧៨៩';
function num(x) { const s = String(x); return S.khNum ? s.replace(/\d/g, d => KH[d]) : s; }
function loc() { return S.lang === 'km' ? 'km-KH' : 'en'; }
/* Khmer names are built in: Khmer date data differs between phones and browsers. */
const KM_MON = ['មករា', 'កុម្ភៈ', 'មីនា', 'មេសា', 'ឧសភា', 'មិថុនា', 'កក្កដា', 'សីហា', 'កញ្ញា', 'តុលា', 'វិច្ឆិកា', 'ធ្នូ'];
const KM_DAY = ['អាទិត្យ', 'ច័ន្ទ', 'អង្គារ', 'ពុធ', 'ព្រហស្បតិ៍', 'សុក្រ', 'សៅរ៍'];
const KM_NARROW = ['អា', 'ច', 'អ', 'ពុ', 'ព្រ', 'សុ', 'ស'];
/* fmt(date, Intl-style options): weekday, day, month, year, hour+minute */
function fmt(d, o = {}) {
  if (!(d instanceof Date) || isNaN(d)) return '';
  if (S.lang !== 'km') {
    try { return num(d.toLocaleString('en', o)); } catch (e) { return d.toDateString(); }
  }
  const parts = [];
  if (o.weekday) parts.push(o.weekday === 'narrow' ? KM_NARROW[d.getDay()] : (o.weekday === 'long' ? 'ថ្ងៃ' : '') + KM_DAY[d.getDay()]);
  if (o.day) parts.push(num(d.getDate()));
  if (o.month) parts.push(KM_MON[d.getMonth()]);
  if (o.year) parts.push(num(d.getFullYear()));
  if (o.hour) parts.push(kmTime(d.getHours(), d.getMinutes()));
  return parts.join(' ');
}
function kmTime(h, m) {
  const p = h < 12 ? 'ព្រឹក' : h < 18 ? 'រសៀល' : 'យប់';
  return num((h % 12 || 12) + ':' + String(m).padStart(2, '0')) + ' ' + p;
}
const WD = { weekday: 'short', month: 'short', day: 'numeric' };
/* Without options, or with far: a day about a year away or more gets its year too ("Wed, Jan 5, 2028"). */
function fDate(k, o = WD, far = o === WD) {
  if (!k) return t('noDate');
  try { return fmt(TL.pk(k), far && Math.abs(TL.dayDiff(TL.todayKey(), k)) > 330 ? { ...o, year: 'numeric' } : o); } catch (e) { return k; }
}
function fTime(s) { return s ? fClock(TL.hm(new Date(2000, 0, 1), s)) || s : t('allDay'); }
function fClock(d) { return S.h24 && !isNaN(d) ? num(TL.pad(d.getHours()) + ':' + TL.pad(d.getMinutes())) : fmt(d, { hour: 'numeric', minute: '2-digit' }); }
function fMonth(d) { return fmt(d, { month: 'long', year: 'numeric' }); }
function fWeekdays(start, long) {
  const out = [];
  for (let i = 0; i < 7; i++) out.push(fmt(new Date(2026, 1, 1 + ((start + i) % 7)), { weekday: long ? 'long' : 'narrow' })); // Feb 1 2026 = Sunday
  return out;
}
function remLabel(m) {
  if (m === 0) return t('remAt');
  if (m % 10080 === 0) return t(m === 10080 ? 'uWk1' : 'uWks', { n: m / 10080 });
  if (m % 1440 === 0) return t(m === 1440 ? 'uDay1' : 'uDays', { n: m / 1440 });
  return [m >= 60 ? t('uHr', { n: Math.floor(m / 60) }) : '', m % 60 ? t('uMin', { n: m % 60 }) : ''].filter(Boolean).join(' ');
}
/* "Every 2 weeks · Mon, Wed", "Every month · 1st Monday". full: with the last day too. */
function repeatLabel(r, full) {
  if (!r) return t('rNone');
  if (r.after) return repeatLabel({ f: r.f, n: r.n }) + ' · ' + t('afterDone');
  const day = (d, weekday) => fmt(new Date(2026, 1, 1 + d), { weekday }), monFirst = d => (d + 6) % 7;
  const out = [r.n > 1 && D['u' + r.f] ? `${t('everyN')} ${num(r.n)} ${t('u' + r.f)}` : t({ day: 'rDay', wkd: 'rWkd', week: 'rWeek', month: 'rMonth', year: 'rYear', holy: 'rHoly' }[r.f] || 'repeats')];
  if (r.f === 'week' && r.days && r.days.length) out.push(r.days.slice().sort((a, b) => monFirst(a) - monFirst(b)).map(d => day(d, 'short')).join(', '));
  if (r.nth && (r.f === 'month' || r.f === 'year')) out.push(t('nthOf', { n: t(r.nth < 0 ? 'nthL' : 'nth' + r.nth), d: r.dow == null ? t('nthDay') : day(r.dow, 'long') }));
  if (full && r.until) out.push(t('untilD', { d: fDate(r.until) }));
  return out.join(' · ');
}
root.I18N = { D, S, t, num, loc, fmt, fClock, fDate, fTime, fMonth, fWeekdays, remLabel, repeatLabel };
})(typeof window !== 'undefined' ? window : globalThis);
