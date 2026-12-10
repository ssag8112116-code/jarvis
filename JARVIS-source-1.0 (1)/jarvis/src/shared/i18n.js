/* JARVIS – interface texts in Hebrew and English. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.JarvisI18n = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const he = {
    'state.idle': 'מוכן', 'state.listening': 'מקשיב', 'state.transcribing': 'מעבד דיבור', 'state.thinking': 'חושב', 'state.speaking': 'מדבר',
    'status.online': 'מקוון · רשת מוגנת', 'status.offline': 'מנותק מהאינטרנט', 'status.noModel': 'לא נבחר מודל', 'status.noKey': 'חסר מפתח',
    'status.micLive': '● מיקרופון פעיל', 'status.micOff': 'מיקרופון כבוי', 'status.micDisabled': 'קלט קולי לא מוגדר',
    'caption.searching': 'מחפש באינטרנט…', 'caption.listening': 'אני מקשיב…', 'caption.listeningAgain': 'ממשיך להקשיב…', 'caption.transcribing': 'מתמלל…', 'caption.notHeard': 'לא שמעתי דיבור. נסה שוב.',
    'weather.setCity': 'בחר עיר בהגדרות כדי לראות מזג אוויר', 'weather.offline': 'מזג אוויר: מנותק מהאינטרנט', 'weather.error': 'לא ניתן לטעון מזג אוויר כרגע',
    'weather.notFound': 'העיר "{city}" לא נמצאה', 'weather.humidity': 'לחות', 'weather.wind': 'רוח קמ״ש',
    'wx.clear': 'בהיר', 'wx.partly': 'מעונן חלקית', 'wx.cloudy': 'מעונן', 'wx.fog': 'ערפל', 'wx.drizzle': 'טפטוף', 'wx.rain': 'גשם', 'wx.snow': 'שלג', 'wx.storm': 'סופת רעמים',

    'tools.timers': 'טיימרים', 'tools.calc': 'מחשבון', 'tools.files': 'קבצים',
    'tools.kindTimer': 'טיימר', 'tools.kindAlarm': 'שעון מעורר', 'tools.kindReminder': 'תזכורת',
    'tools.minutes': 'דקות', 'tools.labelPh': 'תיאור (לא חובה)', 'tools.add': 'הוסף', 'tools.cancel': 'בטל', 'tools.none': 'אין טיימרים פעילים',
    'tools.memoryOnly': 'טיימרים ותזכורות נשמרים רק כל עוד התוכנה פתוחה – לא נשמר דבר בדיסק.',
    'tools.degrees': 'מעלות (במקום רדיאנים)', 'tools.calcError': 'ביטוי לא תקין', 'tools.badMinutes': 'הזן מספר דקות תקין (1–1440)',
    'tools.inMinutes': 'בעוד {n} דק׳', 'tools.set': 'נקבע', 'tools.fired': 'הזמן הגיע', 'tools.firedSpeech': '{kind}: {label}. הזמן הגיע.', 'tools.dismiss': 'אישור',

    'files.where': 'כל הקבצים שג׳רוויס יוצר נשמרים רק בתיקייה הייעודית שלו.', 'files.openFolder': 'פתח תיקייה', 'files.refresh': 'רענן',
    'files.none': 'עדיין אין קבצים', 'files.saved': 'נשמר', 'files.open': 'פתח', 'files.noTable': 'אין טבלה בתשובה הזו', 'files.noSlides': 'אין מצגת בתשובה הזו', 'files.failed': 'השמירה נכשלה',

    'quick.news': 'חדשות היום', 'quick.research': 'מחקר מעמיק', 'quick.translate': 'תרגום חי', 'quick.slides': 'צור מצגת',
    'quick.newsPrompt': 'מה החדשות החשובות היום בישראל ובעולם? תן כותרות קצרות עם מקורות.',
    'quick.researchArmed': 'ההודעה הבאה תבוצע כמחקר מעמיק עם חיפושים מרובים ומקורות.',
    'quick.translateOn': 'תרגום חי פעיל: עברית ↔ אנגלית. דבר או כתוב.', 'quick.translateOff': 'תרגום חי כבוי',
    'quick.slidesPrompt': 'צור מצגת של 6 שקפים על: ',
    'mode.chat': 'שיחה', 'mode.translate': 'תרגום', 'mode.research': 'מחקר מעמיק', 'mode.news': 'חדשות',

    'chat.title': 'שיחה נוכחית', 'chat.new': 'שיחה חדשה (מוחק את השיחה)', 'chat.copy': 'העתק', 'chat.copied': 'הועתק', 'chat.speak': 'הקרא',
    'chat.tokens': 'טוקנים: נשלחו ↑ / התקבלו ↓', 'chat.slidesCount': 'שקפים', 'chat.savePptx': 'שמור כ-PowerPoint', 'chat.stopped': 'נעצר.',
    'chat.cleared': 'השיחה נמחקה מהזיכרון', 'chat.empty': '(לא התקבלה תשובה)',
    'chat.emptyLog': 'שלום. אני ג׳רוויס.\nכתוב שאלה למטה, או לחץ על המיקרופון.\nהשיחה נשמרת רק בזיכרון ונמחקת בסגירה.',

    'dock.mic': 'מיקרופון (רווח)', 'dock.placeholder': 'במה אוכל לעזור? (Enter לשליחה)', 'dock.send': 'שלח', 'dock.stop': 'עצור (Esc)',
    'dock.search': 'חיפוש באינטרנט', 'dock.offline': 'ניתוק מוחלט מהאינטרנט', 'dock.panels': 'הסתר/הצג חלוניות', 'dock.fullscreen': 'מסך מלא (F11)', 'dock.settings': 'הגדרות',
    'mic.live': 'המיקרופון פעיל', 'mic.denied': 'אין גישה למיקרופון. בדוק את הגדרות הפרטיות של Windows.',
    'mic.notConfigured': 'קלט קולי כבוי. בחר מנוע זיהוי דיבור בהגדרות ← קול.',
    'net.nowOffline': 'מנותק מהאינטרנט. רק מודלים מקומיים (Ollama) יעבדו.', 'net.nowOnline': 'חזרה לרשת המוגנת',
    'search.on': 'חיפוש באינטרנט פעיל', 'search.off': 'חיפוש באינטרנט כבוי',
    'notice.search-unavailable': 'החיפוש באינטרנט לא נתמך במודל/בחשבון הזה – עניתי בלי חיפוש.',
    'boot.needKey': 'כדי להתחיל, הוסף מפתח API (או בחר Ollama מקומי) בהגדרות.',

    'err.NO_KEY': 'חסר מפתח API עבור {provider}. הוסף אותו בהגדרות ← בינה מלאכותית.',
    'err.AUTH': 'המפתח של {provider} נדחה. בדוק שהעתקת אותו נכון.',
    'err.RATE_LIMIT': '{provider}: יותר מדי בקשות או שנגמרה המכסה. נסה שוב בעוד רגע.',
    'err.NOT_FOUND': '{provider}: המודל לא נמצא. בחר מודל אחר בהגדרות (כפתור "רענן רשימה").',
    'err.BAD_REQUEST': '{provider}: הבקשה נדחתה – {msg}', 'err.SERVER': '{provider}: תקלה זמנית אצל הספק. נסה שוב.',
    'err.NO_MODEL': 'לא נבחר מודל. בחר מודל בהגדרות.', 'err.NET_BLOCKED': 'הבקשה נחסמה על ידי מגן הרשת ({reason}).',
    'err.offline': 'מצב "מנותק מהאינטרנט" פעיל. בחר Ollama מקומי, או חבר מחדש.', 'err.ollamaDown': 'Ollama לא פועל במחשב. הפעל את Ollama ונסה שוב.',
    'err.network': 'אין חיבור לאינטרנט או שהשרת לא זמין.', 'err.ERROR': 'שגיאה: {msg}', 'err.ABORT': 'נעצר.', 'err.STT_OFF': 'זיהוי דיבור כבוי.',
    'err.tts': 'הקול בענן נכשל – עברתי לקול המקומי.', 'err.PATH_ESCAPE': 'הגישה לנתיב נחסמה.',

    'set.tabGeneral': 'כללי', 'set.tabAi': 'בינה מלאכותית', 'set.tabVoice': 'קול', 'set.tabPrivacy': 'פרטיות ואבטחה', 'set.tabHelp': 'עזרה', 'set.close': 'סגור',
    'set.uiLang': 'שפת ממשק', 'set.nameHe': 'שם העוזר (עברית)', 'set.nameEn': 'שם העוזר (אנגלית)', 'set.personality': 'סגנון דיבור',
    'set.pButler': 'משרת-על בריטי (קלאסי)', 'set.pFriendly': 'ידידותי', 'set.pConcise': 'תמציתי', 'set.pTeacher': 'מורה סבלני',
    'set.humor': 'חוש הומור', 'set.customStyle': 'הוראות סגנון נוספות', 'set.customStylePh': 'למשל: דבר בקצרה ותן דוגמאות מעשיות',
    'set.city': 'עיר למזג אוויר', 'set.cityPh': 'למשל: באר שבע', 'set.tempUnit': 'יחידת טמפרטורה', 'set.hebDate': 'הצג תאריך עברי', 'set.fps': 'קצב אנימציה (FPS)',
    'set.provider': 'מנוע בינה מלאכותית', 'set.ollamaLocal': 'Ollama – מקומי, ללא אינטרנט', 'set.model': 'מודל', 'set.refreshModels': 'רענן רשימה',
    'set.webSearch': 'חיפוש באינטרנט', 'set.ollamaUrl': 'כתובת Ollama', 'set.modelsFound': 'נמצאו {n} מודלים',
    'set.keysTitle': 'מפתחות API', 'set.keysHint': 'המפתחות מוצפנים על ידי Windows ונשמרים רק במחשב הזה. הממשק לעולם לא רואה אותם.',
    'set.keyPh': 'הדבק מפתח (השאר ריק ושמור כדי למחוק)', 'set.saveKey': 'שמור', 'set.keySaved': 'המפתח נשמר', 'set.keyInvalid': 'פורמט מפתח לא תקין',
    'set.keyStoredEnc': '✓ שמור (מוצפן)', 'set.keyStoredMem': '✓ לשיחה זו בלבד', 'set.keyNone': 'אין מפתח',
    'set.speakMode': 'מתי להקריא תשובות', 'set.speakAlways': 'תמיד', 'set.speakVoice': 'רק כשדיברתי', 'set.speakNever': 'אף פעם',
    'set.ttsEngine': 'מנוע קול', 'set.ttsLocal': 'קול מקומי של Windows (פרטי)', 'set.ttsOpenai': 'קול ענן טבעי – OpenAI', 'set.off': 'כבוי',
    'set.openaiTtsModel': 'מודל קול OpenAI', 'set.openaiSttModel': 'מודל תמלול OpenAI', 'set.voiceHe': 'קול בעברית', 'set.voiceEn': 'קול באנגלית', 'set.openaiVoice': 'קול OpenAI', 'set.rate': 'מהירות דיבור', 'set.pitch': 'עומק הקול (נמוך = עמוק)',
    'set.testVoice': 'בדיקת קול', 'set.auto': 'אוטומטי', 'set.noVoice': 'לא מותקן קול בשפה זו',
    'set.sttTitle': 'זיהוי דיבור (מיקרופון)', 'set.sttEngine': 'מנוע זיהוי דיבור', 'set.sttOff': 'כבוי (הקלדה בלבד)',
    'set.sttLocal': 'Whisper מקומי – פרטי, ללא אינטרנט', 'set.sttOpenai': 'OpenAI בענן', 'set.sttLang': 'שפת דיבור',
    'set.whisperUrl': 'כתובת Whisper מקומי', 'set.convMode': 'שיחה רציפה (להקשיב שוב אחרי תשובה)', 'set.silence': 'שקט לסיום משפט (מ״ש)',
    'set.sttHint': 'המיקרופון כבוי כברירת מחדל ונדלק רק בלחיצה. ההקלטה נשמרת בזיכרון בלבד ונמחקת מיד אחרי התמלול. מילת הקריאה "ג׳רוויס" אינה זמינה בגרסה זו.',
    'set.offline': 'ניתוק מוחלט מהאינטרנט', 'set.allowLan': 'אפשר שרתים ברשת המקומית (Ollama במחשב אחר)', 'set.probeFolder': 'תיקייה אישית לבדיקת בידוד',
    'set.selfTest': 'הרץ בדיקת אבטחה', 'set.clearSession': 'נקה את השיחה והמטמון', 'set.wipeKeys': 'מחק את כל המפתחות',
    'set.sessionCleared': 'השיחה והמטמון נוקו', 'set.keysWiped': 'כל המפתחות נמחקו',
    'set.netLog': 'יומן תעבורת רשת', 'set.netLogHint': 'כל פנייה של ג׳רוויס לרשת מתועדת כאן (לאן ולמה – בלי תוכן). היומן בזיכרון בלבד.',
    'set.netLogEmpty': 'אין עדיין תעבורה', 'set.clear': 'נקה', 'set.dataDir': 'תיקיית התוכנה',
    'set.selfTestRunning': 'בודק…', 'set.selfTestSummary': 'עברו {passed} מתוך {total} בדיקות',
    'mode.os.windows-sandbox': 'מצב בידוד: Windows Sandbox – בידוד מלא ברמת מערכת ההפעלה. הקבצים שלך אינם קיימים בתוך הסביבה.',
    'mode.os.isolated-user': 'מצב בידוד: משתמש Windows ייעודי – מערכת ההפעלה חוסמת גישה לתיקיות האישיות שלך.',
    'mode.os.standard': 'מצב רגיל: ההגנות של התוכנה פעילות, אבל אין עדיין בידוד ברמת מערכת ההפעלה. להגנה מלאה הפעל דרך Windows Sandbox או משתמש ייעודי (ראה מדריך ההתקנה).',
    'st.file-guard': 'מגן קבצים חוסם', 'st.net-guard': 'מגן רשת חוסם', 'st.offline-switch': 'מתג ניתוק', 'st.ui': 'בידוד הממשק', 'st.keys-encrypted-by-os': 'הצפנת מפתחות',
    'st.os-mode': 'בידוד מערכת הפעלה', 'st.no-admin-rights': 'ללא הרשאות מנהל', 'st.os-probe': 'מערכת ההפעלה חוסמת תיקייה אישית',

    'disc.anthropic': 'Claude (Anthropic): נשלחים רק הטקסטים של השיחה הנוכחית (מה שכתבת ותשובות קודמות בשיחה), הוראות האישיות, והתאריך/שעה. כשהחיפוש פעיל – Claude מחפש באינטרנט מהשרתים שלו. מדיניות: ב-API, Anthropic מוחקת קלט ופלט אוטומטית תוך 30 יום (ייתכן שמירה ארוכה יותר אם תוכן מסומן כהפרת מדיניות או לפי חוק), ולא משתמשת בהם לאימון כברירת מחדל.',
    'disc.openai': 'OpenAI: נשלחים רק הטקסטים של השיחה הנוכחית, הוראות האישיות והתאריך/שעה. ג׳רוויס שולח store=false כדי שהתשובה לא תישמר כמצב יישום. מדיניות: מידע מה-API לא משמש לאימון (אלא אם הצטרפת לכך), ויומני ניטור שימוש לרעה נשמרים עד 30 יום.',
    'disc.gemini': 'Gemini (Google): נשלחים רק הטקסטים של השיחה הנוכחית, הוראות האישיות והתאריך/שעה.\n⚠ חשוב: במסלול החינמי של Gemini API, Google רשאית להשתמש בתוכן לשיפור המוצרים ובודקים אנושיים עשויים לקרוא אותו. במסלול בתשלום (פרויקט עם חיוב) התוכן לא משמש לשיפור, ונשמר לזמן מוגבל לזיהוי שימוש לרעה. אל תשלח מידע רגיש במסלול החינמי.',
    'disc.ollama': 'Ollama (מקומי): שום דבר לא יוצא מהמחשב. המודל רץ אצלך. חיפוש באינטרנט אינו זמין במצב זה.',
    'disc.ttsOpenai': 'קול ענן (OpenAI): טקסט המשפטים שמוקראים נשלח ל-OpenAI כדי ליצור קול. יומני ניטור עד 30 יום.',
    'disc.sttOpenai': 'זיהוי דיבור בענן (OpenAI): הקלטת המשפט שלך (רק מרגע שלחצת על המיקרופון ועד סוף המשפט) נשלחת ל-OpenAI לתמלול. ההקלטה אינה נשמרת אצל ג׳רוויס.',
    'disc.sttLocal': 'Whisper מקומי: ההקלטה עוברת רק לתוכנת Whisper שרצה במחשב שלך. שום דבר לא יוצא לאינטרנט.',
    'disc.weather': 'מזג אוויר (Open-Meteo): נשלח רק שם העיר שהקלדת. ללא חשבון, ללא מיקום אוטומטי.',

    'help.sections': [
      { title: 'התחלה מהירה', lines: [
        '1. פתח הגדרות ← בינה מלאכותית, בחר מנוע (Claude / OpenAI / Gemini / Ollama) והדבק מפתח API.',
        '2. בהגדרות ← כללי, הקלד עיר למזג האוויר.',
        '3. כתוב שאלה בשורה התחתונה ולחץ Enter. ג׳רוויס יענה בכתב ובקול.'] },
      { title: 'דיבור', lines: [
        'בהגדרות ← קול בחר מנוע זיהוי דיבור: Whisper מקומי (פרטי) או OpenAI (ענן).',
        'לחץ על כפתור המיקרופון או על מקש הרווח, דבר, וג׳רוויס יזהה לבד את סוף המשפט.',
        'כדי לקטוע את ג׳רוויס – לחץ Esc, את כפתור העצירה, או את המיקרופון (ואז דבר).',
        'שיחה רציפה: אחרי כל תשובה ג׳רוויס מקשיב שוב אוטומטית (ניתן לכבות).',
        'מילת הקריאה "ג׳רוויס" תתווסף בשלב הבא – כרגע ההפעלה היא בלחיצה בלבד, כך שהמיקרופון אף פעם לא פתוח ברקע.'] },
      { title: 'קיצורי מקלדת', lines: ['רווח – מיקרופון', 'Esc – עצירה', 'F11 – מסך מלא', 'Ctrl+L – מעבר לשורת הכתיבה', 'Ctrl+Shift+N – שיחה חדשה', 'Ctrl+, – הגדרות'] },
      { title: 'קבצים', lines: ['מתחת לכל תשובה יש כפתורים לשמירה כ-Word, PDF, Excel (כשיש טבלה), PowerPoint (כשיש מצגת) ו-Markdown.', 'הקבצים נשמרים רק בתיקייה של ג׳רוויס. לשונית "קבצים" מציגה אותם.'] },
      { title: 'פרטיות', lines: ['השיחה נשמרת בזיכרון בלבד ונמחקת בסגירה או בלחיצה על "שיחה חדשה".', 'כפתור הניתוק בפינה חוסם את כל האינטרנט.', 'בלשונית "פרטיות ואבטחה" אפשר לראות כל פנייה לרשת ולהריץ בדיקת אבטחה.'] },
    ],
  };

  const en = {
    'state.idle': 'Ready', 'state.listening': 'Listening', 'state.transcribing': 'Processing speech', 'state.thinking': 'Thinking', 'state.speaking': 'Speaking',
    'status.online': 'Online · guarded network', 'status.offline': 'Disconnected from internet', 'status.noModel': 'no model', 'status.noKey': 'key missing',
    'status.micLive': '● Microphone live', 'status.micOff': 'Microphone off', 'status.micDisabled': 'Voice input not set up',
    'caption.searching': 'Searching the web…', 'caption.listening': 'Listening…', 'caption.listeningAgain': 'Still listening…', 'caption.transcribing': 'Transcribing…', 'caption.notHeard': 'I did not hear any speech. Try again.',
    'weather.setCity': 'Choose a city in Settings to see the weather', 'weather.offline': 'Weather: offline', 'weather.error': 'Weather unavailable right now',
    'weather.notFound': 'City "{city}" not found', 'weather.humidity': 'Humidity', 'weather.wind': 'Wind km/h',
    'wx.clear': 'Clear', 'wx.partly': 'Partly cloudy', 'wx.cloudy': 'Cloudy', 'wx.fog': 'Fog', 'wx.drizzle': 'Drizzle', 'wx.rain': 'Rain', 'wx.snow': 'Snow', 'wx.storm': 'Thunderstorm',

    'tools.timers': 'Timers', 'tools.calc': 'Calculator', 'tools.files': 'Files',
    'tools.kindTimer': 'Timer', 'tools.kindAlarm': 'Alarm', 'tools.kindReminder': 'Reminder',
    'tools.minutes': 'minutes', 'tools.labelPh': 'Label (optional)', 'tools.add': 'Add', 'tools.cancel': 'Cancel', 'tools.none': 'No active timers',
    'tools.memoryOnly': 'Timers and reminders live only while the app is open – nothing is saved to disk.',
    'tools.degrees': 'Degrees (instead of radians)', 'tools.calcError': 'Invalid expression', 'tools.badMinutes': 'Enter valid minutes (1–1440)',
    'tools.inMinutes': 'in {n} min', 'tools.set': 'Set', 'tools.fired': 'Time is up', 'tools.firedSpeech': '{kind}: {label}. Time is up.', 'tools.dismiss': 'OK',

    'files.where': 'Every file JARVIS creates is saved only in its own dedicated folder.', 'files.openFolder': 'Open folder', 'files.refresh': 'Refresh',
    'files.none': 'No files yet', 'files.saved': 'Saved', 'files.open': 'Open', 'files.noTable': 'This answer has no table', 'files.noSlides': 'This answer has no slides', 'files.failed': 'Saving failed',

    'quick.news': "Today's news", 'quick.research': 'Deep research', 'quick.translate': 'Live translation', 'quick.slides': 'Create slides',
    'quick.newsPrompt': 'What are the most important news stories today in Israel and the world? Give short headlines with sources.',
    'quick.researchArmed': 'Your next message will run as deep research with multiple searches and sources.',
    'quick.translateOn': 'Live translation on: Hebrew ↔ English. Speak or type.', 'quick.translateOff': 'Live translation off',
    'quick.slidesPrompt': 'Create a 6-slide presentation about: ',
    'mode.chat': 'Chat', 'mode.translate': 'Translation', 'mode.research': 'Deep research', 'mode.news': 'News',

    'chat.title': 'Current conversation', 'chat.new': 'New conversation (erases this one)', 'chat.copy': 'Copy', 'chat.copied': 'Copied', 'chat.speak': 'Read aloud',
    'chat.tokens': 'Tokens: sent ↑ / received ↓', 'chat.slidesCount': 'slides', 'chat.savePptx': 'Save as PowerPoint', 'chat.stopped': 'Stopped.',
    'chat.cleared': 'Conversation erased from memory', 'chat.empty': '(no answer received)',
    'chat.emptyLog': 'Hello. I am JARVIS.\nType a question below or press the microphone.\nThe conversation lives in memory only and is erased on exit.',

    'dock.mic': 'Microphone (Space)', 'dock.placeholder': 'How can I help? (Enter to send)', 'dock.send': 'Send', 'dock.stop': 'Stop (Esc)',
    'dock.search': 'Web search', 'dock.offline': 'Disconnect from the internet completely', 'dock.panels': 'Hide/show panels', 'dock.fullscreen': 'Full screen (F11)', 'dock.settings': 'Settings',
    'mic.live': 'Microphone is live', 'mic.denied': 'No microphone access. Check Windows privacy settings.',
    'mic.notConfigured': 'Voice input is off. Choose a speech-recognition engine in Settings → Voice.',
    'net.nowOffline': 'Disconnected from the internet. Only local models (Ollama) will work.', 'net.nowOnline': 'Back on the guarded network',
    'search.on': 'Web search on', 'search.off': 'Web search off',
    'notice.search-unavailable': 'Web search is not supported for this model/account – answered without searching.',
    'boot.needKey': 'To begin, add an API key (or choose local Ollama) in Settings.',

    'err.NO_KEY': 'Missing API key for {provider}. Add it in Settings → AI.',
    'err.AUTH': '{provider} rejected the key. Check that it was copied correctly.',
    'err.RATE_LIMIT': '{provider}: too many requests or quota exhausted. Try again shortly.',
    'err.NOT_FOUND': '{provider}: model not found. Pick another model in Settings ("Refresh list").',
    'err.BAD_REQUEST': '{provider}: request rejected – {msg}', 'err.SERVER': '{provider}: temporary provider error. Try again.',
    'err.NO_MODEL': 'No model selected. Choose one in Settings.', 'err.NET_BLOCKED': 'Request blocked by the network guard ({reason}).',
    'err.offline': 'Offline mode is on. Choose local Ollama, or reconnect.', 'err.ollamaDown': 'Ollama is not running on this computer. Start Ollama and try again.',
    'err.network': 'No internet connection or the server is unreachable.', 'err.ERROR': 'Error: {msg}', 'err.ABORT': 'Stopped.', 'err.STT_OFF': 'Speech recognition is off.',
    'err.tts': 'Cloud voice failed – switched to the local voice.', 'err.PATH_ESCAPE': 'Path access blocked.',

    'set.tabGeneral': 'General', 'set.tabAi': 'AI', 'set.tabVoice': 'Voice', 'set.tabPrivacy': 'Privacy & security', 'set.tabHelp': 'Help', 'set.close': 'Close',
    'set.uiLang': 'Interface language', 'set.nameHe': 'Assistant name (Hebrew)', 'set.nameEn': 'Assistant name (English)', 'set.personality': 'Speaking style',
    'set.pButler': 'British butler (classic)', 'set.pFriendly': 'Friendly', 'set.pConcise': 'Concise', 'set.pTeacher': 'Patient teacher',
    'set.humor': 'Sense of humour', 'set.customStyle': 'Extra style instructions', 'set.customStylePh': 'e.g. be brief and give practical examples',
    'set.city': 'Weather city', 'set.cityPh': 'e.g. London', 'set.tempUnit': 'Temperature unit', 'set.hebDate': 'Show Hebrew date', 'set.fps': 'Animation rate (FPS)',
    'set.provider': 'AI engine', 'set.ollamaLocal': 'Ollama – local, no internet', 'set.model': 'Model', 'set.refreshModels': 'Refresh list',
    'set.webSearch': 'Web search', 'set.ollamaUrl': 'Ollama address', 'set.modelsFound': '{n} models found',
    'set.keysTitle': 'API keys', 'set.keysHint': 'Keys are encrypted by Windows and stored only on this computer. The interface never sees them.',
    'set.keyPh': 'Paste key (leave empty and save to delete)', 'set.saveKey': 'Save', 'set.keySaved': 'Key saved', 'set.keyInvalid': 'Invalid key format',
    'set.keyStoredEnc': '✓ saved (encrypted)', 'set.keyStoredMem': '✓ this session only', 'set.keyNone': 'no key',
    'set.speakMode': 'When to read answers aloud', 'set.speakAlways': 'Always', 'set.speakVoice': 'Only when I spoke', 'set.speakNever': 'Never',
    'set.ttsEngine': 'Voice engine', 'set.ttsLocal': 'Local Windows voice (private)', 'set.ttsOpenai': 'Natural cloud voice – OpenAI', 'set.off': 'Off',
    'set.openaiTtsModel': 'OpenAI voice model', 'set.openaiSttModel': 'OpenAI transcription model', 'set.voiceHe': 'Hebrew voice', 'set.voiceEn': 'English voice', 'set.openaiVoice': 'OpenAI voice', 'set.rate': 'Speaking rate', 'set.pitch': 'Voice depth (low = deep)',
    'set.testVoice': 'Test voice', 'set.auto': 'Automatic', 'set.noVoice': 'no voice installed for this language',
    'set.sttTitle': 'Speech recognition (microphone)', 'set.sttEngine': 'Speech-recognition engine', 'set.sttOff': 'Off (typing only)',
    'set.sttLocal': 'Local Whisper – private, offline', 'set.sttOpenai': 'OpenAI cloud', 'set.sttLang': 'Spoken language',
    'set.whisperUrl': 'Local Whisper address', 'set.convMode': 'Continuous conversation (listen again after answering)', 'set.silence': 'Silence that ends a sentence (ms)',
    'set.sttHint': 'The microphone is off by default and turns on only when you press it. Audio stays in memory and is deleted right after transcription. The "Jarvis" wake word is not available in this version.',
    'set.offline': 'Disconnect from the internet completely', 'set.allowLan': 'Allow servers on the local network (Ollama on another PC)', 'set.probeFolder': 'Personal folder for the isolation test',
    'set.selfTest': 'Run security test', 'set.clearSession': 'Clear conversation & cache', 'set.wipeKeys': 'Delete all keys',
    'set.sessionCleared': 'Conversation and cache cleared', 'set.keysWiped': 'All keys deleted',
    'set.netLog': 'Network traffic log', 'set.netLogHint': 'Every network request JARVIS makes is listed here (where and why – never content). Memory only.',
    'set.netLogEmpty': 'No traffic yet', 'set.clear': 'Clear', 'set.dataDir': 'App folder',
    'set.selfTestRunning': 'Testing…', 'set.selfTestSummary': '{passed} of {total} checks passed',
    'mode.os.windows-sandbox': 'Isolation mode: Windows Sandbox – full OS-level isolation. Your files do not exist inside this environment.',
    'mode.os.isolated-user': 'Isolation mode: dedicated Windows user – the OS blocks access to your personal folders.',
    'mode.os.standard': 'Standard mode: the app protections are active, but there is no OS-level isolation yet. For full protection run through Windows Sandbox or a dedicated user (see the install guide).',
    'st.file-guard': 'File guard blocks', 'st.net-guard': 'Network guard blocks', 'st.offline-switch': 'Offline switch', 'st.ui': 'UI isolation', 'st.keys-encrypted-by-os': 'Key encryption',
    'st.os-mode': 'OS-level isolation', 'st.no-admin-rights': 'No admin rights', 'st.os-probe': 'OS blocks personal folder',

    'disc.anthropic': 'Claude (Anthropic): only the texts of the current conversation (what you wrote and earlier answers in it), the personality instructions and the date/time are sent. With search on, Claude searches the web from its own servers. Policy: for API use, Anthropic automatically deletes inputs and outputs within 30 days (longer only if flagged for a policy violation or required by law) and does not train on them by default.',
    'disc.openai': 'OpenAI: only the texts of the current conversation, the personality instructions and the date/time are sent. JARVIS sends store=false so the response is not kept as application state. Policy: API data is not used for training (unless you opt in); abuse-monitoring logs are kept up to 30 days.',
    'disc.gemini': 'Gemini (Google): only the texts of the current conversation, the personality instructions and the date/time are sent.\n⚠ Important: on the FREE Gemini API tier Google may use content to improve its products and human reviewers may read it. On the paid tier (billing-enabled project) content is not used for improvement and is logged for a limited time for abuse detection. Do not send sensitive information on the free tier.',
    'disc.ollama': 'Ollama (local): nothing leaves your computer. The model runs on your machine. Web search is not available in this mode.',
    'disc.ttsOpenai': 'Cloud voice (OpenAI): the text of the sentences being read is sent to OpenAI to generate audio. Abuse logs up to 30 days.',
    'disc.sttOpenai': 'Cloud speech recognition (OpenAI): your recording of the sentence (only from pressing the mic until the sentence ends) is sent to OpenAI for transcription. JARVIS does not keep the recording.',
    'disc.sttLocal': 'Local Whisper: audio goes only to the Whisper program running on your computer. Nothing goes to the internet.',
    'disc.weather': 'Weather (Open-Meteo): only the city name you typed is sent. No account, no automatic location.',

    'help.sections': [
      { title: 'Quick start', lines: [
        '1. Open Settings → AI, choose an engine (Claude / OpenAI / Gemini / Ollama) and paste an API key.',
        '2. In Settings → General, type a city for the weather.',
        '3. Type a question at the bottom and press Enter. JARVIS answers in text and voice.'] },
      { title: 'Voice', lines: [
        'In Settings → Voice pick a speech-recognition engine: local Whisper (private) or OpenAI (cloud).',
        'Press the microphone button or Space, speak, and JARVIS detects the end of your sentence.',
        'To interrupt JARVIS press Esc, the stop button, or the microphone (then speak).',
        'Continuous conversation: after each answer JARVIS listens again automatically (can be turned off).',
        'The "Jarvis" wake word will come in the next stage – for now activation is by press only, so the microphone is never open in the background.'] },
      { title: 'Keyboard', lines: ['Space – microphone', 'Esc – stop', 'F11 – full screen', 'Ctrl+L – focus the input', 'Ctrl+Shift+N – new conversation', 'Ctrl+, – settings'] },
      { title: 'Files', lines: ['Under every answer there are buttons to save it as Word, PDF, Excel (when there is a table), PowerPoint (when there are slides) and Markdown.', 'Files are saved only in the JARVIS folder; the "Files" tab lists them.'] },
      { title: 'Privacy', lines: ['The conversation is kept in memory only and is erased on exit or with "New conversation".', 'The disconnect button blocks all internet access.', 'In "Privacy & security" you can see every network request and run a security test.'] },
    ],
  };

  const DICTS = { he, en };

  function t(lang, key, vars) {
    const d = DICTS[lang] || he;
    let s = Object.prototype.hasOwnProperty.call(d, key) ? d[key] : (Object.prototype.hasOwnProperty.call(he, key) ? he[key] : key);
    if (typeof s === 'string' && vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? String(vars[k]) : m));
    return s;
  }

  return { t, DICTS };
});
