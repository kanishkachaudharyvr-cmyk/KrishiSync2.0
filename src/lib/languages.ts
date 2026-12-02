export type LangCode = "en" | "hi" | "mr" | "gu";

export const languages = [
  { code: "en" as const, iso: "en", label: "English", native: "English" },
  { code: "hi" as const, iso: "hi", label: "Hindi", native: "हिन्दी" },
  { code: "mr" as const, iso: "mr", label: "Marathi", native: "मराठी" },
  { code: "gu" as const, iso: "gu", label: "Gujarati", native: "ગુજરાતી" },
];

export function languageByCode(code: string) {
  return languages.find((l) => l.code === code) || languages[0];
}

const dict: Record<string, Record<string, string>> = {
  en: {
    title: "KrishiSync AI Co-Pilot",
    hint: "Speak or type in Hindi, Marathi, Gujarati or English",
    language: "Voice Language",
    autoDetect: "Auto-detect spoken language",
    micError: "Microphone permission denied. Type a command below instead.",
    tryAgain: "I didn't catch that. Please speak again or type below.",
    thinking: "Running AI intent & live market check...",
    tapToStop: "Tap to stop",
    tapToSpeak: "Speak",
    listening: "Listening...",
    you: "You said",
  },
  hi: {
    title: "कृषिसिंक AI सह-पायलट",
    hint: "हिन्दी, मराठी, गुजराती या अंग्रेजी में बोलें या लिखें",
    language: "आवाज़ की भाषा",
    autoDetect: "भाषा अपने आप पहचानें",
    micError: "माइक की अनुमति नहीं है। नीचे लिखकर कमांड दें।",
    tryAgain: "समझ नहीं आया। कृपया दोबारा बोलें या लिखें।",
    thinking: "AI जांच और लाइव मंडी विश्लेषण हो रहा है...",
    tapToStop: "रुकने के लिए दबाएं",
    tapToSpeak: "बोलें",
    listening: "सुन रहा हूँ...",
    you: "आपने कहा",
  },
  mr: {
    title: "कृषिसिंक AI सह-पायलट",
    hint: "मराठी, हिंदी, गुजराती किंवा इंग्रजीमध्ये बोला किंवा लिहा",
    language: "आवाजाची भाषा",
    autoDetect: "बोललेली भाषा आपोआप ओळखा",
    micError: "माईकची परवानगी नाही. खाली कमांड टाइप करा.",
    tryAgain: "समजले नाही. कृपया पुन्हा बोला किंवा टाइप करा.",
    thinking: "AI विश्लेषण आणि लाइव मार्केट तपासणी सुरू आहे...",
    tapToStop: "थांबण्यासाठी दाबा",
    tapToSpeak: "बोला",
    listening: "ऐकत आहे...",
    you: "तुम्ही म्हणालात",
  },
  gu: {
    title: "કૃષિસિંક AI સહ-પાયલટ",
    hint: "ગુજરાતી, હિન્દી, મરાઠી અથવા અંગ્રેજીમાં બોલો અથવા લખો",
    language: "અવાજની ભાષા",
    autoDetect: "બોલાતી ભાષા આપમેળે ઓળખો",
    micError: "માઇકની પરવાનગી નથી. નીચે કમાન્ડ લખો.",
    tryAgain: "સમજાયું નથી. ફરીથી બોલો અથવા નીચે લખો.",
    thinking: "AI વિશ્લેષણ અને લાઇવ માર્કેટ તપાસ ચાલુ છે...",
    tapToStop: "રોકવા માટે દબાવો",
    tapToSpeak: "બોલો",
    listening: "સાંભળી રહ્યો છે...",
    you: "તમે કહ્યું",
  },
};

