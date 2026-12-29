# Store texts

Files: the zip from `npm run pack`, `300.png` (logo), `warning-*.png` and `popup-*.png` (screenshots, 1280x800).

## English
**Name:** Shorts Limit: daily limit for YouTube Shorts

Opened one short, and an hour is gone? Set a daily limit: a number of shorts, minutes, or both.

When the limit is used up, a warning pauses the video before every next short. Leave with one press, or wait a few
seconds and watch it anyway. Shorts are not hidden and ordinary videos are not touched: the choice stays yours, it just
stops being automatic.

- A stricter limit works at once, a looser one only from the next day.
- The day turns at 4:00, so midnight does not bring a fresh limit.
- No account, no analytics, no data leaves your browser.

Free and open source. Donations are voluntary: https://www.donationalerts.com/r/flufflya_fox

Not affiliated with YouTube or Google.

## Русский
**Название:** Лимит шортсов: дневной лимит для YouTube Shorts

Открыл один шортс, и часа как не было? Поставь дневной лимит: по числу роликов, по минутам или оба сразу.

Когда лимит кончился, перед каждым следующим шортсом видео встаёт на паузу и появляется предупреждение. Можно уйти одним
нажатием или подождать пару секунд и всё равно посмотреть. Шортсы не прячутся, обычные видео не затронуты: выбор
остаётся за тобой, просто перестаёт быть автоматическим.

- Строже сделать можно сразу, мягче — только со следующего дня.
- День начинается в 4:00, поэтому в полночь лимит не обнуляется.
- Без регистрации и аналитики, данные не покидают браузер.

Бесплатно, код открыт. Донаты по желанию: https://www.donationalerts.com/r/flufflya_fox

Не связано с YouTube и Google.

## Answers for the reviewers
- **Single purpose:** a daily limit for YouTube Shorts.
- **`storage`:** keeps the settings and today's counters in the browser.
- **youtube.com:** detects an open short and shows the warning over it.
- **Remote code:** none. **Data collected:** none.
- **How to test:** open the popup, set Shorts to 0, save, open youtube.com/shorts: the warning appears.
