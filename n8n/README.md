# n8n: התקנה מחדש

שני התהליכים של WIZEROLL, ואיך מחברים אותם בחשבון n8n חדש. כל המפתחות והכתובות האמיתיות נשארים ב-n8n וב-Supabase. הקבצים כאן כוללים רק כתובות מומצאות.

| קובץ | מה הוא עושה | טריגר |
|---|---|---|
| `request-emails.json` | מייל ללקוח כשנשמרת פניית התאמה, מייל ללקוח והתראה לבעל העסק כשנפתחת קריאת שירות, ומייל ללקוח עם ההחלטה של בעל העסק | Webhook, מ-Supabase |
| `daily-reminders.json` | תזכורת ללקוח שלא הזמין תוך 3 ימים, והתראה לבעל העסק על קריאה שממתינה יותר מיומיים. מסמן `reminder_sent` ו-`escalation_sent`, כדי שלא יישלח פעמיים | כל יום ב-09:00 |

## מה עובר בייבוא ומה לא

- **עובר:** הצמתים, החיבורים ביניהם והקוד.
- **לא עובר:** ה-Credentials (Gmail, Supabase והסוד של ה-Webhook), וכתובת ה-Webhook. בחשבון חדש מחברים אותם מחדש, לפי השלבים למטה, ומעדכנים את הכתובת ב-Supabase.

## 1. `request-emails`

1. **Create workflow**, ואז **⋯**, **Import from File**, ובוחרים את `request-emails.json`.
2. **Send with Gmail:** **Sign in with Google**, מחשבון ה-Gmail של הסטודנט. בלי גישה מתמשכת.
3. **Build emails:** מחליפים את שתי השורות הראשונות בכתובות הבדיקה, באותיות קטנות. כתובת עם `+` מגיעה לאותה תיבה:
   ```js
   const TEST_ADDRESSES = ['you+customer@gmail.com', 'you@gmail.com'];
   const OWNER_ADDRESS = 'you+owner@gmail.com';
   ```
4. **Supabase insert:** **Credential for Header Auth**, ואז **Create new**:
   - **Name:** `x-wizeroll-secret`
   - **Value:** סוד אקראי חדש, למשל מ-`node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"`
5. מעתיקים את ה-**Production URL** מראש הצומת. n8n עשוי לתת לנתיב מזהה אקראי במקום `wizeroll-requests`. זה בסדר.
6. **Publish.**

**בדיקה בלי לשלוח מייל:** בקשה בלי הכותרת צריכה להחזיר 403, ובקשה עם הכותרת ומייל `@example.com` צריכה להחזיר 200 בלי לשלוח כלום.

## 2. Database Webhook ב-Supabase

**Integrations**, ואז **Database Webhooks**, **Webhooks**, **Create a new hook**:

| שדה | ערך |
|---|---|
| Name | `wizeroll_requests_to_n8n` |
| Table | `requests` |
| Events | Insert, Update |
| Type | HTTP Request, POST |
| URL | ה-Production URL משלב 1 |
| HTTP Headers | `Content-Type: application/json`, ו-`x-wizeroll-secret: <הסוד משלב 1>` |
| HTTP Parameters | ריק |

## 3. `daily-reminders`

1. מייבאים את `daily-reminders.json`.
2. **Fit checks without an order:** **setup manually**, ולא "Connect to Supabase", שנותן גישה לכל החשבון:
   - **Host:** `https://mmtfwmerqmkgliqlvyto.supabase.co`
   - **Secret Key:** ב-Supabase: **Project Settings**, **API Keys**, **Secret keys**, ואז **Reveal**. מתחיל ב-`sb_secret_`.

   n8n מחבר את אותו Credential לכל ארבעת צמתי ה-Supabase.
3. בוחרים את חיבור ה-Gmail ב-**Send customer reminder** וב-**Send owner alert**.
4. מחליפים את כתובות הבדיקה ב-**Build customer reminders** וב-**Build owner alerts**, כמו בשלב 1.
5. מריצים `supabase/milestone-7.sql`, שנותן ל-`service_role` הרשאת `select` ו-`update` על `requests`. בלעדיו: "permission denied for table requests".
6. **Execute** לבדיקה, ואחר כך **Publish**.

**בדיקה:** מזיזים פנייה אחורה בזמן ב-SQL (`created_at = now() - interval '5 days'`) ומריצים **Execute**. אמור לצאת מייל אחד. בהרצה שנייה אף מייל לא יוצא.
