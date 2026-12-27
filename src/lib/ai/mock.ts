import type { Segment } from "../transcript";

export function mockAudioSegments(language: string): Segment[] {
  if (language === "ur" || language === "roman-ur") {
    return [
      { start: 0, end: 3.2, text: "Assalam o alaikum. Aaj hum Lumina Studio ka demo dekh rahe hain." },
      { start: 3.2, end: 7.4, text: "Yeh transcript sample data hai kyun ke speech API key abhi set nahi hai." },
      { start: 7.4, end: 11.1, text: "API key add karne ke baad yahan asal audio ka text aayega." },
    ];
  }
  if (language === "ar") {
    return [
      { start: 0, end: 3.4, text: "مرحباً بكم في لومينا ستوديو." },
      { start: 3.4, end: 7.6, text: "هذا نص تجريبي لأن مفتاح واجهة التعرف على الكلام غير مضاف بعد." },
      { start: 7.6, end: 11.2, text: "بعد إضافة المفتاح سيظهر هنا النص الحقيقي من الملف الصوتي." },
    ];
  }
  return [
    { start: 0, end: 3.1, text: "Welcome to Lumina Studio. This is a sample transcript." },
    { start: 3.1, end: 7.2, text: "Sample data is shown because no speech API key is configured yet." },
    { start: 7.2, end: 11.4, text: "Add a Groq, OpenAI, or Deepgram key and the real words from your audio will appear here." },
  ];
}

export function mockOcr(language: string): string {
  if (language === "ur") {
    return "لومینا اسٹوڈیو\n\nیہ نمونہ متن ہے۔\nتصویر سے متن نکالنے کی API کلید ابھی سیٹ نہیں ہے۔\n\n| آئٹم | قیمت |\n| --- | --- |\n| اسٹارٹر | 2,499 |";
  }
  if (language === "ar") {
    return "لومينا ستوديو\n\nهذا نص تجريبي.\nمفتاح واجهة قراءة الصور غير مضاف بعد.\n\n| البند | السعر |\n| --- | --- |\n| المبتدئ | 2499 |";
  }
  return "LUMINA STUDIO\nInvoice sample\n\nThis is sample OCR text because no vision API key is configured yet.\n\n| Item | Qty | Amount |\n| --- | --- | --- |\n| Starter plan | 1 | 2,499 |\n| Credits | 200 | Included |";
}

export function enhanceLocally(idea: string): string {
  const clean = idea.trim().replace(/\s+/g, " ");
  return `Cinematic shot of ${clean}. Slow dolly-in, natural light, shallow depth of field, rich color grade, gentle camera movement, detailed textures, 24fps film look, no text overlays.`;
}
