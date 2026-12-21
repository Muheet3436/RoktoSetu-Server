// Curated, general-information fallback used only when the AI provider is not
// configured or is temporarily unavailable. These are standard public blood
// donation guidance points, not personalised medical advice.
const FAQ = [
  {
    keys: ["eligib", "eligible", "can i donate", "who can donate", "age", "weight", "medical condition", "qualify", "যোগ্য", "কত বয়স", "ওজন", "রক্ত দিতে পার"],
    text: "General donor eligibility (final decision is always made by the blood bank's medical staff):\n• Usually healthy adults roughly aged 18–60 (some centres accept regular donors up to 65).\n• A minimum body weight of about 50 kg.\n• Haemoglobin, blood pressure, pulse and temperature within the centre's accepted range.\n• No active fever or infection, and not pregnant or breastfeeding.\n• Recent surgery, tattoo/piercing, certain travel or medicines may require a waiting period.\nTell the screening staff about all medicines and health conditions so they can assess you safely.",
    textBn: "সাধারণ ডোনার যোগ্যতা (চূড়ান্ত সিদ্ধান্ত সবসময় ব্লাড ব্যাংকের মেডিকেল টিম নেয়):\n• সাধারণত সুস্থ প্রাপ্তবয়স্কদের বয়স প্রায় ১৮–৬০ বছর (কিছু কেন্দ্র নিয়মিত ডোনারদের ৬৫ বছর পর্যন্ত নেয়)।\n• শরীরের ওজন অন্তত প্রায় ৫০ কেজি।\n• হিমোগ্লোবিন, রক্তচাপ, পালস ও তাপমাত্রা কেন্দ্রের স্বাভাবিক সীমার মধ্যে।\n• জ্বর বা সংক্রমণ নেই, এবং গর্ভবতী বা breastfeeding অবস্থায় নন।\n• সাম্প্রতিক সার্জারি, ট্যাটু/পিয়ার্সিং, নির্দিষ্ট ভ্রমণ বা ওষুধের কারণে অপেক্ষার সময় লাগতে পারে।\nআপনার সব ওষুধ ও স্বাস্থ্য অবস্থা স্ক্রিনিং টিমকে জানান, যাতে তারা নিরাপদে সিদ্ধান্ত নিতে পারে।",
  },
  {
    keys: ["prepar", "before donat", "eat", "food", "drink", "sleep", "alcohol", "ready", "প্রস্তুতি", "খাওয়ার", "খাওয়া", "ঘুম", "পানি"],
    text: "Before donating:\n• Get a good night's sleep and eat a normal, iron-rich meal a few hours beforehand (avoid very fatty meals).\n• Drink plenty of water so you are well hydrated.\n• Avoid alcohol before donating.\n• Bring a valid photo ID and a list of any medicines you take.\n• If you feel unwell or have a fever on the day, postpone your donation.",
    textBn: "রক্ত দেওয়ার আগে:\n• ভালো করে ঘুমান এবং কয়েক ঘণ্টা আগে স্বাভাবিক, আয়রনসমৃদ্ধ খাবার খান (অতিরিক্ত চর্বিযুক্ত খাবার এড়িয়ে চলুন)।\n• প্রচুর পানি পান করুন, যাতে শরীর হাইড্রেটেড থাকে।\n• রক্ত দেওয়ার আগে অ্যালকোহল এড়িয়ে চলুন।\n• বৈধ ছবিসহ পরিচয়পত্র এবং আপনার ওষুধের তালিকা সঙ্গে নিন।\n• অসুস্থ বোধ করলে বা জ্বর থাকলে সেদিন রক্ত দেওয়া স্থগিত করুন।",
  },
  {
    keys: ["process", "during", "how is", "what happens", "how long", "screening", "needle", "amount", "প্রক্রিয়া", "কীভাবে", "কত সময়", "স্ক্রিনিং"],
    text: "During donation:\n1. Registration and ID check.\n2. Confidential health questionnaire and a mini check (haemoglobin, blood pressure, pulse, temperature).\n3. A small finger-prick test is common to check haemoglobin.\n4. The donation itself usually takes about 8–12 minutes and collects roughly one unit (about 350–450 ml), depending on the centre.\n5. You then rest for 10–15 minutes with a snack and drink before leaving.",
    textBn: "রক্ত দেওয়ার সময়:\n১. রেজিস্ট্রেশন ও পরিচয়পত্র যাচাই।\n২. গোপনীয় স্বাস্থ্য প্রশ্নপত্র এবং ছোট পরীক্ষা (হিমোগ্লোবিন, রক্তচাপ, পালস, তাপমাত্রা)।\n৩. হিমোগ্লোবিন দেখার জন্য সাধারণত আঙুলে ছোট পরীক্ষা করা হয়।\n৪. রক্ত দেওয়ার সময় সাধারণত ৮–১২ মিনিট লাগে এবং কেন্দ্র অনুযায়ী প্রায় এক ইউনিট (৩৫০–৪৫০ মিলি) রক্ত নেওয়া হয়।\n৫. এরপর ১০–১৫ মিনিট বিশ্রাম নিন, হালকা খাবার ও পানীয় গ্রহণ করে বাড়ি ফিরুন।",
  },
  {
    keys: ["after", "aftercare", "recover", "rest", "bandage", "dizzy", "next day", "care", "পরে", "বিশ্রাম", "ব্যান্ডেজ", "মাথা ঘোরা"],
    text: "After donating:\n• Keep the bandage on for a few hours and keep the spot clean.\n• Drink extra fluids and eat a snack; avoid alcohol for the rest of the day.\n• Avoid heavy lifting, strenuous exercise or driving if you feel light-headed for about 24 hours.\n• Eat iron-rich foods (e.g. leafy greens, lentils, lean meat) to help replenish iron.\n• If you feel dizzy, sit or lie down and raise your legs; if bleeding or feeling unwell persists, contact the blood bank or a healthcare professional.",
    textBn: "রক্ত দেওয়ার পরে:\n• কয়েক ঘণ্টা ব্যান্ডেজ রাখুন এবং স্থানটি পরিষ্কার রাখুন।\n• অতিরিক্ত পানি ও হালকা খাবার গ্রহণ করুন; বাকি দিন অ্যালকোহল এড়িয়ে চলুন।\n• মাথা ঘোরা লাগলে প্রায় ২৪ ঘণ্টা ভারী কাজ, কঠিন ব্যায়াম বা গাড়ি চালানো এড়িয়ে চলুন।\n• আয়রনসমৃদ্ধ খাবার (যেমন শাক, ডাল, চর্বিহীন মাংস) খান।\n• মাথা ঘুরলে বসুন বা শুয়ে পা উঁচু করুন; রক্তপাত বা অসুস্থতা চলতে থাকলে ব্লাড ব্যাংক বা চিকিৎসকের সাথে যোগাযোগ করুন।",
  },
  {
    keys: ["how often", "interval", "again", "frequency", "কতদিন", "কতবার", "বিরতি"],
    text: "Donation frequency depends on local blood-bank rules and your health. Many centres require a minimum gap (commonly around 3 months) between whole-blood donations. Follow the guidance of your local blood bank and have your haemoglobin checked before donating again.",
    textBn: "রক্ত দেওয়ার ব্যবধান স্থানীয় ব্লাড ব্যাংকের নিয়ম ও আপনার স্বাস্থ্যের উপর নির্ভর করে। অনেক কেন্দ্রে পুরো রক্ত দেওয়ার মধ্যে অন্তত প্রায় ৩ মাসের বিরতি রাখতে বলা হয়। স্থানীয় ব্লাড ব্যাংকের পরামর্শ অনুসরণ করুন এবং আবার রক্ত দেওয়ার আগে হিমোগ্লোবিন পরীক্ষা করান।",
  },
  {
    keys: ["blood group", "universal", "o-", "ab+", "type", "compatib", "রক্তের গ্রুপ", "ব্লাড গ্রুপ", "সর্বজনীন"],
    text: "All eight blood groups (A+, A−, B+, B−, AB+, AB−, O+, O−) are needed. O− red cells are often called the universal red-cell donor type because they can be given to more patients in emergencies, but every blood group helps patients and hospitals. Your blood bank matches donors and patients safely.",
    textBn: "আটটি রক্তের গ্রুপই (A+, A−, B+, B−, AB+, AB−, O+, O−) প্রয়োজন। O− লোহিত কণিকাকে অনেক সময় সর্বজনীন ডোনার গ্রুপ বলা হয়, কারণ জরুরি অবস্থায় এটি বেশি রোগীকে দেওয়া যায়। তবে প্রতিটি রক্তের গ্রুপই রোগী ও হাসপাতালের জন্য গুরুত্বপূর্ণ। ব্লাড ব্যাংক নিরাপদে ডোনার ও রোগীর মিল করে।",
  },
  {
    keys: ["covid", "medic", "medicine", "antibiotic", "tattoo", "piercing", "surgery", "ওষুধ", "অ্যান্টিবায়োটিক", "ট্যাটু", "সার্জারি"],
    text: "Medicines, recent illness, surgery, tattoos or piercings can affect eligibility and may require a waiting period. Rules vary by treatment and by centre, so please share your full medication and medical history with the blood bank's screening staff — they will decide whether you can donate today.",
    textBn: "ওষুধ, সাম্প্রতিক অসুস্থতা, সার্জারি, ট্যাটু বা পিয়ার্সিং ডোনার যোগ্যতাকে প্রভাবিত করতে পারে এবং অপেক্ষার সময় লাগতে পারে। নিয়ম চিকিৎসা ও কেন্দ্র অনুযায়ী ভিন্ন, তাই আপনার সম্পূর্ণ ওষুধ ও চিকিৎসার ইতিহাস ব্লাড ব্যাংকের স্ক্রিনিং টিমকে জানান — তারাই সিদ্ধান্ত নেবেন আজ আপনি রক্ত দিতে পারবেন কি না।",
  },
];

