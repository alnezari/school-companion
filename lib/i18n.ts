export type Lang = "en" | "ar";
const dict = {
  en: {
    hi: "Hi",
    pinWrong: "That's not it",
    schoolApp: "My School",
    notifError: "Could not sign in. Please try again.",
    pinLoginTitle: "Enter the family PIN",
    useEmail: "Use email and password instead",
    usePin: "Use the PIN instead",
    lockedOut: "Too many tries. Wait 15 minutes.",
  },
  ar: {
    hi: "أهلًا",
    pinWrong: "الرمز غير صحيح",
    schoolApp: "مدرستي",
    notifError: "تعذر تسجيل الدخول. حاول مرة أخرى.",
    pinLoginTitle: "أدخل رمز العائلة",
    useEmail: "استخدم البريد وكلمة المرور",
    usePin: "استخدم الرمز",
    lockedOut: "محاولات كثيرة. انتظر ١٥ دقيقة.",
  },
};
export const t = (lang: Lang) => dict[lang];
