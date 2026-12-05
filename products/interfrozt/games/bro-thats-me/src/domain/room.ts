export const room = {
  width: 960,
  height: 540,
  surfaces: [
    { x: 52, y: 448, width: 405, height: 42 },
    { x: 523, y: 448, width: 385, height: 42 },
    { x: 137, y: 322, width: 232, height: 29 },
    { x: 556, y: 264, width: 249, height: 29 },
  ],
  cast: [
    { x: 236, feet: 322, color: 0xfabd49, facing: 1, expression: "grin" },
    { x: 372, feet: 448, color: 0x91d78f, facing: 1, expression: "smile" },
    { x: 670, feet: 264, color: 0xf88d9b, facing: -1, expression: "surprise" },
    { x: 748, feet: 448, color: 0x9aabfa, facing: -1, expression: "grin" },
  ],
} as const;
