// Photos from Wikimedia Commons, each under its own free licence. Credited on /credits.
// Swap any of these for licensed photos of UAE signers when they are available.
export type Photo = { src: string; w: number; h: number; place: [string, string]; emirate: [string, string]; title: string; author: string; licence: string; url: string };

export const SIGNER: Photo = { src: "/photos/signer-hands.jpg", w: 1400, h: 920, place: ["A sign language interpreter at work", "مترجمة لغة إشارة أثناء العمل"], emirate: ["", ""],
  title: "Sign language interpreter, 2012 (cropped)", author: "Heinrich-Böll-Stiftung", licence: "CC BY-SA 2.0", url: "https://commons.wikimedia.org/wiki/File:Sign_language_interpreter,_2012_(01).jpg" };

export const PLACES: Photo[] = [
  { src: "/photos/metro.jpg", w: 1600, h: 1170, place: ["Dubai Metro", "مترو دبي"], emirate: ["Dubai", "دبي"], title: "Dubai Metro in Dubai, UAE", author: "Tim Adams", licence: "CC BY 3.0", url: "https://commons.wikimedia.org/wiki/File:5018_Dubai_Metro_in_Dubai_UAE.png" },
  { src: "/photos/abudhabi.jpg", w: 1600, h: 878, place: ["The skyline from the water", "الأفق من البحر"], emirate: ["Abu Dhabi", "أبوظبي"], title: "Abu Dhabi skylines 2014", author: "Wadiia", licence: "CC BY-SA 4.0", url: "https://commons.wikimedia.org/wiki/File:Abu_dhabi_skylines_2014.jpg" },
  { src: "/photos/creek.jpg", w: 1600, h: 1200, place: ["Dubai Creek", "خور دبي"], emirate: ["Dubai", "دبي"], title: "Dubai Creek at Sunset", author: "Mawalser", licence: "CC BY-SA 4.0", url: "https://commons.wikimedia.org/wiki/File:Dubai_Creek_at_Sunset.jpg" },
  { src: "/photos/sharjah.jpg", w: 1600, h: 1021, place: ["The city skyline", "أفق المدينة"], emirate: ["Sharjah", "الشارقة"], title: "Sharjah city skyline in 2015", author: "Mueed Ahmed", licence: "CC BY-SA 4.0", url: "https://commons.wikimedia.org/wiki/File:Sharjah_city_skyline_in_2015.jpg" },
  { src: "/photos/bazaar.jpg", w: 1600, h: 1200, place: ["Bur Dubai souk", "سوق بر دبي"], emirate: ["Dubai", "دبي"], title: "Bazaar in Bur Dubai (6)", author: "Radosław Botev", licence: "CC BY 3.0 PL", url: "https://commons.wikimedia.org/wiki/File:Bazaar_in_Bur_Dubai_(6).jpg" },
];
