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

export function t(lang: LangCode, key: string): string {
  return dict[lang]?.[key] || dict["en"]?.[key] || key;
}