function fallbackReply(messages) {
  const lastUser = [...messages].reverse().find((m) => m.role === "user")?.content || "";
  const q = lastUser.toLowerCase();
  const isBengali = /[\u0980-\u09FF]/.test(lastUser);
  const hit = FAQ.find((item) => item.keys.some((k) => q.includes(k)));
  if (hit) return isBengali ? hit.textBn : hit.text;
  return isBengali
    ? "আমি সাধারণত রক্তদানযোগ্যতা, রক্ত দেওয়ার প্রস্তুতি, রক্তদান প্রক্রিয়া, পরবর্তী যত্ন এবং সাধারণ রক্তদান সম্পর্কিত প্রশ্নে সাহায্য করতে পারি।\n\nজিজ্ঞাসা করুন: “আমি কি রক্ত দিতে পারব?”, “রক্ত দেওয়ার আগে কী প্রস্তুতি নিতে হবে?”, “রক্ত দেওয়ার সময় কী হয়?” অথবা “রক্ত দেওয়ার পরে কী করব?”"
    : "I can help with general questions about blood donor eligibility, preparing before donation, the donation process, aftercare and common blood-donation FAQs.\n\nTry asking: “Am I eligible to donate blood?”, “How should I prepare?”, “What happens during donation?” or “What aftercare do I need?”";
}

module.exports = { FAQ, fallbackReply };
