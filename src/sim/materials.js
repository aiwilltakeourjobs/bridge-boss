// Building materials. Units: metres, kilograms, newtons. One grid cell = 1 m.
//
//   road     the plank deck; vehicles drive on it (the only drivable material besides steel deck)
//   beam     wooden support: takes tension and compression; vehicles pass through it
//   rope     tension only, cheap, long; goes slack when pushed
//   steel    strong, heavy support, longer reach
//   deck     steel deck: strong drivable deck for heavy vehicles
//   cable    steel rope: tension only, strong, very long
//   spring   soft and unbreakable: absorbs shocks (vehicles dropping in), lets a deck flex
//
// `compliance` is XPBD compliance per metre of length (1/stiffness * length); `tension` and
// `compression` are the breaking forces in newtons; `cost` is whole dollars per started metre
// (see memberCost). `maxLen` is the longest member you can build. `wheelLoad` (decks only) is the
// most a road member takes from the wheels on it before it cracks: planks hold cars, vans and
// buses, but a truck's wheels go through them.
export const MATERIALS = {
  road: {
    key: 'road', name: 'Plank', road: true, density: 45, maxLen: 2.25, cost: 100, wheelLoad: 16000,
    compliance: 3e-7, tension: 38000, compression: 38000,
    color: 0xc98a4b, dark: 0x7a4c22, blue: 0xffffff, width: 0.26,
  },
  beam: {
    key: 'beam', name: 'Beam', density: 25, maxLen: 2.25, cost: 60,
    compliance: 1.5e-7, tension: 42000, compression: 36000,
    color: 0xe0b072, dark: 0x8a5a2b, blue: 0xbfe6ff, width: 0.16,
  },
  rope: {
    key: 'rope', name: 'Rope', rope: true, density: 4, maxLen: 6.5, cost: 30,
    compliance: 6e-8, tension: 38000, compression: 0,
    color: 0xd9c08a, dark: 0x8d7444, blue: 0xffe9a8, width: 0.07,
  },
  steel: {
    key: 'steel', name: 'Steel', density: 60, maxLen: 3.25, cost: 180,
    compliance: 4e-8, tension: 190000, compression: 160000,
    color: 0xa9b6c6, dark: 0x4f5d70, blue: 0xc8d4ff, width: 0.2,
  },
  deck: {
    key: 'deck', name: 'Steel deck', road: true, density: 90, maxLen: 2.25, cost: 260, wheelLoad: 60000,
    compliance: 5e-8, tension: 150000, compression: 150000,
    color: 0x8996a8, dark: 0x3c4756, blue: 0xe0e6ff, width: 0.3,
  },
  cable: {
    key: 'cable', name: 'Cable', rope: true, density: 10, maxLen: 12.5, cost: 70,
    compliance: 2e-8, tension: 220000, compression: 0,
    color: 0x5d6b7d, dark: 0x2c3540, blue: 0xffd2a8, width: 0.09,
  },
  spring: {
    key: 'spring', name: 'Spring', spring: true, density: 20, maxLen: 3.25, cost: 120,
    compliance: 6e-6, tension: Infinity, compression: Infinity, damping: 0.3,
    color: 0x5fd18a, dark: 0x2a7a4a, blue: 0xb8ffd2, width: 0.14,
  },
};

export const MATERIAL_KEYS = Object.keys(MATERIALS);

/** A balloon tied to a joint lifts it with a constant force. */
export const BALLOON = { lift: 5000, cost: 250, maxPerJoint: 1 };

/** Price of one member: whole dollars, rounded up to the nearest $5. */
export function memberCost(mat, len) {
  return Math.ceil((MATERIALS[mat].cost * len) / 5) * 5;
}

export const JOINT_MASS = 6; // kg added to every joint (bolts), so no joint is massless
