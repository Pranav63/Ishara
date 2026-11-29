import { HandHello } from "@/components/Hands";

// The Arabic word إشارة ("sign") in Readex Pro Bold, stored as outlines so it looks the same without the font.
const WORD = `<path transform="translate(0 0)" d="M259,-22Q187,-22 133,1Q79,24 49,68Q19,112 19,176Q19,225 39,269.5Q59,314 90,352Q121,390 155.5,418.5Q190,447 219,464L297,376Q255,337 229.5,306Q204,275 192,249.5Q180,224 180,199Q180,166 202.5,150.5Q225,135 262,135Q307,135 323,154Q339,173 339,198Q339,217 328,241.5Q317,266 290,295.5Q263,325 217,358.5Q171,392 101,428L182,584Q259,538 313.5,494Q368,450 404.5,408.5Q441,367 462,329Q483,291 491.5,257Q500,223 500,193Q500,127 472.5,79Q445,31 391.5,4.5Q338,-22 259,-22ZM163,627L58,733L157,840L262,733L163,627ZM339,627L234,733L334,840L439,733L339,627Z"/><path transform="translate(539 0)" d="M107,-256Q62,-256 9.5,-239Q-43,-222 -91,-179L-41,-78Q-7,-91 23,-95Q53,-99 77,-99Q134,-99 175,-79Q216,-59 238.5,-21Q261,17 261,70Q261,96 248.5,121.5Q236,147 206,184.5Q176,222 125,283L253,440Q306,367 339,305Q372,243 387.5,188.5Q403,134 403,81Q403,44 394,-1Q385,-46 364.5,-90.5Q344,-135 310,-172.5Q276,-210 225.5,-233Q175,-256 107,-256Z"/><path transform="translate(991 0)" d="M261,0Q211,0 175,10Q139,20 115.5,41.5Q92,63 80.5,97Q69,131 69,179L69,740L230,740L230,237Q230,215 233,199.5Q236,184 244,174.5Q252,165 266.5,161Q281,157 305,157L344,157L344,0L261,0Z"/><path transform="translate(1335 0)" d="M674,0Q605,0 557.5,13.5Q510,27 478,45.5Q446,64 423,80L512,176Q530,168 561.5,162.5Q593,157 631,157L754,157Q742,202 719.5,244.5Q697,287 668,324L812,470Q835,428 854,379.5Q873,331 881.5,274.5Q890,218 883,150Q876,82 847,0L674,0ZM0,0L0,157L96,157Q99,178 100.5,200Q102,222 102,247Q102,272 99,301L288,366Q274,296 261,247Q248,198 232.5,160Q217,122 195.5,85Q174,48 142,0L0,0ZM310,0Q235,0 183,13.5Q131,27 100.5,44.5Q70,62 58,73L117,190Q142,174 179,165.5Q216,157 260,157L381,157Q384,172 385.5,194.5Q387,217 387,244.5Q387,272 384,301L575,366Q560,296 547,247Q534,198 518,160Q502,122 480.5,85Q459,48 428,0L310,0ZM0,157L10,157L10,0L0,0Q-30,0 -30,78Q-30,157 0,157ZM490,565L383,671L484,778L589,671L490,565ZM404,398L299,505L398,611L503,505L404,398ZM580,398L475,505L575,611L680,505L580,398Z"/><path transform="translate(2280 0)" d="M69,740L230,740L230,0L69,0L69,740ZM42,-269L42,-186L66,-186Q63,-181 60.5,-172Q58,-163 58,-152Q58,-110 87.5,-85Q117,-60 167,-60Q188,-60 207,-65Q226,-70 241,-78L210,-152Q201,-148 192.5,-146Q184,-144 175,-144Q160,-144 152.5,-150Q145,-156 145,-165Q145,-170 148.5,-175Q152,-180 161,-183Q170,-186 188,-186L248,-186L248,-269L42,-269Z"/>`;

// The same outlines as data, so the orb can write the word stroke by stroke.
export const WORD_PATHS = [...WORD.matchAll(/translate\(([-\d.]+) ([-\d.]+)\)" d="([^"]+)"/g)].map(([, x, y, d]) => ({ x: Number(x), y: Number(y), d }));
export const WORD_BOX = "19 -269 2509 1109"; // in font units, y up

export function ArabicWord({ height = 14 }: { height?: number }) {
  return <svg className="logo-ar" viewBox="19 -840 2509 1109" height={height} width={Math.round(height * 2509 / 1109)} aria-hidden focusable="false">
    <g fill="currentColor" transform="scale(1,-1)" dangerouslySetInnerHTML={{ __html: WORD }} />
  </svg>;
}

// A small glass sphere, like the orb on the first screen, holding an open hand: hello.
// (The "I love you" hand reads as rock horns at this size, so it lives in the big orb with its label.)
export function LogoMark() {
  return <span className="logo-mark" aria-hidden><HandHello strokeWidth={2.2} /></span>;
}

// Mark, then the names in both languages. Keep "brand-name" so headers can hide the words on small screens.
export function Logo() {
  return <>
    <LogoMark />
    <span className="logo-words brand-name"><span translate="no">Ishara</span><ArabicWord /></span>
  </>;
}
