export const COMMENTARY = {
  1: ["Bas 1 hi aaya! Chal koi na 😭", "Ek? Itna bura luck bhai!", "Baby step le le!"],
  2: ["Do kadam aage, zindagi set!", "2 aaya, chai break le le!", "Slow & steady bhai!"],
  3: ["Teen tigada, kaam bigada? Nah!", "3! Smooth move!", "Badhiya chal raha hai!"],
  4: ["Chauka maar diya! 🏏", "4 aaya, border paar!", "Seedha aage badho!"],
  5: ["Paanch! Almost chakka tha yaar!", "High five! 🖐️", "Speed pakad li!"],
  6: ["Aaya chakka! Ab milegi ek aur chance! 🔥", "BOOM! 6 aaya bhai!", "Chakka! Party shuru!"],
  open: ["Goti baahar aa gayi! Ab shuru hoga khel!", "Entry hui hero ki! 🚀"],
  capture: ["Uda diya! Seedha ghar bheja! 💀", "Goti kat gayi bhai, sorry not sorry! 😂"],
  home: ["GHAR ENTRY! Legend move! 🏆", "Safe & sound! Ek goti khatam!"],
  tripleSix: ["Teen chakke! Turn cancel, aage badho! 😭"],
  noMove: ["Koi chaal nahi bachi! Agli baari dekhenge 😅", "Locked! Turn pass ho gaya!"],
} as const;

export type CommentaryKey = keyof typeof COMMENTARY;

export function pickCommentary(key: CommentaryKey): string {
  const list = COMMENTARY[key];
  return list[Math.floor(Math.random() * list.length)];
}
