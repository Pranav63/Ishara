// Hand shapes from Tabler Icons (MIT), drawn on a 24px grid like the rest of the icons.
// An open, raised hand: a wave hello. Deliberately not the three-finger "win, victory, love" salute,
// the V sign or any other handshape tied to the UAE's leaders.
export const HELLO_PATHS = [
  "M8 13v-7.5a1.5 1.5 0 0 1 3 0v6.5", "M11 5.5v-2a1.5 1.5 0 1 1 3 0v8.5", "M14 5.5a1.5 1.5 0 0 1 3 0v6.5",
  "M17 7.5a1.5 1.5 0 0 1 3 0v8.5a6 6 0 0 1 -6 6h-2h.208a6 6 0 0 1 -5.012 -2.7a69.74 69.74 0 0 1 -.196 -.3c-.312 -.479 -1.407 -2.388 -3.286 -5.728a1.5 1.5 0 0 1 .536 -2.022a1.867 1.867 0 0 1 2.28 .28l1.47 1.47",
];

export function HandHello({ strokeWidth = 1.8 }: { strokeWidth?: number }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false">
    {HELLO_PATHS.map(d => <path key={d} d={d} />)}
  </svg>;
}
