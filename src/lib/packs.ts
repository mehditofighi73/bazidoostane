import travel from "@/data/packs/travel.json";
import friends from "@/data/packs/friends.json";
import family from "@/data/packs/family.json";
import cinema from "@/data/packs/cinema.json";
import daily from "@/data/packs/daily.json";

export type Question = { id: string; prompt: string; title: string };
export type Pack = { id: string; name: string; blurb: string; premium: boolean; productId?: string; questions: Question[] };

export const PACKS: Pack[] = [
  { id: "travel", name: "سفر", blurb: "جاده، چمدان، میان‌بر", premium: false, questions: travel as Question[] },
  { id: "friends", name: "دوستانه", blurb: "گروه، شوخی، قرار", premium: false, questions: friends as Question[] },
  { id: "family", name: "خانوادگی", blurb: "سفره، خاطره، خانه", premium: false, questions: family as Question[] },
  { id: "cinema", name: "سینما و سریال", blurb: "فیلم، سریال، داستان", premium: false, questions: cinema as Question[] },
  { id: "daily", name: "زندگی روزمره", blurb: "عادت‌ها، خرید، اتفاق‌ها", premium: false, questions: daily as Question[] },
  { id: "office", name: "محل کار", blurb: "جلسه، ددلاین، یخچال اداره", premium: true, productId: "pack_office", questions: [] },
  { id: "campus", name: "دانشجویی", blurb: "کلاس، پروژه، خوابگاه", premium: true, productId: "pack_campus", questions: [] },
];

export function getFreePack(id: string): Pack | undefined {
  return PACKS.find((pack) => pack.id === id && !pack.premium && pack.questions.length > 0);
}

export function questionById(id: string): Question | undefined {
  for (const pack of PACKS) {
    const question = pack.questions.find((item) => item.id === id);
    if (question) return question;
  }
  return undefined;
}
