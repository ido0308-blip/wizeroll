# Milestone 6: מקצה שיפורים, מסלול א מציג מאפיינים

שינוי הכיוון מ-`product-10-definitions.md` גרסה 4: היועץ במסלול א מציג מאפיינים רלוונטיים, ולא נותן פסק דין. מודל: Opus, לפי הכלל של מיילסטון 2.

## תכנון (28.11.2026)

### המנגנון

1. **המודל מסווג** (`task=classify_tags`): התיאור החופשי נכנס, ויוצאות תגיות מתוך רשימה סגורה. בלי תגית אחרי שאלת הבהרה אחת, מוצגים המאפיינים הכלליים עם המשפט "אין לי מידע ספציפי לזה".
2. **הקוד מתאים** (`js/use-case-tags.js`): כל מאפיין שאחת התגיות שלו זוהתה, לפי הסדר בטבלה.
3. **המודל מנסח** (`task=phrase`): פתיח של 1 עד 3 משפטים שמקשר את מה שהלקוח תיאר למאפיינים. את רשימת המאפיינים עצמה מציג הקוד מהטבלה, כדי שהעובדות יהיו מדויקות. אם הניסוח נכשל, מוצג פתיח קבוע.

שיחה רגילה: 2 קריאות למודל, כמו קודם.

### תגיות השימוש (רשימה סגורה)

| תגית | מתי | מאפיינים |
|---|---|---|
| `height` | גובה שולחן, דלפק או כיסא טיפולים, גובה הלקוח, שינוי גובה | גובה מושב |
| `floor` | כל סוג רצפה | גלגלים |
| `user_weight` | משקל, מבנה גוף, עומס | משקל מרבי, בסיס |
| `stability` | יציבות, נדנוד | בסיס |
| `mobility` | תנועה בין עמדות, הושטת יד, גלגול | גלגלים, בסיס |
| `seat` | גודל המושב, ריפוד, ניקוי המושב | כרית, ריפוד |
| `assembly` | הרכבה, משלוח, אריזה | הרכבה, אריזה |
| `carrying` | הזזה בין חדרים, נשיאה | משקל השרפרף |

### המאפיינים (`product_specs`), רק מ-`product-spec-source.md`

| `feature_key` | התווית ללקוח | תגיות |
|---|---|---|
| `seat_height` | Seat height adjusts from 50 to 66 cm (19.7 to 26 in) from the floor, with a lever under the seat. | `height` |
| `max_user_weight` | Supports a user weight of up to 400 lb (about 181 kg). | `user_weight` |
| `metal_base` | Five-leg metal base, 59 cm (23.2 in) across. | `stability`, `user_weight`, `mobility` |
| `pu_wheels` | Black, semi-translucent polyurethane (PU) wheels, made for hard floors. | `floor`, `mobility` |
| `seat_cushion` | Round seat cushion, 35.5 cm (14 in) across and 8 cm (3.1 in) thick. | `seat` |
| `upholstery` | Synthetic leather upholstery. | `seat` |
| `net_weight` | The stool weighs 5.41 kg (11.9 lb). | `carrying` |
| `assembly` | One person assembles it in about 15 to 20 minutes. A 5 mm Allen key and all screws, plus one spare, are included. | `assembly` |
| `package` | Ships in a box of 40 × 35 × 19 cm. | `assembly` |

אותן תשע שורות מוצגות גם כמפרט בעמוד המוצר, וכך נעלמים סימוני `[demo value]`.

### קבצים

| קובץ | שינוי |
|---|---|
| `js/use-case-tags.js` | חדש: רשימת התגיות, התאמה, פתיח קבוע. מחליף את `js/fit-check.js` |
| `js/advisor.js` | מסלול א: סיווג, שאלת הבהרה אחת, הצגת מאפיינים, שמירה עם `matched_tags` ו-`shown_features` |
| `api/advise.js` | `classify_tags` במקום `extract`, ו-`phrase` חדש. `classify` ללא שינוי |
| `js/product.js` | המפרט בעמוד המוצר מ-`customer_label` |
| `js/dashboard.js`, `js/dashboard-view.js` | פניית `fit_check`: נושאים ומאפיינים שהוצגו, במקום פסק דין |
| `supabase/milestone-6.sql` | חדש: `product_specs` מחדש עם תשע השורות, עמודות חדשות ב-`requests`, הסרת עמודות פסק הדין ופניות ההתאמה הישנות (נתוני דמה) |
| `n8n/request-emails.json`, `n8n/daily-reminders.json` | מייל ותזכורת בלי פסק דין |
| `tests/`, `scripts/run-ai-tests.js`, `ai-tests.md` | בדיקות ל-`classify_tags` ול-`phrase` החדש |
| `css/advisor.css` | רשימת מאפיינים במקום תג פסק דין |

`shown_features` נשמר כמערך `{feature_key, label}`: תמונת מצב של מה שהלקוח ראה, כך שהלוח והמייל לא צריכים קריאה נוספת.

### נקודות פתוחות