const uiDict: Record<LangCode, Record<string, string>> = {
  en: {
    navOverview: "Overview",
    navMarket: "Live Market",
    navCockpit: "Farmer Cockpit",
    navLogistics: "Logistics Map",
    listHarvest: "List Harvest",
    basket: "Basket",
    heroBadge: "BUILT FOR BHARAT · MULTIMODAL AI",
    heroTitle: "Turn a crop photo & 5-second voice note into guaranteed farm-gate profit.",
    heroDesc:
      "Instant vision grading scores harvest quality in seconds, compares lots against live APMC mandi & weather spoilage risk, and dispatches pooled milk-run trucks straight from village clusters to buyers.",
    exploreMarket: "Explore Live Harvest →",
    tryGrader: "Try AI Crop Grader",
    howAiTitle: "How AI Carries the Weight",
    livePreviewTitle: "Live Market Preview",
    marketTitle: "Live Harvest Market",
    cockpitTitle: "Farmer Cockpit",
  },
  hi: {
    navOverview: "होम",
    navMarket: "लाइव मार्केट",
    navCockpit: "किसान कॉकपिट",
    navLogistics: "लॉजिस्टिक्स मैप",
    listHarvest: "फसल लिस्ट करें",
    basket: "बास्केट",
    heroBadge: "भारत के लिए निर्मित · मल्टीमॉडल AI",
    heroTitle: "फसल की फोटो और 5-सेकंड की आवाज़ से पाएं सीधा मंडी से ज्यादा मुनाफा।",
    heroDesc:
      "AI कुछ ही सेकंड में फसल की ग्रेडिंग करता है, लाइव मंडी और मौसम नुकसान की तुलना करता है, और गांवों से साझा पिकअप ट्रक बुक करता है।",
    exploreMarket: "लाइव फसल देखें →",
    tryGrader: "AI ग्रेडर चलाएं",
    howAiTitle: "AI कैसे काम करता है",
    livePreviewTitle: "लाइव मार्केट प्रीव्यू",
    marketTitle: "लाइव फसल मार्केट",
    cockpitTitle: "किसान AI कॉकपिट",
  },
  mr: {
    navOverview: "मुख्यपृष्ठ",
    navMarket: "लाइव्ह मार्केट",
    navCockpit: "शेतकरी कॉकपिट",
    navLogistics: "वाहतूक नकाशा",
    listHarvest: "माल लिस्ट करा",
    basket: "बास्केट",
    heroBadge: "भारतासाठी बनवलेले · मल्टीमॉडल AI",
    heroTitle: "पिकाचा फोटो आणि ५ सेकंदांच्या आवाजातून मिळवा थेट शेतकरी नफा.",
    heroDesc:
      "AI काही सेकंदात मालाचा दर्जा तपासतो, लाइव्ह मंडी दर व हवामान धोक्याची तुलना करतो आणि शेअर्ड पिकअप ट्रक बुक करतो.",
    exploreMarket: "लाइव्ह माल पहा →",
    tryGrader: "AI ग्रेडर वापरा",
    howAiTitle: "AI कसे काम करते",
    livePreviewTitle: "लाइव्ह मार्केट",
    marketTitle: "लाइव्ह शेतमाल बाजार",
    cockpitTitle: "शेतकरी AI कॉकपिट",
  },
  gu: {
    navOverview: "હોમ",
    navMarket: "લાઇવ માર્કેટ",
    navCockpit: "ખેડૂત કોકપિટ",
    navLogistics: "લોજિસ્ટિક્સ",
    listHarvest: "પાક લિસ્ટ કરો",
    basket: "બાસ્કેટ",
    heroBadge: "ભારત માટે નિર્મિત · મલ્ટીમોડલ AI",
    heroTitle: "પાકનો ફોટો અને 5-સેકન્ડના અવાજથી મેળવો સીધો ખેડૂત નફો.",
    heroDesc:
      "AI સેકન્ડોમાં ગુણવત્તા તપાસે છે, લાઇવ મંડી ભાવ અને હવામાન જોખમની તુલના કરે છે અને શેર્ડ પિકઅપ ટ્રક ગોઠવે છે.",
    exploreMarket: "લાઇવ પાક જુઓ →",
    tryGrader: "AI ગ્રેડર ચલાવો",
    howAiTitle: "AI કેવી રીતે કામ કરે છે",
    livePreviewTitle: "લાઇવ માર્કેટ",
    marketTitle: "લાઇવ ખેડૂત બજાર",
    cockpitTitle: "ખેડૂત AI કોકપિટ",
  },
};

export function t(lang: LangCode, key: string): string {
  return dict[lang]?.[key] || dict["en"]?.[key] || key;
}

export function ui(lang: LangCode, key: string): string {
  return uiDict[lang]?.[key] || uiDict["en"]?.[key] || key;
}
