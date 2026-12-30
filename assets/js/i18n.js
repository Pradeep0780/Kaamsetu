/* KAAMSETU — whole-site language switcher (English ⇄ हिन्दी).
   UMD: the pure translation lookup is exported for Node unit tests; the DOM
   glue only runs in browsers. Strategy: walk every visible text node and
   translate exact matches from the dictionary, plus a few regex rules for
   interpolated strings ("Compared with December"). A MutationObserver keeps
   JS-rendered views in sync after every re-render. English is the source
   language — in English mode nothing is rewritten. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.KAAMSETU_I18N = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------- dictionary: exact English phrase → Hindi ---------- */
  const HI = {
    // Brand & shared
    // Landing · nav & hero
    "Log in": "लॉग इन",
    "Sign up free": "मुफ़्त साइन अप",
    "Go to dashboard": "डैशबोर्ड पर जाएँ",
    "About us": "हमारे बारे में",
    "What we do": "हम क्या करते हैं",
    "How it works": "यह कैसे काम करता है",
    "Smart digital bahi-khata for Indian shops": "भारतीय दुकानों के लिए स्मार्ट डिजिटल बही-खाता",
    "Every rupee of your shop,": "आपकी दुकान का हर रुपया,",
    "crystal clear.": "बिल्कुल साफ़।",
    "Track daily sales, expenses, investments, and udhar from one fast dashboard. Create GST-ready bills, send polite WhatsApp payment reminders, speak entries in Hindi or English, and get plain-language advice on how your shop is doing.":
      "एक तेज़ डैशबोर्ड से रोज़ की बिक्री, खर्च, निवेश और उधार का हिसाब रखें। GST बिल बनाएँ, व्हाट्सऐप पर भुगतान रिमाइंडर भेजें, हिंदी या अंग्रेज़ी में बोलकर एंट्री करें और सीधी भाषा में सलाह पाएँ।",
    "Start free →": "मुफ़्त शुरू करें →",
    "I already have an account": "मेरा खाता पहले से है",
    "Try as guest": "मेहमान के रूप में आज़माएँ",
    "Voice entry in Hindi & English": "हिंदी और अंग्रेज़ी में वॉइस एंट्री",
    "WhatsApp bills & reminders": "व्हाट्सऐप बिल और रिमाइंडर",
    "Works offline on any phone": "किसी भी फ़ोन पर ऑफ़लाइन चलता है",

    // Landing · demo ledger aside
    "Net position · this month": "इस महीने की कुल स्थिति",
    "profit": "मुनाफ़ा",
    "Atta 10kg · 12 sold": "आटा 10kg · 12 बिका",
    "Electricity bill": "बिजली का बिल",
    "Display rack (investment)": "डिस्प्ले रैक (निवेश)",
    "Mohan Kirana · credit repaid": "मोहन किराना · उधार चुकाया",
    "Parle Agro · due in 4 days": "पार्ले एग्रो · 4 दिन में देय",
    "Advice": "सलाह",

    // Landing · numbers band
    "Built-in tools in one dashboard": "एक डैशबोर्ड में बिल्ट-इन टूल",
    "Languages: English & हिन्दी": "भाषाएँ: English और हिन्दी",
    "1-tap": "1-टैप",
    "Free to start for every shop": "हर दुकान के लिए शुरू करना मुफ़्त",

    // Landing · modules section
    "Everything you need": "जो कुछ आपको चाहिए",
    "Run your counter like a modern business.": "अपना काउंटर आधुनिक बिज़नेस की तरह चलाएँ।",
    "Zero spreadsheets, zero jargon — just fast tools built for real Indian shops.": "कोई स्प्रेडशीट नहीं, कोई कठिन भाषा नहीं — सिर्फ़ भारतीय दुकानों के लिए तेज़ टूल।",
    "Sales & live margins": "बिक्री और लाइव मार्जिन",
    "Log each sale with cost price to see profit instantly. Spot your top-selling items, search history, edit entries, and export CSV reports.":
      "लागत मूल्य के साथ हर बिक्री दर्ज करें और तुरंत मुनाफ़ा देखें। टॉप आइटम जानें, खोजें, एंट्री एडिट करें और CSV रिपोर्ट डाउनलोड करें।",
    "Daily pulse & insights": "दैनिक झलक और सलाह",
    "Track 14-day sales vs expenses and 6-month trends. Get plain-language advice on net profit, margin health, and rising costs.":
      "पिछले 14 दिनों की बिक्री बनाम खर्च और 6 महीने का रुझान देखें। मुनाफ़े, मार्जिन और बढ़ते खर्च पर सीधी सलाह पाएँ।",
    "Expense control": "खर्च का हिसाब",
    "Group rent, salary, electricity, and delivery costs by category. Filter fast, fix mistakes anytime, and catch your biggest expense early.":
      "किराया, वेतन, बिजली और डिलीवरी खर्च को श्रेणी में बाँटें। तुरंत फ़िल्टर करें, कभी भी सुधारें और सबसे बड़ा खर्च समय पर पकड़ें।",
    "Investment tracker": "निवेश ट्रैकर",
    "Keep coolers, racks, vehicles, and shop upgrades separate from daily expenses so your real monthly profit stays accurate.":
      "कूलर, रैक, वाहन और दुकान के अपग्रेड को रोज़ के खर्च से अलग रखें ताकि आपका असली मासिक मुनाफ़ा सही रहे।",
    "Udhar & WhatsApp alerts": "उधार और व्हाट्सऐप रिमाइंडर",
    "Track customer and supplier credit with due dates, full repayment history, overdue badges, and one-tap WhatsApp payment reminders.":
      "ग्राहक और सप्लायर के उधार, देय तारीख, भुगतान इतिहास, लेट अलर्ट और एक टैप में व्हाट्सऐप रिमाइंडर संभालें।",
    "GST bills & secure sync": "GST बिल और सुरक्षित सिंक",
    "Create printable bills with optional CGST/SGST splits, share on WhatsApp, back up as JSON, and sync privately with Google or email sign-in.":
      "CGST/SGST के साथ प्रिंट होने वाले बिल बनाएँ, व्हाट्सऐप पर भेजें, JSON बैकअप रखें और Google या ईमेल से सुरक्षित सिंक करें।",

    // Landing · how it works
    "From setup to real profit clarity in three steps.": "सेटअप से असली मुनाफ़े की समझ तक — तीन कदम।",
    "Open your shop account": "अपनी दुकान का खाता खोलें",
    "Sign up with Google or email in under a minute — or explore right away as a guest with sample data.":
      "एक मिनट में Google या ईमेल से साइन अप करें — या सैंपल डेटा के साथ तुरंत मेहमान के रूप में आज़माएँ।",
    "Log or speak the day’s work": "दिन का काम लिखें या बोलकर दर्ज करें",
    "Add sales, expenses, credit, and GST bills by typing or using voice input in Hindi and English.":
      "टाइप करके या हिंदी और अंग्रेज़ी में बोलकर बिक्री, खर्च, उधार और GST बिल जोड़ें।",
    "Act on clear numbers": "साफ़ नंबरों के आधार पर फ़ैसला लें",
    "Check daily trends, share invoices, send WhatsApp reminders, and download Excel-ready CSV reports anytime.":
      "दैनिक रुझान देखें, बिल शेयर करें, व्हाट्सऐप रिमाइंडर भेजें और कभी भी Excel के लिए CSV रिपोर्ट डाउनलोड करें।",

    // Landing · about
    "Built for the counter, designed for clarity.": "काउंटर के लिए बना, स्पष्टता के लिए डिज़ाइन।",
    "KAAMSETU means": "KAAMSETU का मतलब है",
    "the bridge to work": "काम तक का पुल",
    "It is crafted for kirana stores, medical shops, general stores, and wholesalers who work hard all day and want effortless bookkeeping.":
      "इसे किराना, मेडिकल, जनरल स्टोर और थोक दुकानों के लिए बनाया गया है जो दिन भर मेहनत करते हैं और आसान हिसाब चाहते हैं।",
    "You shouldn’t need an accounting degree to know how your month is going. Kaamsetu handles the math, bills, reminders, and insights quietly in the background.":
      "अपना महीना कैसा चल रहा है, यह जानने के लिए अकाउंटिंग की डिग्री नहीं चाहिए। कामसेतु हिसाब, बिल, रिमाइंडर और सलाह चुपचाप पीछे संभालता है।",
    "Created by": "निर्माता:",
    ", from": ", स्थित",
    "Our mission": "हमारा मिशन",
    "Make modern, reliable shop accounting simple, fast, and free for small businesses.":
      "छोटे व्यवसायों के लिए आधुनिक और भरोसेमंद हिसाब-किताब को सरल, तेज़ और मुफ़्त बनाना।",
    "Our vision": "हमारा दृष्टिकोण",
    "Every shopkeeper in India makes confident decisions backed by real-time numbers.":
      "भारत का हर दुकानदार ताज़ा और सच्चे नंबरों के भरोसे आत्मविश्वास से फ़ैसला ले।",
    "Our promise": "हमारा वादा",
    "Plain language, instant backups, and your shop’s data kept strictly private.":
      "सरल भाषा, तुरंत बैकअप और आपकी दुकान का डेटा पूरी तरह निजी।",
    // Landing · about — app download
    "KAAMSETU on your phone": "आपके फ़ोन पर KAAMSETU",
    "Download the Android app — it installs on your phone like an APK (via Chrome), opens full-screen and works even when the network doesn't. No Play Store needed, free forever.":
      "Android ऐप डाउनलोड करें — यह Chrome से APK की तरह फोन पर इंस्टॉल होता है, फुल-स्क्रीन खुलता है और नेटवर्क न हो तब भी चलता है। Play Store की ज़रूरत नहीं, हमेशा मुफ़्त।",
    "Download Android app": "Android ऐप डाउनलोड करें",

    // Landing · CTA band & footer
    "Ready to run your shop smarter?": "अपनी दुकान स्मार्ट तरीके से चलाने को तैयार हैं?",
    "Start tracking sales, udhar, and GST bills free — in under a minute.": "एक मिनट से भी कम में बिक्री, उधार और GST बिल मुफ़्त ट्रैक करना शुरू करें।",
    "Create my free account →": "मेरा मुफ़्त खाता बनाएँ →",
    "Your shop's right hand · Created by Pradeep Kumar · Bhelwa Chhatuani, Motihari, Bihar, India":
      "आपकी दुकान का दायाँ हाथ · निर्माता: Pradeep Kumar · Bhelwa Chhatuani, Motihari, Bihar, India",
    "© 2026 KAAMSETU. All rights reserved.": "© 2026 KAAMSETU। सर्वाधिकार सुरक्षित।",
    "Privacy Policy": "गोपनीयता नीति",
    "Terms of Service": "सेवा की शर्तें",

    // Auth modal
    "Welcome back": "वापसी पर स्वागत है",
    "Create your shop account": "अपनी दुकान का खाता बनाएँ",
    "Log in to manage your shop.": "दुकान संभालने के लिए लॉग इन करें।",
    "Start tracking your shop in about 2 minutes.": "लगभग 2 मिनट में दुकान का हिसाब शुरू करें।",
    "Sign up": "साइन अप",
    "Continue with Google": "Google से जारी रखें",
    "Try as guest (test account)": "मेहमान के रूप में आज़माएँ (टेस्ट खाता)",
    "or with email": "या ईमेल से",
    "Email": "ईमेल",
    "Password": "पासवर्ड",
    "Your password": "आपका पासवर्ड",
    "Log in to dashboard": "डैशबोर्ड में लॉग इन करें",
    "Shop name": "दुकान का नाम",
    "Your name": "आपका नाम",
    "GST number": "GST नंबर",
    "(optional)": "(वैकल्पिक)",
    "Leave blank if not registered": "रजिस्टर्ड न हों तो खाली छोड़ें",
    "Min. 6 characters": "कम से कम 6 अक्षर",
    "Repeat password": "पासवर्ड दोबारा लिखें",
    "Create shop account": "दुकान का खाता बनाएँ",
    "By creating an account you agree to our": "खाता बनाकर आप हमारी",
    "and": "और",
    "Privacy Policy.": "गोपनीयता नीति से सहमत होते हैं।",
    "Demo mode: accounts are saved in this browser. Add Supabase keys in assets/js/config.js for real Google sign-in.":
      "डेमो मोड: खाते सिर्फ़ इस ब्राउज़र में सेव होते हैं। असली Google साइन-इन के लिए config.js में Supabase keys जोड़ें।",

    // Auth errors & toasts (core.js / landing.js / dashboard.js)
    "Enter a valid email address.": "कृपया सही ईमेल पता लिखें।",
    "Password must be at least 6 characters.": "पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।",
    "Please enter the shopkeeper name.": "कृपया दुकानदार का नाम लिखें।",
    "Please enter the shop name.": "कृपया दुकान का नाम लिखें।",
    "GST number looks invalid (e.g. 22AAAAA0000A1Z5).": "GST नंबर सही नहीं लग रहा (जैसे 22AAAAA0000A1Z5)।",
    "An account with this email already exists. Please log in.": "इस ईमेल से खाता पहले से बना है। कृपया लॉग इन करें।",
    "Email or password is incorrect.": "ईमेल या पासवर्ड गलत है।",
    "Welcome back!": "वापसी पर स्वागत है!",
    "Signed in with Google (demo account)": "Google से साइन इन हो गया (डेमो खाता)",
    "Account created. Welcome to KAAMSETU!": "खाता बन गया। KAAMSETU में आपका स्वागत है!",
    "Account created! Check your email to confirm, then log in.": "खाता बन गया! पुष्टि के लिए ईमेल खोलिए, फिर लॉग इन करिए।",
    "Test account ready. Sample data loaded.": "टेस्ट खाता तैयार है। नमूना डेटा लोड हो गया।",
    "Something went wrong. Please try again.": "कुछ गड़बड़ हुई। कृपया फिर कोशिश करें।",
    "Please wait…": "कृपया प्रतीक्षा करें…",
    "Please enter your email and password.": "कृपया ईमेल और पासवर्ड लिखें।",
    "The two passwords do not match.": "दोनों पासवर्ड मेल नहीं खाते।",

    "Overview · KAAMSETU": "सारांश · KAAMSETU",
    "Profit · KAAMSETU": "मुनाफ़ा · KAAMSETU",
    "Loss · KAAMSETU": "नुकसान · KAAMSETU",
    "Investment · KAAMSETU": "निवेश · KAAMSETU",
    "Lend · KAAMSETU": "उधार · KAAMSETU",
    "Settings · KAAMSETU": "सेटिंग्स · KAAMSETU",
    "KAAMSETU · Your shop's right hand": "KAAMSETU · आपकी दुकान का दायाँ हाथ",

    // Billing page & sheet
    "Bill": "बिल",
    "Bill · KAAMSETU": "बिल · KAAMSETU",
    "Make a customer bill — goods, prices, total — and keep a copy": "ग्राहक का बिल बनाइए — सामान, दाम, कुल — और कॉपी अपने पास रखिए",
    "Bills are on this device only.": "बिल सिर्फ़ इस डिवाइस पर हैं।",
    "Run the SQL in supabase/schema.sql to sync them.": "सिंक करने के लिए supabase/schema.sql का SQL चलिए।",
    "New bill": "नया बिल",
    "Customer name": "ग्राहक का नाम",
    "Walk-in customer": "वॉक-इन ग्राहक",
    "Walk-in": "वॉक-इन",
    "Phone": "फ़ोन",
    "Address": "पता",
    "Only if you need it": "सिर्फ़ ज़रूरत हो तो",
    "Anything to remember": "याद रखने लायक कोई बात",
    "Goods": "सामान",
    "Qty": "मात्रा",
    "Rate": "दर",
    "Rate (₹)": "दर (₹)",
    "e.g. Rice 25kg": "जैसे: चावल 25kg",
    "+ Add item": "+ और सामान जोड़ें",
    "Amount": "रकम",
    "Discount ₹": "छूट ₹",
    "Total cost ₹": "कुल लागत ₹",
    "0 if unknown": "पता न हो तो 0",
    "Subtotal": "सब-टोटल",
    "Discount": "छूट",
    "Total": "कुल",
    "Save bill & print": "बिल सेव करें और प्रिंट करें",
    "Recent bills": "हाल के बिल",
    "No bills yet. The bill you save will appear here.": "अभी कोई बिल नहीं। जो बिल सेव करेंगे, वह यहाँ दिखेगा।",
    "View": "देखें",
    "← Back to bills": "← बिलों पर वापस",
    "Print / Save as PDF": "प्रिंट / PDF सेव करें",
    "Delete bill": "बिल हटाएँ",
    "BILL TO": "बिल — किसके नाम",
    "DATE": "तारीख़",
    "NOTE": "नोट",
    "Made with KAAMSETU": "KAAMSETU से बना",
    "Bill saved ✓": "बिल सेव हो गया ✓",
    "Bill deleted": "बिल हटा दिया गया",
    "Add at least one goods item with a quantity.": "कम से कम एक सामान उसकी मात्रा के साथ लिखिए।",
    "Bill total must be more than ₹0.": "बिल का कुल ₹0 से ज़्यादा होना चाहिए।",
    "Tip: create the `bills` table (see supabase/schema.sql) to sync bills across devices — bills stay on this device for now.":
      "सुझाव: `bills` टेबल बनाइए (SQL supabase/schema.sql में है) — तभी बिल सभी डिवाइस पर सिंक होंगे। अभी वे सिर्फ़ इस डिवाइस पर हैं।",
    "Could not load bills from cloud — using this device copy.": "बिल क्लाउड से नहीं आ सके — इस डिवाइस की कॉपी इस्तेमाल हो रही है।",
    "Remove item": "सामान हटाएँ",

    // Dashboard shell
    "Overview": "सारांश",
    "Profit": "मुनाफ़ा",
    "Loss": "नुकसान",
    "Investment": "निवेश",
    "Lend": "उधार",
    "Settings": "सेटिंग्स",
    "Invest": "निवेश",
    "Shopkeeper": "दुकानदार",
    "My Shop": "मेरी दुकान",
    "Sign out": "साइन आउट",
    "Open profile": "प्रोफ़ाइल खोलें",
    "Toggle menu": "मेन्यू खोलें या बंद करें",

    // Overview
    "This month at a glance": "इस महीने एक नज़र में",
    "Compare · last 6 months": "तुलना · पिछले 6 महीने",
    "Profit · last 6 months": "मुनाफ़ा · पिछले 6 महीने",
    "Loss · last 6 months": "नुकसान · पिछले 6 महीने",
    "Investment · last 6 months": "निवेश · पिछले 6 महीने",
    "Lent to customers · last 6 months": "ग्राहकों को दिया उधार · पिछले 6 महीने",
    "Month-by-month comparison": "महीने-दर-महीने तुलना",
    "Current month highlighted": "चालू महीना हाइलाइट है",
    "Month": "महीना",
    "Net": "शुद्ध",

    // Profit
    "Sales minus cost price, month by month": "लागत मूल्य घटाकर, महीने-दर-महीने",
    "Profit this month": "इस महीने का मुनाफ़ा",
    "Revenue": "कुल बिक्री",
    "Total sales value": "कुल बिक्री मूल्य",
    "Profit margin": "मुनाफ़ा मार्जिन",
    "Compared:": "तुलना:",
    "Item": "आइटम",
    "Sale": "बिक्री",
    "Cost": "लागत",
    "No sales this month. Add one on the left.": "इस महीने कोई बिक्री नहीं। बाईं ओर से पहली बिक्री जोड़ें।",

    // Loss
    "Expenses and costs that reduce your profit": "वे खर्च जो मुनाफ़े को घटाते हैं",
    "Loss this month": "इस महीने का नुकसान",
    "Net after expenses": "खर्च के बाद शुद्ध",
    "Net loss this month": "इस महीने शुद्ध नुकसान",
    "Net profit this month": "इस महीने शुद्ध मुनाफ़ा",
    "Biggest cost": "सबसे बड़ा खर्च",
    "No expenses yet": "अभी कोई खर्च नहीं",
    "Expense entries": "खर्च की एंट्रीज़",
    "Expense": "खर्च",
    "No expenses this month.": "इस महीने कोई खर्च नहीं।",

    // Investment
    "Money your shop puts into equipment and assets": "उपकरण और संपत्ति में दुकान का लगाया हुआ पैसा",
    "Invested this month": "इस महीने का निवेश",
    "Total invested": "कुल निवेश",
    "Largest asset type": "सबसे बड़ी संपत्ति-श्रेणी",
    "All time": "अब तक",
    "Asset": "संपत्ति",
    "Type": "प्रकार",
    "No investments this month.": "इस महीने कोई निवेश नहीं।",

    // Lend
    "Credit you give customers, and credit your suppliers give you": "ग्राहकों को दिया उधार, और सप्लायर से लिया उधार",
    "Lent this month": "इस महीने दिया उधार",
    "Customers owe": "ग्राहकों पर उधार",
    "Supplier credit": "सप्लायर का उधार",
    "Yet to be paid": "अभी देना बाकी है",
    "Overdue": "देर हो चुका",
    "Customer payments past due": "ग्राहकों के लेट भुगतान",
    "Customer credit": "ग्राहक उधार",
    "Supplier credit & loans": "सप्लायर का उधार और कर्ज़",
    "Customer": "ग्राहक",
    "Supplier": "सप्लायर",
    "Date": "तारीख",
    "Due": "देय",
    "Amount (₹)": "रकम (₹)",
    "Outstanding": "बकाया",
    "Status": "स्थिति",
    "Record repayment": "किश्त लिखें",
    "Settled": "चुकता",
    "Pending": "बाकी",
    "Customer owes me": "ग्राहक का मुझ पर उधार",
    "I owe supplier": "मुझे सप्लायर को देना है",
    "No records yet.": "अभी कोई रिकॉर्ड नहीं।",

    // Shared form fields & buttons
    "Item / description": "आइटम / विवरण",
    "Sale amount (₹)": "बिक्री रकम (₹)",
    "Cost price (₹)": "लागत मूल्य (₹)",
    "Category": "श्रेणी",
    "Groceries, Dairy…": "किराना, डेयरी…",
    "e.g. Electricity bill": "जैसे: बिजली का बिल",
    "Asset / description": "संपत्ति / विवरण",
    "e.g. Visi cooler": "जैसे: विज़ी कूलर",
    "Customer or supplier name": "ग्राहक या सप्लायर का नाम",
    "Name or firm": "नाम या फ़र्म",
    "Due date": "देय तारीख",
    "Note": "नोट",
    "Optional": "वैकल्पिक",
    "Save sale": "बिक्री सेव करें",
    "Save expense": "खर्च सेव करें",
    "Save investment": "निवेश सेव करें",
    "Save credit record": "उधार रिकॉर्ड सेव करें",
    "Record": "दर्ज करें",
    "Delete": "हटाएँ",
    "Save profile": "प्रोफ़ाइल सेव करें",
    "Rent": "किराया",
    "Salary": "वेतन",
    "Utilities": "बिजली-पानी",
    "Transport": "परिवहन",
    "Packaging": "पैकेजिंग",
    "Repairs": "मरम्मत",
    "Other": "अन्य",
    "Equipment": "उपकरण",
    "Furniture": "फर्नीचर",
    "Vehicle": "वाहन",
    "Stock / inventory": "स्टॉक / सामान",
    "Renovation": "नवीनीकरण",

    // Forms actions & toasts
    "Add sale": "बिक्री जोड़ें",
    "Add expense": "खर्च जोड़ें",
    "Add investment": "निवेश जोड़ें",
    "Add credit record": "उधार रिकॉर्ड जोड़ें",
    "Sale saved ✓": "बिक्री सेव हो गई ✓",
    "Expense saved ✓": "खर्च सेव हो गया ✓",
    "Investment saved ✓": "निवेश सेव हो गया ✓",
    "Credit record saved ✓": "उधार रिकॉर्ड सेव हो गया ✓",
    "Repayment recorded ✓": "किश्त दर्ज हो गई ✓",
    "Fully settled 🎉": "पूरा हिसाब बराबर 🎉",
    "Entry deleted": "एंट्री हटा दी गई",
    "Credit record deleted": "उधार रिकॉर्ड हटा दिया गया",
    "Sample data loaded": "नमूना डेटा लोड हो गया",
    "All records erased": "सभी रिकॉर्ड मिटा दिए गए",
    "Profile updated ✓": "प्रोफ़ाइल अपडेट हो गई ✓",
    "Enter an item and a valid sale amount.": "आइटम और सही बिक्री रकम लिखिए।",
    "Cost price is higher than the sale amount, so this sale is at a loss. Save anyway?":
      "लागत मूल्य बिक्री से ज़्यादा है — यह बिक्री नुकसान में है। फिर भी सेव करें?",
    "Enter an expense and a valid amount.": "खर्च और सही रकम लिखिए।",
    "Enter a description and a valid amount.": "विवरण और सही रकम लिखिए।",
    "Enter a customer or supplier name and a valid amount.": "ग्राहक या सप्लायर का नाम और सही रकम लिखिए।",
    "Enter a valid amount.": "सही रकम लिखिए।",
    "Name and shop name are required.": "नाम और दुकान का नाम ज़रूरी है।",
    "GST number looks incorrect (15 characters). Leave it blank if not registered.":
      "GST नंबर सही नहीं लग रहा (15 अक्षर)। रजिस्टर्ड न हों तो खाली छोड़ें।",
    "Could not update profile.": "प्रोफ़ाइल अपडेट नहीं हो सकी।",
    "Delete this entry?": "यह एंट्री हटाएँ?",
    "Delete this credit record?": "यह उधार रिकॉर्ड हटाएँ?",
    "Add sample data to your books?": "खाते में नमूना डेटा जोड़ें?",
    "Erase ALL records? This cannot be undone.": "पूरा डेटा मिटाएँ? यह वापस नहीं आएगा।",

    // Settings
    "Manage your shop profile and data": "अपनी दुकान की प्रोफ़ाइल और डेटा संभालिए",
    "Shop profile": "दुकान की प्रोफ़ाइल",
    "Owner name": "मालिक का नाम",
    "Sign-in email": "साइन-इन ईमेल",
    "Sign-in method": "साइन-इन का तरीका",
    "Email & password": "ईमेल और पासवर्ड",
    "Guest (test account)": "मेहमान (टेस्ट खाता)",
    "Demo mode: data is stored in this browser only.": "डेमो मोड: डेटा सिर्फ़ इस ब्राउज़र में रहता है।",
    "Data": "डेटा",
    "Load sample data": "नमूना डेटा लोड करें",
    "Adds 6 months of demo sales, expenses, investments and credit.": "6 महीने की डेमो बिक्री, खर्च, निवेश और उधार जोड़ता है।",
    "Export backup": "बैकअप एक्सपोर्ट करें",
    "Download all your records as a JSON file.": "सभी रिकॉर्ड JSON फ़ाइल में डाउनलोड करें।",
    "Load": "लोड करें",
    "Export": "एक्सपोर्ट",
    "Danger zone": "ख़तरे का क्षेत्र",
    "Erase all records": "सभी रिकॉर्ड मिटाएँ",
    "Deletes every sale, expense, investment and credit record.": "हर बिक्री, खर्च, निवेश और उधार रिकॉर्ड मिट जाएगा।",
    "Erase data": "डेटा मिटाएँ",
    "Legal:": "कानूनी:",

    // Voice input card
    "Voice input": "वॉइस इनपुट",
    "Tap the mic icon on any field to dictate. Say amounts in digits or words — “paanch sau” and “five hundred” both work.":
      "किसी भी फ़ील्ड पर माइक आइकन दबाकर बोलिए। रकम अंकों या शब्दों में — “पाँच सौ” और “500” दोनों चलते हैं।",
    "Dictation language": "डिक्टेशन भाषा",
    "Voice input isn’t supported by this browser — just type as usual. (It works in Chrome and Edge, including on Android.)":
      "इस ब्राउज़र में वॉइस इनपुट समर्थित नहीं है — बस टाइप करिए। (Chrome और Edge — एंड्रॉयड वाले — में काम करता है।)",

    // Website language card (new)
    "Website language": "वेबसाइट की भाषा",
    "Switch the language of the whole website — landing page, dashboard, everything. Your choice is remembered on this device.":
      "पूरी वेबसाइट की भाषा बदलिए — लैंडिंग पेज, डैशबोर्ड, सब कुछ। आपकी पसंद इसी डिवाइस पर याद रहेगी।",
    "Language": "भाषा",

    // Guest banner
    "Test mode.": "टेस्ट मोड।",
    "You are using a guest account with sample shop data. Use Settings → Erase all records to start clean.":
      "आप मेहमान खाते में हैं, नमूना डेटा के साथ। साफ़ शुरुआत के लिए Settings → Erase all records इस्तेमाल करें।",
    "Create real account": "असली खाता बनाएँ",

    // Voice toasts
    "Did not catch anything — try again.": "कुछ सुनाई नहीं दिया — फिर कोशिश करें।",
    "Microphone is blocked — allow mic access in your browser settings to use voice entry.":
      "माइक बंद है — वॉइस इनपुट के लिए ब्राउज़र सेटिंग में माइक की अनुमति दीजिए।",
    "Voice input failed — try again or type it in.": "वॉइस इनपुट नहीं हो पाया — फिर कोशिश करें या टाइप करें।",
    "Voice input set to English (India)": "वॉइस इनपुट: English (India)",

    // Accessibility / misc
    "Main menu": "मुख्य मेनू",
    "Choose month": "महीना चुनें",
    "Last 6 months": "पिछले 6 महीने",
    "Repayment amount": "किश्त की रकम",
    "KAAMSETU logo — bridging work & opportunity": "KAAMSETU लोगो — काम और अवसर के बीच सेतु",
    "KAAMSETU logo": "KAAMSETU लोगो",

    // Quick actions & Overview evolution
    "+ Add sale": "+ बिक्री जोड़ें",
    "+ Add expense": "+ खर्च जोड़ें",
    "+ Add credit": "+ उधार जोड़ें",
    "+ Make bill": "+ बिल बनाएँ",
    "Daily pulse · last 14 days": "दैनिक झलक · पिछले 14 दिन",
    "Plain-language advice": "सरल भाषा में सलाह",
    "Fresh month ready": "नया महीना तैयार",
    "Log your first sale or expense today to unlock profit margins and expense advice.": "मुनाफ़ा मार्जिन और खर्च की सलाह पाने के लिए आज की पहली बिक्री या खर्च दर्ज करें।",
    "Thin gross margin": "कम सकल मार्जिन",
    "Open Lend to send a polite WhatsApp reminder and recover pending credit faster.": "बकाया उधार जल्दी वसूलने के लिए उधार पेज से व्हाट्सऐप रिमाइंडर भेजें।",
    "Log sales to see bestsellers.": "सबसे ज़्यादा बिकने वाले सामान देखने के लिए बिक्री दर्ज करें।",

    // Search, filter, edit, CSV, WhatsApp, GST bills & backup restore
    "All categories": "सभी श्रेणियाँ",
    "↓ CSV": "↓ CSV",
    "Edit": "संपादित करें",
    "Edit sale": "बिक्री संपादित करें",
    "Edit expense": "खर्च संपादित करें",
    "Edit investment": "निवेश संपादित करें",
    "Edit credit record": "उधार रिकॉर्ड संपादित करें",
    "Cancel": "रद्द करें",
    "Save changes": "बदलाव सेव करें",
    "Changes saved ✓": "बदलाव सेव हो गए ✓",
    "WhatsApp": "व्हाट्सऐप",
    "Share on WhatsApp": "व्हाट्सऐप पर भेजें",
    "No matching sales found.": "मेल खाने वाली बिक्री नहीं मिली।",
    "No matching expenses found.": "मेल खाने वाला खर्च नहीं मिला।",
    "No matching investments found.": "मेल खाने वाला निवेश नहीं मिला।",
    "TAX INVOICE": "टैक्स इनवॉइस",
    "0% (No GST)": "0% (बिना GST)",
    "GST %": "GST %",
    "Data & Reports": "डेटा और रिपोर्ट",
    "Export backup (JSON)": "बैकअप एक्सपोर्ट (JSON)",
    "Restore backup (JSON)": "बैकअप रीस्टोर (JSON)",
    "Import a previously exported backup and safely merge new entries.": "पहले से सेव किया बैकअप लाएँ और नई एंट्री सुरक्षित तरीके से जोड़ें।",
    "Restore": "रीस्टोर",
    "Export CSV reports": "CSV रिपोर्ट डाउनलोड करें",
    "Open directly in Excel or share with your accountant.": "सीधे Excel में खोलें या अपने मुनीम को भेजें।",
    "Sales": "बिक्री",
    "Expenses": "खर्च",
    "Credit": "उधार",
    "Backup downloaded ✓": "बैकअप डाउनलोड हो गया ✓",
    "Sales CSV exported ✓": "बिक्री CSV डाउनलोड हो गई ✓",
    "Expenses CSV exported ✓": "खर्च CSV डाउनलोड हो गई ✓",
    "Investments CSV exported ✓": "निवेश CSV डाउनलोड हो गई ✓",
    "Credit CSV exported ✓": "उधार CSV डाउनलोड हो गई ✓",
    "Stored in this browser": "इस ब्राउज़र में सुरक्षित",
    "Cloud sync on": "क्लाउड सिंक चालू",

    // New menu options: Stock, Parties, Reports & mobile More
    "Stock": "स्टॉक",
    "Parties": "पार्टी",
    "Reports": "रिपोर्ट",
    "More": "और देखें",
    "Track shop inventory, buy/sell prices, and low-stock alerts": "दुकान का स्टॉक, खरीद/बिक्री दाम और कम स्टॉक अलर्ट संभालें",
    "Total items": "कुल आइटम",
    "Stock value": "स्टॉक का मूल्य",
    "At purchase cost": "खरीद लागत पर",
    "Est. profit": "अनुमानित मुनाफ़ा",
    "Low stock": "कम स्टॉक",
    "Items at or below alert level": "अलर्ट स्तर पर या नीचे",
    "Add stock item": "स्टॉक आइटम जोड़ें",
    "Item name": "आइटम का नाम",
    "Unit": "इकाई",
    "Opening qty": "शुरुआती मात्रा",
    "Low-stock alert": "कम स्टॉक अलर्ट",
    "Buy price (₹)": "खरीद मूल्य (₹)",
    "Sell price (₹)": "बिक्री मूल्य (₹)",
    "Save stock item": "स्टॉक आइटम सेव करें",
    "Edit stock item": "स्टॉक आइटम संपादित करें",
    "Inventory list": "स्टॉक सूची",
    "Low stock only": "सिर्फ़ कम स्टॉक",
    "Showing low stock": "कम स्टॉक दिख रहा है",
    "Out of stock": "ख़त्म",
    "In stock": "उपलब्ध",
    "Stock item saved ✓": "स्टॉक आइटम सेव हो गया ✓",
    "Stock item deleted": "स्टॉक आइटम हटा दिया गया",
    "Stock CSV exported ✓": "स्टॉक CSV डाउनलोड हो गई ✓",
    "Parties CSV exported ✓": "पार्टी CSV डाउनलोड हो गई ✓",
    "Every customer and supplier auto-organized from your bills & credit": "बिल और उधार से अपने आप बनी ग्राहक व सप्लायर सूची",
    "Total parties": "कुल पार्टी",
    "To receive": "लेना बाकी",
    "To pay": "देना बाकी",
    "Overdue parties": "लेट भुगतान वाली पार्टी",
    "Party directory": "पार्टी डायरेक्टरी",
    "All": "सभी",
    "Customers": "ग्राहक",
    "Suppliers": "सप्लायर",
    "Both": "दोनों",
    "Profit & Loss Statement": "लाभ-हानि विवरण",
    "GST / Tax Summary": "GST / टैक्स सारांश",
    "Credit Snapshot": "उधार झलक",
    "Print / PDF": "प्रिंट / PDF",
    "Download accountant exports": "अकाउंटेंट के लिए CSV डाउनलोड",

    // Advanced features: Galla, Profit Goal, UPI & Credit Aging
    "Today’s Galla · Day Book": "आज का गल्ला · रोज़नामचा",
    "Net cash flow today": "आज की शुद्ध नकदी",
    "Monthly profit goal": "मासिक मुनाफ़ा लक्ष्य",
    "Edit goal": "लक्ष्य बदलें",
    "Set goal": "लक्ष्य तय करें",
    "Goal achieved this month! Great work.": "इस महीने का लक्ष्य पूरा! शानदार काम।",
    "Set a monthly profit target in Settings to track your pace every day.": "हर दिन अपनी रफ़्तार देखने के लिए Settings में मासिक मुनाफ़ा लक्ष्य तय करें।",
    "UPI & Monthly Profit Goal": "UPI और मासिक मुनाफ़ा लक्ष्य",
    "Monthly profit target (₹)": "मासिक मुनाफ़ा लक्ष्य (₹)",
    "Save preferences": "सेटिंग्स सेव करें",
    "Preferences saved ✓": "सेटिंग्स सेव हो गईं ✓",
    "Pay via UPI": "UPI से भुगतान करें",
    "Credit Aging": "उधार अवधि (Aging)",
    "0–30 days": "0–30 दिन",
    "31–60 days": "31–60 दिन",
    "60+ days": "60+ दिन",

    // Smart Bill / Stock Scanner
    "Scan Bill": "बिल स्कैन करें",
    "Smart Bill Scanner": "स्मार्ट बिल स्कैनर",
    "Snap a bill or slip photo — AI extracts items so you can review & save to Stock": "बिल या पर्ची की फोटो खींचें — AI सामान निकालेगा, जाँच कर स्टॉक में सेव करें",
    "Open Stock": "स्टॉक खोलें",
    "Upload bill, receipt or handwritten slip": "बिल, रसीद या हाथ से लिखी पर्ची अपलोड करें",
    "Take a clear photo using your phone camera or pick an image from your gallery. AI reads item name, quantity, and price automatically.": "फोन के कैमरे से साफ फोटो खींचें या गैलरी से चुनें। AI नाम, मात्रा और कीमत अपने आप पढ़ लेगा।",
    "Take Photo": "फोटो खींचें",
    "Choose from Gallery": "गैलरी से चुनें",
    "Change Photo": "फोटो बदलें",
    "Try sample scan": "सैंपल स्कैन आज़माएँ",
    "Scan with AI": "AI से स्कैन करें",
    "Scanning…": "स्कैन हो रहा है…",
    "Clear": "हटाएँ",
    "Analyzing image with Gemini Vision…": "Gemini Vision से फोटो जाँची जा रही है…",
    "Extracting item names, quantities, and prices into an editable table.": "सामान का नाम, मात्रा और कीमत एडिटेबल टेबल में निकाले जा रहे हैं।",
    "Review extracted items": "निकाले गए सामान की जाँच करें",
    "Nothing is saved yet. Edit any name, quantity, or price, delete wrong lines, or add missing rows.": "अभी कुछ भी सेव नहीं हुआ है। नाम, मात्रा या कीमत सुधारें, गलत लाइन हटाएँ या नया सामान जोड़ें।",
    "Quantity": "मात्रा",
    "Price (₹)": "कीमत (₹)",
    "+ Add row": "+ नई लाइन",
    "+ Add row manually": "+ खुद से सामान जोड़ें",
    "Estimated bill total:": "अनुमानित बिल कुल:",
    "Save to Database": "डेटाबेस में सेव करें",
    "Saving…": "सेव हो रहा है…",
    "Saved successfully ✓": "सफलतापूर्वक सेव हो गया ✓",
    "Gemini API key required": "Gemini API कुंजी आवश्यक है",
    "Scan failed": "स्कैन विफल हुआ",
    "Stock updated ✓": "स्टॉक अपडेट हो गया ✓",
    "Extracted rows will appear here for review before saving to your stock.": "स्टॉक में सेव करने से पहले निकाले गए सामान यहाँ दिखेंगे।",
    "Extracted rows will appear here for review before saving.": "सेव करने से पहले निकाले गए सामान यहाँ दिखेंगे।",
    "Snap a bill or slip photo — AI extracts items so you can review & save to any section": "बिल या पर्ची की फोटो खींचें — AI सामान निकालेगा, जाँच कर किसी भी सेक्शन में सेव करें",
    "Save to:": "इसमें सेव करें:",
    "Save to Stock": "स्टॉक में सेव करें",
    "Save to Profit": "मुनाफ़े में सेव करें",
    "Save to Loss": "नुकसान में सेव करें",
    "Save to Investment": "निवेश में सेव करें",
    "Save to Lend": "उधार में सेव करें",
    "Save to Bill": "बिल में सेव करें",
    "Open Profit": "मुनाफ़ा खोलें",
    "Open Loss": "नुकसान खोलें",
    "Open Investment": "निवेश खोलें",
    "Open Lend": "उधार खोलें",
    "Open Bill": "बिल खोलें",
    "Saved to Profit ✓": "मुनाफ़े में सेव हो गया ✓",
    "Saved to Loss ✓": "नुकसान में सेव हो गया ✓",
    "Saved to Investment ✓": "निवेश में सेव हो गया ✓",
    "Saved to Lend ✓": "उधार में सेव हो गया ✓",
    "Bill created ✓": "बिल बन गया ✓",

    // Shop App Builder
    "Shop Builder": "शॉप बिल्डर",
    "Upload shop photos, choose Selling or Service type, pick your UI color — instantly get a live app": "दुकान की फोटो डालें, सेलिंग या सर्विस चुनें और मनपसंद रंग चुनें — तुरंत लाइव ऐप बन जाएगा",
    "Kirana demo": "किराना डेमो",
    "Salon demo": "सैलून डेमो",
    "1. Shop details & photos": "1. दुकान की जानकारी और फोटो",
    "Shop photos": "दुकान की फोटो",
    "+ Add photo": "+ फोटो जोड़ें",
    "Tagline / short intro": "टैगलाइन / छोटा परिचय",
    "Opening hours": "खुलने का समय",
    "Offer banner": "ऑफ़र बैनर",
    "2. What type of business?": "2. आपकी दुकान किस तरह की है?",
    "Selling Store": "सामान बेचने की दुकान",
    "Add products with icons, prices & WhatsApp cart ordering": "आइकन और दाम के साथ सामान जोड़ें और व्हाट्सऐप ऑर्डर पाएँ",
    "Service Shop": "सर्विस वाली दुकान",
    "Salon, parlour, repair — list features, services & booking": "सैलून, पार्लर, रिपेयर — फीचर्स, सेवाएँ और बुकिंग दिखाएँ",
    "3. Add products / items": "3. सामान जोड़ें",
    "3. Add services": "3. सेवाएँ जोड़ें",
    "Service name": "सेवा का नाम",
    "+ Add service": "+ सेवा जोड़ें",
    "+ Add product": "+ सामान जोड़ें",
    "4. Choose UI style & color": "4. UI स्टाइल और रंग चुनें",
    "Color theme": "रंग थीम",
    "UI style": "UI स्टाइल",
    "Live App Preview": "लाइव ऐप प्रिव्यू",
    "Desktop": "डेस्कटॉप",
    "Download App (HTML)": "ऐप डाउनलोड करें (HTML)",
    "Download index.html": "index.html डाउनलोड करें",
    "Copy HTML": "HTML कॉपी करें",
    "HTML copied ✓": "HTML कॉपी हो गया ✓",
    "index.html downloaded — ready to deploy ✓": "index.html डाउनलोड हो गया — डिप्लॉय के लिए तैयार ✓",
    "Open full screen": "पूरी स्क्रीन में खोलें",
    "Live App": "लाइव ऐप",
    "Shop Poster": "शॉप पोस्टर",
    "Make your shop’s poster": "अपनी दुकान का पोस्टर बनाएँ",
    "Square Post": "स्क्वायर पोस्ट",
    "Choose site / format": "साइट / साइज चुनें",
    "Instagram Post": "इंस्टाग्राम पोस्ट",
    "Instagram Reel": "इंस्टाग्राम रील",
    "WhatsApp Status": "व्हाट्सऐप स्टेटस",
    "YouTube Thumbnail": "यूट्यूब थंबनेल",
    "YouTube Banner": "यूट्यूब बैनर",
    "Facebook Post": "फेसबुक पोस्ट",
    "Web Banner": "वेब बैनर",
    "A4 Flyer (Print)": "A4 फ़्लायर (प्रिंट)",
    "Banner": "बैनर",
    "Bold Gradient": "बोल्ड ग्रेडिएंट",
    "Clean Printable": "साफ़ प्रिंट पोस्टर",
    "Download Poster (PNG)": "पोस्टर डाउनलोड करें (PNG)",
    "Share Poster": "पोस्टर शेयर करें",
    "Poster PNG downloaded ✓": "पोस्टर PNG डाउनलोड हो गया ✓",
    "Product added ✓": "सामान जुड़ गया ✓",
    "Service added ✓": "सेवा जुड़ गई ✓",
    "App HTML downloaded ✓": "ऐप HTML डाउनलोड हो गया ✓",

    // Custom Website & Poster WhatsApp request
    "Website & Poster": "वेबसाइट और पोस्टर",
    "Fill how you want your website & poster — submit to send directly on WhatsApp": "बताएँ आपको कैसी वेबसाइट और पोस्टर चाहिए — सबमिट करते ही मैसेज व्हाट्सऐप पर जाएगा",
    "Clear form": "फ़ॉर्म साफ़ करें",
    "1. What do you want us to build?": "1. आप क्या बनवाना चाहते हैं?",
    "Website + Poster": "वेबसाइट + पोस्टर",
    "Both built for your shop": "आपकी दुकान के लिए दोनों",
    "Website Only": "सिर्फ़ वेबसाइट",
    "Online shop or booking page": "ऑनलाइन दुकान या बुकिंग पेज",
    "Poster Only": "सिर्फ़ पोस्टर",
    "Social media or print poster": "सोशल मीडिया या प्रिंट पोस्टर",
    "2. Shop details": "2. दुकान की जानकारी",
    "3. Business type & style": "3. बिज़नेस का प्रकार और स्टाइल",
    "Preferred color theme": "पसंदीदा रंग थीम",
    "Choose poster site / size": "पोस्टर की साइट / साइज चुनें",
    "4. Tell us how you want it": "4. बताएँ आपको कैसा चाहिए",
    "Submit & Send on WhatsApp": "सबमिट करें और व्हाट्सऐप पर भेजें",
    "WhatsApp message preview": "व्हाट्सऐप मैसेज प्रिव्यू",
    "Copy message": "मैसेज कॉपी करें",
    "Request message copied ✓": "मैसेज कॉपी हो गया ✓",
    "Opening WhatsApp with your request ✓": "आपका ऑर्डर लेकर व्हाट्सऐप खुल रहा है ✓",
    "Submit Request": "अनुरोध सबमिट करें",
    "Submitting…": "सबमिट हो रहा है…",
    "Submitted ✓": "सबमिट हो गया ✓",
    "Request submitted ✓": "अनुरोध सबमिट हो गया ✓",
    "My Requests": "मेरे अनुरोध",
    "Admin Panel": "एडमिन पैनल",
    "Shopkeeper Requests": "दुकानदारों के अनुरोध",
    "Total requests": "कुल अनुरोध",
    "In Progress": "चालू है",
    "Completed": "पूरा हुआ",
    "Delivered": "डिलीवर हुआ",
    "Done / Delivered": "पूरा / डिलीवर",
    "Save update": "अपडेट सेव करें",
    "Request updated ✓": "अनुरोध अपडेट हो गया ✓",
    "Request deleted": "अनुरोध हटाया गया",
    "Open Delivered Link": "तैयार लिंक खोलें",
    "Fill how you want your website & poster — submit and our team will build it for you": "बताएँ आपको कैसी वेबसाइट और पोस्टर चाहिए — सबमिट करें और हमारी टीम उसे तैयार करेगी",
    "All Requests": "सभी अनुरोध",
    "Pending Orders": "पेंडिंग ऑर्डर",
    "Completed Orders": "पूरे हुए ऑर्डर",
    "Shopkeepers": "दुकानदार",
    "Shopkeeper Directory": "दुकानदार सूची",
    "Active Queue": "चालू कतार",
    "Completed Archive": "पूरे हुए रिकॉर्ड",
    "Administrator": "एडमिनिस्ट्रेटर",
    "Admin account": "एडमिन खाता",
    "Manage your admin account and language": "अपना एडमिन खाता और भाषा संभालें",
    "Role": "भूमिका",
    "Requests": "अनुरोध",
    "Done": "पूरा",
    "Shops": "दुकानें"
  };

  /* ---------- regex rules for interpolated strings ---------- */
  const PFX = { Profit: "मुनाफ़ा", Loss: "नुकसान", Investment: "निवेश", Lend: "उधार", Overview: "सारांश", Settings: "सेटिंग्स", Bill: "बिल", Stock: "स्टॉक", "Scan Bill": "बिल स्कैन करें", "Shop Builder": "शॉप बिल्डर", "Website & Poster": "वेबसाइट और पोस्टर", "Admin Panel": "एडमिन पैनल", "Pending Orders": "पेंडिंग ऑर्डर", "Completed Orders": "पूरे हुए ऑर्डर", Shopkeepers: "दुकानदार", Parties: "पार्टी", Reports: "रिपोर्ट" };
  const RULES = [
    [/^([▲▼] \d+%) vs (.+)$/, "$1 बनाम $2"],
    [/^Same as (.+)$/, "$1 जैसा ही"],
    [/^New vs (.+)$/, "$1 में नया"],
    [/^Compared with (.+)$/, "$1 की तुलना में"],
    [/^(\d+) sales$/, "$1 बिक्री"],
    [/^(\d+) records$/, "$1 रिकॉर्ड"],
    [/^(\d+) of (\d+) records$/, "$2 में से $1 रिकॉर्ड"],
    [/^(\d+) total$/, "कुल $1"],
    [/^(\d+) overdue$/, "$1 बकाया लेट"],
    [/^Top items · (.+)$/, "टॉप आइटम · $1"],
    [/^Net profit of (.+) \((\d+)% of sales\)$/, "शुद्ध मुनाफ़ा $1 (बिक्री का $2%)"],
    [/^Net loss of (.+) this month$/, "इस महीने शुद्ध नुकसान $1"],
    [/^Expenses jumped (\d+)% vs (.+)$/, "$2 की तुलना में खर्च $1% बढ़ा"],
    [/^Expenses down (\d+)% vs (.+)$/, "$2 की तुलना में खर्च $1% घटा"],
    [/^(.+) is (\d+)% of all expenses$/, "कुल खर्च का $2% हिस्सा $1 है"],
    [/^(\d+) overdue customer payments? \((.+)\)$/, "$1 ग्राहक भुगतान लेट ($2)"],
    [/^(.+) pending with customers$/, "ग्राहकों पर $1 बकाया"],
    [/^Your biggest cost this month is (.+) at (.+)\.$/, "इस महीने का सबसे बड़ा खर्च $1 ($2) है।"],
    [/^Estimated profit: (.+) \((\d+)% margin\)$/, "अनुमानित मुनाफ़ा: $1 ($2% मार्जिन)"],
    [/^Loss on this sale: −(.+) \((-?\d+)% margin\)$/, "इस बिक्री पर नुकसान: −$1 ($2% मार्जिन)"],
    [/^(View|Hide) (\d+) payments?$/, (m, v, n) => `${n} भुगतान ${v === 'Hide' ? 'छिपाएँ' : 'देखें'}`],
    [/^(.+) past due$/, "$1 समय से लेट"],
    [/^Backup restored · (\d+) new record\(s\) added$/, "बैकअप रीस्टोर · $1 नए रिकॉर्ड जुड़े"],
    [/^Delete bill (.+) and its sale entry\?$/, "बिल $1 और उसकी बिक्री एंट्री हटाएँ?"],
    [/^Thank you for your business! · (.+)$/, "आपके कारोबार के लिए धन्यवाद! · $1"],
    [/^Bill sync failed — bill saved on this device\. /, "बिल सिंक नहीं हुआ — बिल इस डिवाइस पर सेव है। "],
    [/^(\d+) assets? bought$/, "$1 संपत्तियाँ खरीदीं"],
    [/^(\d+) assets in total$/, "कुल $1 संपत्तियाँ"],
    [/^Sales (.+) minus cost price$/, "बिक्री $1, लागत घटाकर"],
    [/^Expenses this month · net (.+)$/, "इस महीने का खर्च · शुद्ध $1"],
    [/^Credit given · (.+) collected$/, "दिया गया उधार · $1 वसूला"],
    [/^(.+) collected this month$/, "$1 इस महीने वसूला गया"],
    [/^Where the money went · (.+)$/, "पैसा कहाँ गया · $1"],
    [/^Assets bought in (.+)$/, "$1 में खरीदी संपत्तियाँ"],
    [/^Sales in (.+)$/, "$1 की बिक्री"],
    [/^(Profit|Loss|Investment|Lend) · /, (m, p1) => (PFX[p1] || p1) + " · "],
    [/^Electricity is up (\d+)% this month$/, "इस महीने बिजली $1% बढ़ी"],
    [/^Amount is more than the outstanding (.+)\.$/, "रकम बकाया $1 से ज़्यादा है।"],
    [/^Cloud sync failed: (.+)$/, "क्लाउड सिंक विफल: $1"],
    [/^Could not reach the cloud — working from this browser for now\. (.+)$/, "क्लाउड से कनेक्ट नहीं हो पाया — अभी इस ब्राउज़र में काम चल रहा है। $1"],
    [/^Heard “(.*)” — could not turn that into a number\. Say digits, e\.g\. “five hundred”\.$/, "“$1” सुना — इसे रकम नहीं बना सके। अंक बोलिए, जैसे “पाँच सौ”।"]
  ];

  // DOM text nodes are always edge-trimmed by these two greedy \s* groups,
  // so dictionary keys are stored without edge whitespace. Interior spaces matter.
  function translateText(s) {
    if (s == null) return s;
    const m = String(s).match(/^(\s*)([\s\S]*?)(\s*)$/);
    const lead = m[1], core = m[2], trail = m[3];
    if (!core) return s;
    if (Object.prototype.hasOwnProperty.call(HI, core)) return lead + HI[core] + trail;
    for (const [re, sub] of RULES) {
      if (re.test(core)) {
        return lead + (typeof sub === 'function' ? core.replace(re, sub) : core.replace(re, sub)) + trail;
      }
    }
    return s;
  }

  const LANG_KEY = 'ks:lang';

  /* ---------- Node: export pure helpers only ---------- */
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { translateText, HI, RULES, LANG_KEY };
  }

  /* ---------- Browser ---------- */
  const currentLang = () => {
    try { return localStorage.getItem(LANG_KEY) || 'en'; } catch (e) { return 'en'; }
  };
  const setLang = lang => {
    try { localStorage.setItem(LANG_KEY, lang === 'hi' ? 'hi' : 'en'); } catch (e) { /* private mode */ }
  };
  const isHindi = () => currentLang() === 'hi';

  let applying = false;
  function apply(root) {
    if (!isHindi() || applying) return;
    applying = true;
    try {
      document.documentElement.lang = 'hi';
      root = root || document.body || document.documentElement;
      // 1) text nodes
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
          const p = node.parentNode;
          if (!p) return NodeFilter.FILTER_REJECT;
          const tag = p.nodeName;
          if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT') return NodeFilter.FILTER_REJECT;
          if (p.closest && p.closest('[data-i18n-skip]')) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        }
      });
      const nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      for (const n of nodes) {
        const t = translateText(n.nodeValue);
        if (t !== n.nodeValue) n.nodeValue = t;
      }
      // 2) translatable attributes
      const els = root.querySelectorAll ? root.querySelectorAll('[placeholder],[aria-label],[title],[alt]') : [];
      els.forEach(el => {
        if (el.closest && el.closest('[data-i18n-skip]')) return;
        for (const attr of ['placeholder', 'aria-label', 'title', 'alt']) {
          const v = el.getAttribute(attr);
          if (!v) continue;
          const t = translateText(v);
          if (t !== v) el.setAttribute(attr, t);
        }
      });
      // 3) document title
      const tEl = document.querySelector('title');
      if (tEl) {
        const t = translateText(tEl.textContent);
        if (t !== tEl.textContent) tEl.textContent = t;
      }
    } finally {
      applying = false;
    }
  }

  if (isHindi()) {
    const start = () => {
      apply();
      // Keep JS-rendered content in the chosen language after every re-render.
      let pending = false;
      const schedule = () => {
        if (pending) return;
        pending = true;
        setTimeout(() => { pending = false; apply(); }, 30);
      };
      new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
  } else {
    document.documentElement.lang = 'en';
  }

  return { translateText, apply, currentLang, setLang, isHindi, HI, LANG_KEY };
});
