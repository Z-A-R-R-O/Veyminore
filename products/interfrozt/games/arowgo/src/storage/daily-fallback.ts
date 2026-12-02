import type { Level } from "../domain/rules.ts";
export const dailyFallback = {
  schemaVersion: 1,
  rulesVersion: 2,
  contentVersion: 8,
  levelId: "bloom-05",
  board: {
    columns: 10,
    rows: 10,
  },
  arrows: [
    {
      id: "A",
      points: [
        [3, 4],
        [3, 5],
      ],
    },
    {
      id: "B",
      points: [
        [9, 1],
        [9, 3],
      ],
    },
    {
      id: "C",
      points: [
        [9, 4],
        [8, 4],
        [8, 5],
      ],
    },
    {
      id: "D",
      points: [
        [9, 7],
        [7, 7],
        [7, 8],
      ],
    },
    {
      id: "E",
      points: [
        [3, 7],
        [2, 7],
      ],
    },
    {
      id: "F",
      points: [
        [8, 6],
        [7, 6],
      ],
    },
    {
      id: "G",
      points: [
        [7, 9],
        [5, 9],
      ],
    },
    {
      id: "H",
      points: [
        [2, 3],
        [0, 3],
        [0, 5],
      ],
    },
    {
      id: "I",
      points: [
        [6, 6],
        [4, 6],
      ],
    },
    {
      id: "J",
      points: [
        [0, 6],
        [1, 6],
        [1, 8],
      ],
    },
    {
      id: "K",
      points: [
        [2, 8],
        [2, 9],
        [0, 9],
      ],
    },
    {
      id: "L",
      points: [
        [7, 4],
        [7, 3],
      ],
    },
    {
      id: "M",
      points: [
        [8, 3],
        [8, 2],
        [7, 2],
      ],
    },
    {
      id: "N",
      points: [
        [7, 1],
        [5, 1],
      ],
    },
    {
      id: "O",
      points: [
        [8, 9],
        [8, 8],
        [9, 8],
      ],
    },
    {
      id: "P",
      points: [
        [4, 1],
        [4, 0],
        [3, 0],
      ],
    },
    {
      id: "Q",
      points: [
        [1, 2],
        [0, 2],
        [0, 0],
      ],
    },
    {
      id: "R",
      points: [
        [4, 7],
        [4, 9],
      ],
    },
  ],
  solution: [
    "K",
    "J",
    "E",
    "A",
    "H",
    "I",
    "F",
    "O",
    "Q",
    "M",
    "P",
    "N",
    "L",
    "R",
    "G",
    "D",
    "C",
    "B",
  ],
  generation: {
    version: 3,
    seed: 158629,
    count: 18,
    targetScore: 120,
    difficulty: {
      depth: 6,
      edges: 23,
      bends: 9,
      initialChoices: 4,
      forcedSteps: 5,
      score: 118,
    },
    quality: {
      isolated: 0,
      emptyQuadrants: 0,
      imbalance: 4,
      occupiedCells: 56,
    },
    connectedPlacement: true,
    difficultyControlsVersion: 1,
    openingMoves: [1, 4],
    depthRange: [5, 16],
    scoreRange: [112, 180],
    challengeVersion: 1,
  },
} as Level;