- **שעות עבודה ארוכות:** אין במפרט נתון על כך, ולכן אין תגית. לקוח שמתאר רק שעות ישיבה מקבל את המאפיינים הכלליים עם "אין לי מידע ספציפי לזה".
- **תקלת המשענת ב-`faults`:** לשרפרף אין משענת. זו שורת דמה שלא נוגעים בה כאן.

## בנייה (28.11.2026)

| קובץ | מה נעשה |
|---|---|
| `js/use-case-tags.js` | חדש. 8 התגיות, `featureAnswer`, `safeIntro` ופתיח קבוע. `js/fit-check.js` נמחק |
| `js/advisor.js` | מסלול א: `classify_tags`, שאלת הבהרה אחת, רשימת מאפיינים מהטבלה, שמירה עם `matched_tags` ו-`shown_features` |
| `api/advise.js` | `classify_tags` במקום `extract`. `phrase` מקבל רק שמות קצרים של מאפיינים, בלי התוויות |
| `js/product.js` | המפרט בעמוד המוצר מ-`customer_label`, לפי `position` |
| `js/dashboard.js`, `js/dashboard-view.js` | פניית התאמה: נושאים ומאפיינים שהוצגו |
| `css/advisor.css`, `css/dashboard.css` | רשימת מאפיינים במקום תג פסק דין |
| `supabase/milestone-6.sql` | `product_specs` מחדש (9 שורות), עמודות חדשות ב-`requests`, 2 פניות דוגמה |
| `n8n/request-emails.json`, `n8n/daily-reminders.json` | מייל ותזכורת בלי פסק דין. עדיין לא מחוברים |
| `tests/use-case-tags.test.js` | חדש, במקום `tests/fit-check.test.js` |
| `scripts/run-ai-tests.js`, `ai-tests.md` | מקרי `classify_tags` ו-`phrase` חדשים, ותוצאות |

### שינוי בזמן הבנייה

המודל העתיק את תוויות המאפיינים לפתיח, כולל המספרים, ופעם אחת המציא משהו שהלקוח לא אמר. כלל בפרומפט לא הספיק. התיקון היה במבנה: המודל מקבל רק שמות קצרים, ואין לו מספרים להעתיק. פירוט ב-`ai-tests.md`.

## בדיקות

| בדיקה | תוצאה |
|---|---|
| בדיקות קוד (`node --test tests/`) | 35 מתוך 35 |
| `classify_tags` מול השרת המקומי | 10 מתוך 10 |
| `phrase` מול השרת המקומי, הרצה סופית | 5 מתוך 5 |
| הרצת `supabase/milestone-6.sql` | הרצתי מ-Chrome באישורך, בפרויקט `mmtfwmerqmkgliqlvyto`. "Success". שתי ההרצות הקודמות לא הגיעו לפרויקט הזה |
| `product_specs` דרך ה-API הציבורי | 9 השורות, לפי הסדר, עם התגיות |
| עמוד המוצר, מקומי | 9 המאפיינים האמיתיים, בלי `[demo value]`. תמונת הסטודיו |
| מסלול א, מקומי: ספר, רצפת אריחים, מתגלגל | 2 מאפיינים (בסיס, גלגלים), פתיח בלי פסק דין, טופס מייל |
| שמירת הפנייה כלקוח אנונימי | נשמרה (`check.demo@example.com`, "רוצה להזמין") |
| מסלול ב, מקומי | נפתח כרגיל. אין שגיאות בקונסול |
| לוח בעל העסק | לא נבדק בדפדפן, כי זה דורש את הסיסמה שלך. הפונקציות שמציגות נושאים ומאפיינים נבדקות בבדיקות הקוד |

## להמשך

- **בדיקה שלך בלוח:** להיכנס ל-`dashboard.html` ולבדוק את 3 פניות ההתאמה: 2 פניות הדוגמה ופניית הבדיקה.
- **n8n:** הקבצים מעודכנים, והחיבור עדיין בשלב 2 של `presentation-prep.md`.
- **תקלת המשענת ב-`faults`:** לשרפרף אין משענת. כדאי להחליף בתקלה אמיתית.
- **קבצי מקור:** `images/Rolling_studio.png` ו-`images/Rolling Stool.jpg` לא נכנסו לריפו.

## אחרי הדחיפה

| בדיקה | תוצאה |
|---|---|
| GitHub Pages | נפרס מהקומיט `4f8be9a`, כ-30 שניות אחרי הדחיפה |
| פונקציית Vercel | `classify_tags` עונה: `{"ok":true,"matched_tags":["floor"]}` |
| עמוד המוצר באתר החי | 9 המאפיינים האמיתיים ותמונת הסטודיו. אין שגיאות |
| מסלול א באתר החי: רופא שיניים, כיסא גבוה | מאפיין גובה המושב, פתיח בלי פסק דין, טופס מייל. כ-40 שניות עד התשובה |
| build | `builds/milestone-6.zip`, 47 רשומות, עם התמונה ותמונות 360, בלי קבצי המקור |

**זמן התגובה:** כ-40 שניות לשתי קריאות למודל, כי המודל הראשון לא עונה בתוך 10 שניות והפונקציה עוברת לבא בתור. זה פער A2 ב-`presentation-prep.md`, ושלב 4 שם מטפל בו.
