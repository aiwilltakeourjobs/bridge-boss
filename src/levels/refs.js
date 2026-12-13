// 3-star reference bridges, one per level: the cheapest bridge tools/prune.mjs found by
// trimming each level's hand-made `design` bridge while the test still passes with nothing
// breaking and every member under 88% of its limit. npm test re-checks every one.
// Regenerate a level: node tools/prune.mjs <level> "<design bridge>"
export const REFS = {
  // $400, peak 0.39
  1: 'road 0,0 2,0; road 2,0 4,0',
  // $860, peak 0.42
  2: 'road 0,0 2,0; road 2,0 4,0; road 4,0 6,0; rope -1,3 2,0; rope 7,3 4,0',
  // $1510, peak 0.43
  3: 'road 0,0 2,0; road 2,0 4,0; road 4,0 6,0; road 6,0 8,0; road 8,0 10,0; rope -1,3 2,0; rope 5,4 4,0; rope 5,4 6,0; rope 11,3 8,0',
  // $1350, peak 0.42
  4: 'road 0,0 2,0; road 2,0 4,0; road 4,0 6,0; beam 0,0 1,1; beam 1,1 2,0; beam 1,1 3,1; beam 2,0 3,1; beam 3,1 4,0; beam 3,1 5,1; beam 4,0 5,1; beam 5,1 6,0',
  // $1430, peak 0.42 (from design)
  5: 'road 0,0 2,0; road 2,0 4,0; road 4,0 6,0; road 6,0 8,0; beam 4,-2 3,-1; beam 4,-2 5,-1; beam 4,-2 4,0; beam 3,-1 2,0; beam 3,-1 4,0; beam 5,-1 4,0; beam 5,-1 6,0',
  // $2260, peak 0.48
  6: 'road 0,0 2,0; road 2,0 4,0; road 4,0 6,0; road 6,0 8,0; road 8,0 10,0; beam 0,0 1,-1; beam 1,-1 2,0; beam 2,0 3,-1; beam 3,-1 4,0; beam 3,-1 5,-1; beam 4,0 5,-1; beam 5,-1 6,0; beam 5,-1 7,-1; beam 6,0 7,-1; beam 7,-1 8,0; beam 8,0 9,-1; beam 9,-1 10,0; beam 0,-2 1,-1; beam 10,-2 9,-1',
  // $1690, peak 0.42
  7: 'road 0,0 2,0; road 2,0 4,0; road 4,0 6,0; road 6,0 8,0; road 8,0 10,0; rope -1,4 2,0; rope -1,4 4,0; rope 11,4 6,0; rope 11,4 8,0',
  // $3210, peak 0.87 (from design)
  8: 'road 0,0 2,0; road 2,0 4,0; road 4,0 6,0; road 6,0 8,0; road 8,0 10,0; road 10,0 12,0; beam 0,0 1,1; beam 1,1 2,0; beam 1,1 3,1; beam 2,0 3,1; beam 3,1 4,0; beam 3,1 5,1; beam 4,0 5,1; beam 5,1 6,0; beam 5,1 7,1; beam 7,1 8,0; beam 7,1 9,1; beam 8,0 9,1; beam 9,1 10,0; beam 12,-2 11,-1; beam 12,-2 10,-1; beam 11,-1 10,0; beam 11,-1 12,0; beam 10,-1 10,0; beam 10,-1 8,-1; beam 8,-1 6,0; beam 8,-1 8,0',
  // $1555, peak 0.50 (from design)
  9: 'road 0,2 2,1; road 2,1 4,0; road 4,0 6,-1; road 6,-1 8,-2; beam 4,-2 4,0; beam 4,-2 3,-1; beam 4,-2 5,-1; beam 3,-1 2,1; beam 3,-1 4,0; beam 5,-1 6,-1; beam 5,-1 4,0',
  // $1690, peak 0.75 (from design)
  10: 'road 0,-1 2,0; road 2,0 4,0; road 4,0 6,1; road 6,1 8,1; beam 3,1 2,0; beam 3,1 4,0; beam 3,1 5,2; beam 5,2 4,0; beam 5,2 7,2; beam 7,2 6,1; beam 7,2 8,1; rope -1,2 2,0',
  // $4020, peak 0.82 (from design)
  11: 'road 0,0 2,0; road 2,0 4,0; road 4,0 6,0; road 6,0 8,0; road 8,0 10,0; road 10,0 12,0; beam 0,0 1,1; beam 1,1 2,0; steel 1,1 3,1; beam 2,0 3,1; beam 3,1 4,0; steel 3,1 5,1; beam 4,0 5,1; beam 5,1 6,0; steel 5,1 7,1; beam 6,0 7,1; beam 7,1 8,0; steel 7,1 9,1; beam 8,0 9,1; beam 9,1 10,0; steel 9,1 11,1; beam 10,0 11,1; beam 11,1 12,0',
  // $2725, peak 0.87 (from steel h-1)
  12: 'road 0,0 2,0; beam 0,0 1,-1; beam 1,-1 2,0; beam 1,-1 3,-1; road 2,0 4,0; beam 2,0 3,-1; beam 3,-1 4,0; steel 3,-1 5,-1; road 4,0 6,0; beam 5,-1 6,0; steel 5,-1 7,-1; road 6,0 8,0; beam 6,0 7,-1; beam 7,-1 8,0; beam 7,-1 9,-1; road 8,0 10,0; beam 8,0 9,-1; beam 9,-1 10,0',
  // $3170, peak 0.57 (from design)
  13: 'road 0,0 2,0; road 2,0 4,0; road 4,0 6,0; road 6,0 8,0; road 8,0 10,0; road 10,0 12,0; road 12,0 14,0; beam 0,0 1,1; beam 1,1 2,0; beam 1,1 3,1; beam 2,0 3,1; beam 3,1 4,0; beam 3,1 5,1; beam 4,0 5,1; beam 5,1 6,0; beam 8,0 9,1; beam 9,1 10,0; beam 9,1 11,1; beam 10,0 11,1; beam 11,1 12,0; beam 11,1 13,1; beam 12,0 13,1; beam 13,1 14,0; beam 7,-2 6,0; beam 7,-2 8,0',
  // $2070, peak 0.47
  14: 'road 0,0 2,0; road 2,0 4,0; road 4,0 6,0; road 6,0 8,0; road 8,0 10,0; road 10,0 12,0; rope 6,5 2,0; rope 6,5 4,0; rope 6,5 6,0; rope 6,5 8,0; rope 6,5 10,0',
  // $2350, peak 0.59
  15: 'road 0,0 2,0; road 2,0 4,0; road 4,0 6,0; road 6,0 8,0; road 8,0 10,0; road 10,0 12,0; rope -1,4 2,0; rope -1,4 4,0; rope 13,4 8,0; rope 13,4 10,0; beam 4,0 5,1; beam 5,1 6,0; beam 5,1 7,1; beam 6,0 7,1; beam 7,1 8,0',
  // $3520, peak 0.47
  16: 'road 0,0 2,0; road 2,0 4,0; road 4,0 6,0; road 6,0 8,0; road 8,0 10,0; road 10,0 12,0; road 12,0 14,0; road 14,0 16,0; beam 5,-2 4,0; beam 5,-2 6,0; beam 11,-2 10,0; beam 11,-2 12,0; beam 0,0 1,1; beam 1,1 2,0; beam 1,1 3,1; beam 2,0 3,1; beam 3,1 4,0; beam 6,0 7,1; beam 7,1 8,0; beam 7,1 9,1; beam 8,0 9,1; beam 9,1 10,0; beam 12,0 13,1; beam 13,1 14,0; beam 13,1 15,1; beam 14,0 15,1; beam 15,1 16,0',
  // $4350, peak 0.82 (from steel h-1)
  17: 'deck 0,0 2,0; steel 0,0 1,-1; steel 1,-1 2,0; steel 1,-1 3,-1; deck 2,0 4,0; beam 3,-1 4,0; steel 3,-1 5,-1; deck 4,0 6,0; beam 4,0 5,-1; steel 5,-1 7,-1; deck 6,0 8,0; steel 6,0 7,-1; steel 7,-1 8,0',
  // $1690, peak 0.84
  18: 'road 0,0 2,0; road 2,0 4,0; road 4,0 6,0; road 6,0 8,0; road 8,0 10,0; rope -1,4 2,0; rope -1,4 4,0; rope 11,4 6,0; rope 11,4 8,0',
  // $7130, peak 0.87 (from steel h-1)
  19: 'deck 0,0 2,0; steel 0,0 1,-1; steel 1,-1 2,0; steel 1,-1 3,-1; deck 2,0 4,0; steel 2,0 3,-1; steel 3,-1 4,0; steel 3,-1 5,-1; deck 4,0 6,0; beam 5,-1 6,0; steel 5,-1 7,-1; deck 6,0 8,0; beam 6,0 7,-1; steel 7,-1 9,-1; deck 8,0 10,0; steel 8,0 9,-1; steel 9,-1 10,0; steel 9,-1 11,-1; deck 10,0 12,0; steel 10,0 11,-1; steel 11,-1 12,0',
  // $6335, peak 0.82 (from steel h-1)
  20: 'deck 0,0 2,0; steel 0,0 1,-1; steel 1,-1 2,0; steel 1,-1 3,-1; deck 2,0 4,0; steel 2,0 3,-1; steel 3,-1 4,0; steel 3,-1 5,-1; deck 4,0 6,0; steel 5,-1 6,0; steel 5,-1 7,-1; deck 6,0 8,0; steel 6,0 7,-1; steel 7,-1 8,0; steel 7,-1 9,-1; deck 8,0 10,0; steel 8,0 9,-1; steel 9,-1 10,0',
  // $6070, peak 0.48
  21: 'road 0,0 2,0; road 2,0 4,0; road 4,0 6,0; road 6,0 8,0; road 8,0 10,0; road 10,0 12,0; road 12,0 14,0; road 14,0 16,0; cable -1,7 2,0; cable -1,7 4,0; cable -1,7 6,0; cable 17,7 8,0; cable 17,7 10,0; cable 17,7 12,0; cable 17,7 14,0',
  // $5880, peak 0.88
  22: 'deck 0,0 2,0; deck 2,0 4,0; deck 4,0 6,0; deck 6,0 8,0; deck 8,0 10,0; deck 10,0 12,0; deck 12,0 14,0; deck 14,0 16,0; deck 16,0 18,0; cable -1,8 2,0; cable 19,8 16,0',
  // $6560, peak 0.85
  23: 'deck 0,0 2,0; deck 2,0 4,0; deck 4,0 6,0; deck 6,0 8,0; deck 8,0 10,0; deck 10,0 12,0; deck 12,0 14,0; deck 14,0 16,0; cable 8,8 4,0; cable 8,8 8,0; cable 8,8 10,0; cable 8,8 12,0',
  // $9890, peak 0.84
  24: 'deck 0,0 2,0; deck 2,0 4,0; deck 4,0 6,0; deck 6,0 8,0; deck 8,0 10,0; deck 10,0 12,0; deck 12,0 14,0; deck 14,0 16,0; deck 16,0 18,0; cable -1,7 2,0; cable -1,7 4,0; cable -1,7 6,0; cable 19,7 10,0; cable 19,7 14,0; cable 19,7 16,0; beam 8,0 9,1; beam 8,0 10,0; steel 9,1 7,1; beam 7,1 6,0; beam 7,1 8,0; steel 9,1 11,1; steel 11,1 10,0; beam 11,1 12,0',
  // $3050, peak 0.71
  25: 'road 0,0 2,0; road 2,0 4,0; road 4,0 6,0; road 6,0 8,0; road 8,0 10,0; beam 0,0 1,-1; spring 1,-1 2,0; steel 1,-1 3,-1; beam 2,0 3,-1; beam 3,-1 4,0; steel 3,-1 5,-1; beam 5,-1 6,0; steel 5,-1 7,-1; beam 6,0 7,-1; beam 7,-1 8,0; beam 7,-1 9,-1; beam 8,0 9,-1; beam 9,-1 10,0',
  // $6650, peak 0.87
  26: 'deck 0,0 2,0; deck 2,0 4,0; road 4,0 6,0; road 6,0 8,0; road 8,0 10,0; road 10,0 12,0; beam 4,0 5,-1; beam 5,-1 6,0; beam 5,-1 7,-1; beam 6,0 7,-1; steel 7,-1 8,0; steel 0,0 1,1; steel 1,1 2,0; steel 1,1 3,1; steel 2,0 3,1; steel 3,1 4,0; steel 3,1 5,1; steel 4,0 5,1; steel 5,1 6,0; steel 5,1 7,1; beam 6,0 7,1; beam 7,1 8,0; steel 7,1 9,1; beam 8,0 9,1; steel 9,1 10,0; steel 9,1 11,1; beam 10,0 11,1; steel 11,1 12,0',
  // $3070, peak 0.88
  27: 'road 0,0 2,0; road 2,0 4,0; road 4,0 6,0; road 6,0 8,1; road 8,1 10,1; steel 0,0 1,-1; steel 1,-1 2,0; beam 2,0 3,-1; beam 3,-1 4,0; beam 4,0 5,-1; beam 6,0 7,-1; beam 7,-1 8,1; steel 1,-1 3,-1; beam 3,-1 5,-1; steel 5,-1 7,-1; beam 7,-1 9,0; beam 9,0 10,1',
  // $7920, peak 0.85
  28: 'road 0,0 2,0; road 2,0 4,0; road 4,0 6,0; road 6,0 8,0; road 8,0 10,0; road 10,0 12,0; road 12,0 14,0; beam 0,0 1,-1; spring 1,-1 2,0; beam 1,-1 3,-1; beam 3,-1 5,-1; beam 4,0 5,-1; beam 5,-1 6,0; steel 5,-1 7,-1; beam 6,0 7,-1; beam 7,-1 8,0; beam 8,0 9,-1; beam 9,-1 10,0; steel 9,-1 11,-1; beam 10,0 11,-1; beam 11,-1 12,0; steel 0,0 1,1; steel 1,1 2,0; steel 1,1 3,1; steel 2,0 3,1; beam 3,1 4,0; steel 3,1 5,1; beam 4,0 5,1; beam 5,1 6,0; steel 5,1 7,1; steel 6,0 7,1; beam 7,1 8,0; steel 7,1 9,1; steel 8,0 9,1; steel 9,1 10,0; steel 9,1 11,1; beam 11,1 12,0; steel 11,1 13,1; steel 12,0 13,1; steel 13,1 14,0',
  // $1500, peak 0.85
  29: 'road 0,0 2,0; road 2,0 4,0; road 4,0 6,0; road 6,0 8,0; road 8,0 10,0; balloon 4,0; balloon 6,0',
  // $3810, peak 0.73
  30: 'road 0,0 2,0; road 2,0 4,0; road 4,0 6,0; road 6,0 8,0; road 8,0 10,0; road 10,0 12,0; road 12,0 14,0; beam 0,0 1,1; beam 1,1 2,0; beam 1,1 3,1; beam 2,0 3,1; beam 3,1 4,0; beam 3,1 5,1; beam 4,0 5,1; beam 5,1 6,0; beam 5,1 7,1; beam 6,0 7,1; beam 7,1 8,0; beam 7,1 9,1; beam 8,0 9,1; beam 9,1 10,0; beam 9,1 11,1; beam 10,0 11,1; beam 11,1 12,0; beam 11,1 13,1; beam 12,0 13,1; beam 13,1 14,0; balloon 6,0; balloon 8,0',
  // $2790, peak 0.84
  31: 'road 0,0 2,0; road 2,0 4,0; road 4,0 6,0; road 6,0 8,0; road 8,0 10,0; road 10,0 12,0; rope -1,3 2,0; rope 13,3 10,0; beam 2,0 3,1; beam 3,1 4,0; beam 3,1 5,1; beam 4,0 5,1; beam 5,1 6,0; beam 5,1 7,1; beam 6,0 7,1; beam 7,1 8,0; beam 7,1 9,1; beam 8,0 9,1; beam 9,1 10,0; beam 9,1 11,1; beam 10,0 11,1; beam 11,1 12,0',
  // $11080, peak 0.82
  32: 'deck 0,0 2,0; road 2,0 4,0; road 4,0 6,0; road 6,0 8,0; road 8,0 10,0; road 10,0 12,0; road 12,0 14,0; deck 14,0 16,0; steel 4,0 5,-1; steel 5,-1 6,0; steel 5,-1 7,-1; steel 7,-1 9,-1; steel 8,0 9,-1; steel 9,-1 10,0; steel 0,0 1,1; steel 1,1 2,0; steel 1,1 3,1; steel 2,0 3,1; steel 3,1 4,0; steel 3,1 5,1; steel 4,0 5,1; steel 5,1 6,0; steel 5,1 7,1; steel 6,0 7,1; steel 7,1 8,0; steel 7,1 9,1; steel 8,0 9,1; steel 9,1 10,0; steel 9,1 11,1; steel 10,0 11,1; steel 11,1 12,0; steel 11,1 13,1; steel 12,0 13,1; steel 13,1 14,0; steel 13,1 15,1; steel 14,0 15,1; steel 15,1 16,0; balloon 8,0; balloon 10,0',
  // $4685, peak 0.86
  33: 'road 0,3 2,3; road 2,3 4,3; road 4,3 6,3; road 6,3 8,3; road 8,3 10,3; road 10,3 12,3; road 12,3 14,3; beam 0,0 2,1; beam 4,2 6,2; steel 6,2 8,2; steel 8,2 10,2; beam 12,1 14,0; beam 2,1 2,3; steel 2,1 0,3; beam 4,2 4,3; beam 4,2 2,3; beam 6,2 6,3; beam 6,2 4,3; beam 8,2 8,3; beam 8,2 6,3; beam 10,2 10,3; beam 10,2 12,3; beam 10,2 8,3; beam 12,1 12,3; steel 12,1 14,3',
  // $5540, peak 0.84
  34: 'deck 0,0 2,0; deck 2,0 4,0; deck 4,0 5,0; deck 5,0 6,0; deck 6,0 8,0; deck 8,0 10,0; deck 10,0 11,0; deck 11,0 12,0; deck 12,0 14,0; deck 14,0 16,0; beam 0,0 1,1; beam 1,1 2,0; beam 1,1 3,1; beam 2,0 3,1; beam 3,1 4,0; beam 6,0 7,1; beam 7,1 8,0; beam 7,1 9,1; beam 8,0 9,1; beam 9,1 10,0; beam 12,0 13,1; beam 13,1 14,0; beam 13,1 15,1; beam 14,0 15,1; beam 15,1 16,0',
  // $7130, peak 0.87 (from steel h-1)
  35: 'deck 0,0 2,0; steel 0,0 1,-1; steel 1,-1 2,0; steel 1,-1 3,-1; deck 2,0 4,0; steel 2,0 3,-1; steel 3,-1 4,0; steel 3,-1 5,-1; deck 4,0 6,0; beam 5,-1 6,0; steel 5,-1 7,-1; deck 6,0 8,0; beam 6,0 7,-1; steel 7,-1 9,-1; deck 8,0 10,0; steel 8,0 9,-1; steel 9,-1 10,0; steel 9,-1 11,-1; deck 10,0 12,0; steel 10,0 11,-1; steel 11,-1 12,0',
  // $6150, peak 0.85
  36: 'road 0,0 2,0; road 2,0 4,0; road 4,0 6,0; road 6,0 8,0; road 8,0 10,0; road 10,0 12,0; road 12,0 14,0; road 14,0 16,0; road 16,0 18,0; cable -1,6 2,0; cable -1,6 4,0; cable -1,6 6,0; cable 19,6 10,0; cable 19,6 12,0; cable 19,6 14,0; cable 19,6 16,0; balloon 8,0',
  // $2945, peak 0.77
  37: 'road 0,-2 2,-1; road 2,-1 4,0; road 4,0 6,1; road 6,1 8,2; road 8,2 10,2; beam 1,0 0,-2; beam 1,0 2,-1; beam 1,0 3,1; beam 3,1 2,-1; beam 3,1 4,0; steel 3,1 5,2; beam 5,2 4,0; beam 5,2 6,1; beam 5,2 7,3; beam 7,3 6,1; beam 7,3 8,2; beam 7,3 9,3; beam 9,3 8,2; beam 9,3 10,2',
  // $5620, peak 0.76
  38: 'deck 0,0 2,0; deck 2,0 4,0; deck 4,0 6,0; deck 6,0 8,0; deck 8,0 10,0; deck 10,0 12,0; deck 12,0 14,0; deck 14,0 16,0; deck 16,0 18,0; deck 18,0 20,0; cable 10,6 10,0',
  // $10570, peak 0.86
  39: 'deck 0,0 2,0; deck 2,0 4,0; deck 4,0 6,0; deck 6,0 8,0; deck 8,0 10,0; deck 10,0 12,0; deck 12,0 14,0; deck 14,0 16,0; steel 0,0 1,-1; spring 1,-1 2,0; steel 1,-1 3,-1; spring 3,-1 4,0; steel 3,-1 5,-1; steel 4,0 5,-1; steel 5,-1 6,0; steel 5,-1 7,-1; steel 6,0 7,-1; steel 7,-1 8,0; steel 7,-1 9,-1; steel 8,0 9,-1; steel 9,-1 10,0; steel 10,0 11,-1; steel 11,-1 12,0; steel 11,-1 13,-1; steel 12,0 13,-1; steel 13,-1 14,0; steel 13,-1 15,-1; steel 14,0 15,-1; steel 15,-1 16,0; cable 16,6 10,0',
  // $11310, peak 0.65
  40: 'deck 0,0 2,0; deck 2,0 4,0; deck 4,0 6,0; deck 6,0 8,0; deck 8,0 10,0; deck 10,0 12,0; deck 12,0 14,0; deck 14,0 16,0; deck 16,0 18,0; deck 18,0 20,0; cable -1,7 2,0; cable -1,7 4,0; cable -1,7 6,0; cable 21,7 14,0; cable 21,7 16,0; cable 21,7 18,0; steel 6,0 7,1; steel 7,1 8,0; steel 7,1 9,1; beam 8,0 9,1; beam 9,1 10,0; steel 9,1 11,1; beam 10,0 11,1; beam 11,1 12,0; steel 11,1 13,1; steel 12,0 13,1; steel 13,1 14,0',
};
