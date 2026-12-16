# Milestone 7: חיבור n8n, המיילים יוצאים בפועל

16.12.2026. סוגר את פער A1 ב-`presentation-prep.md`, ואת תנאי ההשלמה שנשארו פתוחים במיילסטונים 2, 3 ו-5, כי n8n נדחה עד שיילמד בקורס.

## מה נעשה

| רכיב | איפה | מה |
|---|---|---|
| חשבון n8n Cloud | `ido1010.app.n8n.cloud` | חשבון ניסיון, 14 יום. מחזיק עד אחרי ההגשה ב-21.12 |
| `WIZEROLL request emails` | n8n, פעיל | יובא מ-`n8n/request-emails.json`. Gmail מחובר, כתובות בדיקה עם `+customer` ו-`+owner`, Header Auth עם `x-wizeroll-secret` |
| `WIZEROLL daily reminders` | n8n, פעיל | יובא מ-`n8n/daily-reminders.json`. Supabase מחובר במפתח `sb_secret_` (setup manually, לא OAuth). כל יום ב-09:00 |
| Database Webhook | Supabase, `wizeroll_requests_to_n8n` | `requests`, Insert ו-Update, POST ל-Production URL עם הכותרת הסודית |
| `supabase/milestone-7.sql` | Supabase | `grant select, update on public.requests to service_role` |
| `n8n/README.md` | ריפו | מדריך התקנה מחדש בחשבון אחר. בלי סודות ובלי כתובות אמיתיות |
| `js/dashboard.js`, `js/dashboard-view.js`, `js/supabase-client.js` | ריפו | הודעת שגיאה בכניסה לפי הסיבה האמיתית, במקום "email or password is not correct" לכל כישלון |

הסודות (הכותרת של ה-Webhook, מפתח ה-`sb_secret_`, ההרשאה ל-Gmail) נמצאים רק ב-n8n וב-Supabase. כתובות הבדיקה האמיתיות נמצאות רק בצמתי הקוד ב-n8n. בריפו נשארו הכתובות המומצאות.

## בדיקות

| בדיקה | תוצאה |
|---|---|
| Webhook בלי הכותרת הסודית | 403, "Authorization data is wrong!" |
| Webhook עם הכותרת, מייל `@example.com` | 200, אף מייל לא נשלח |
| פניית התאמה באתר החי, `+customer`, "רוצה להזמין" | מייל "the stool features you asked about", עם הפתיח ושני המאפיינים (פיצ'ר 25) |
| קריאת שירות באתר החי, "the stool keeps sinking" | מייל ללקוח "service request received", והתראה ל-`+owner` עם הלקוח, התקלה והשיחה (פיצ'ר 26) |
| אישור הקריאה בלוח, Replacement | מייל ללקוח "service request: approved" (פיצ'ר 29) |
| לוח בעל העסק, פניית התאמה | מציג Topics (Floor, Moving around), Wants to order ו-Features shown. זו הבדיקה שהייתה פתוחה במיילסטון 6 |
| תזכורות, הרצה ידנית אחרי הזזת שתי פניות אחורה בזמן | 2 פניות התאמה נמצאו, 1 נשלחה (`omer.demo` סוננה, כי אינה כתובת בדיקה). קריאה ממתינה אחת, התראה אחת. שתיהן סומנו (פיצ'רים 27, 28) |
| תזכורות, הרצה שנייה | 0 נבנו, צמתי ה-Gmail לא רצו, אף מייל. `reminder_sent` ו-`escalation_sent` מונעים כפילות |

## בעיות בדרך

- **`permission denied for table requests` בתזכורות:** המפתח הסודי פועל כ-`service_role`, ול-`service_role` לא היו הרשאות על הטבלה. `setup.sql` נתן הרשאות רק ל-`anon` ול-`authenticated`, ופרויקטים חדשים ב-Supabase לא נותנים ל-`service_role` גישה לבד. התיקון ב-`supabase/milestone-7.sql`: רק `select` ו-`update`.
- **כניסה ללוח:** הסיסמה של משתמש בעל העסק לא הייתה ידועה. המשתמש נמחק ונוצר מחדש, ואז הסיסמה נקבעה ב-SQL Editor (`extensions.crypt` עם `gen_salt('bf')`). כדאי למחוק את השאילתה הזו מרשימת PRIVATE ב-SQL Editor, כי הסיסמה נשמרה בה. הלוח הציג "סיסמה שגויה" לכל כישלון, ועכשיו הוא מציג את הסיבה האמיתית.
- **נתיב ה-Webhook:** n8n נתן לנתיב מזהה אקראי במקום `wizeroll-requests`. זה טוב יותר, כי אי אפשר לנחש אותו.

## להמשך

- **נתוני הבדיקה:** שתי פניות הוזזו אחורה בזמן. `supabase/demo-reset.sql` ב-20.12 מנקה אותן.
- **אחרי תקופת הניסיון:** התהליכים מפסיקים לרוץ כשהחשבון פג. להעביר לחשבון אחר לפי `n8n/README.md`, ולעדכן את ה-URL ב-Database Webhook.
- **אזור הזמן של התזכורות:** לבדוק ב-Settings של ה-workflow אם 09:00 הוא לפי שעון ישראל.
