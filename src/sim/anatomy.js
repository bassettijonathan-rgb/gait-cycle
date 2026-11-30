// The cat's hind half, in numbers: body segments, joints, muscles and paw
// pads. Everything is in SI units (m, kg, s, N) and radians unless a name
// says otherwise.
//
// The model is a side view. The cat faces +x (to the right), y is up and the
// treadmill belt is the line y = 0. The front of the body rests on a still
// platform: the shoulder point slides along a horizontal rail at a fixed
// height, so the trunk can slide (x) and tilt (pitch) but not drop.
//
// Sources for the numbers (see README for the full list):
//  - segment lengths: Prilutsky et al. 2022 (thigh 96.6, shank 105.5, tarsals
//    66.5, digits 31.4 mm in 3.3 kg cats), scaled to a 4 kg cat
//  - segment masses: Hoy & Zernicke 1985 regressions as used by Prilutsky's
//    group; Pearson et al. 2015
//  - muscle strength, fibre length, pennation: Sacks & Roy 1982; Prilutsky,
//    Herzog & Allinger 1996 (soleus, gastrocnemius); 22.5 N per cm2 of
//    physiological cross-section
//  - weight on the hind legs: about 42 % of body weight (Schnabl-Feichter et
//    al. 2018; Corbee et al. 2014)

export const DEG = Math.PI / 180;
export const GRAVITY = 9.81;

export const BODY_MASS = 4.0; // kg, the whole cat

// Segment lengths (m), masses (kg), centre of mass as a fraction of the
// length from the proximal joint, radius of gyration as a fraction of length.
export const LEG_SEGMENTS = [
  { id: 'thigh', name: 'Thigh (femur)', length: 0.1, mass: 0.18, com: 0.45, gyr: 0.28 },
  { id: 'shank', name: 'Shank (tibia and fibula)', length: 0.11, mass: 0.075, com: 0.36, gyr: 0.28 },
  { id: 'foot', name: 'Foot (tarsals and metatarsals)', length: 0.065, mass: 0.026, com: 0.42, gyr: 0.29 },
  { id: 'toes', name: 'Toes (digits and pads)', length: 0.03, mass: 0.01, com: 0.45, gyr: 0.3 },
];

const LEG_MASS = LEG_SEGMENTS.reduce((s, g) => s + g.mass, 0);

// The trunk carries everything that is not a hind leg: head, forelegs,
// chest, belly, pelvis and tail. Its centre of mass sits close to the
// shoulders, so the front support carries most of the weight and the two hind
// paws together carry about 42 % of the cat (as measured in walking cats).
export const HIND_SHARE = 0.42;
const TRUNK_LENGTH = 0.26; // shoulder joint to hip joint
const TRUNK_MASS = BODY_MASS - 2 * LEG_MASS;
const hipLoad = HIND_SHARE * BODY_MASS - 2 * LEG_MASS; // kg carried at the hips
export const TRUNK = {
  id: 'trunk',
  name: 'Trunk and pelvis',
  length: TRUNK_LENGTH,
  mass: TRUNK_MASS,
  // distance of the centre of mass from the shoulder, along the trunk
  comFromShoulder: (hipLoad / TRUNK_MASS) * TRUNK_LENGTH,
  // a 3.4 kg body about 40 cm long (head to rump)
  inertia: (TRUNK_MASS * 0.4 * 0.4) / 12,
  // the pelvis: line from the hip joint to the iliac crest, this far above
  // the trunk axis (used for the hip angle, as Goslow et al. 1973 measured it)
  pelvisAngle: 35 * DEG,
  pelvisLength: 0.06,
};

// Height of the shoulder rail: the trunk is level when the legs stand at
// the reference posture below.
export const REFERENCE_POSTURE = { hip: 100 * DEG, knee: 112 * DEG, ankle: 112 * DEG, mtp: 122 * DEG, pitch: 0 };
// weight the hind legs carry when standing (N)
export const HIND_WEIGHT = HIND_SHARE * BODY_MASS * GRAVITY;

// Joint angles are the included angles of the figure (180 deg = straight).
// For the hip it is the angle between pelvis line and femur; for the toes it
// grows when the toes curl down (flexion).
export const JOINTS = [
  {
    id: 'hip',
    name: 'Hip',
    kind: 'Ball and socket',
    realDof: 3,
    dofs: ['flexion and extension (moves here)', 'abduction and adduction (locked here)', 'inward and outward rotation (locked here)'],
    range: [45 * DEG, 160 * DEG],
    stiffness: 0.02, // N m per rad, about the rest angle (ligaments, capsule)
    rest: 110 * DEG,
    damping: 0.004, // N m s per rad
  },
  {
    id: 'knee',
    name: 'Knee',
    kind: 'Hinge (with a little rotation and gliding)',
    realDof: 1,
    dofs: ['flexion and extension (moves here)', 'a few degrees of axial rotation (locked here)'],
    range: [35 * DEG, 165 * DEG],
    stiffness: 0.02,
    rest: 110 * DEG,
    damping: 0.003,
  },
  {
    id: 'ankle',
    name: 'Ankle (hock)',
    kind: 'Hinge',
    realDof: 1,
    dofs: ['flexion and extension (moves here)', 'small sideways play between the tarsal bones (locked here)'],
    range: [35 * DEG, 170 * DEG],
    stiffness: 0.02,
    rest: 110 * DEG,
    damping: 0.002,
  },
  {
    id: 'mtp',
    name: 'Toe joints (MTP)',
    kind: 'Hinge',
    realDof: 2,
    dofs: ['flexion and extension (moves here, springy)', 'spreading the toes (locked here)'],
    range: [75 * DEG, 205 * DEG],
    // the toes have no muscles of their own in this model: the digital
    // flexors, the plantar fascia and the pads act as a spring
    stiffness: 0.2,
    rest: 130 * DEG,
    damping: 0.003,
  },
];

// Paw contact points, in the frame of their segment: s along the segment from
// its proximal joint, h toward its front (dorsal) side. Negative h is the
// sole.
export const CONTACTS = [
  // the main (metatarsal) pad is a thick cushion under the toe joints
  { id: 'pad', name: 'Main pad', seg: 'toes', s: 0.003, h: -0.009 },
  { id: 'toe', name: 'Toe pads', seg: 'toes', s: 0.024, h: -0.006 },
  { id: 'heel', name: 'Heel', seg: 'foot', s: -0.019, h: -0.006 },
];

// Muscle paths. Points: {seg, s, h} on a leg segment (s along it from the
// proximal joint, h toward the front), or {seg:'trunk', X, Y} on the trunk
// (X forward, Y up, from the hip joint). A wrap is a round pulley at a joint
// (the patella at the knee, the pelvic brim at the hip) that the path winds
// around when it comes close: {wrap: segment carrying it, at: joint, r,
// dir: 'cw' or 'ccw' seen with the cat facing right}.
//
// F0: maximal isometric force (22.5 N/cm2 times physiological cross-section)
// lopt: optimal fibre length; pen: pennation at optimal length
// vmax: maximal shortening speed in optimal lengths per second
// slow: share of slow (type S) motor units, which sets twitch times
// figure: the row of Kandel Fig. 33-4B the muscle belongs to
export const MUSCLES = [
  {
    id: 'IP',
    name: 'Iliopsoas',
    short: 'IP',
    figure: 'IP',
    color: 'flexor',
    actions: 'flexes the hip',
    F0: 70,
    lopt: 0.05,
    pen: 0,
    vmax: 8,
    slow: 0.3,
    tendon: 'rigid',
    path: [
      { seg: 'trunk', X: 0.08, Y: 0.002 },
      { wrap: 'trunk', at: 'hip', r: 0.012, dir: 'cw' },
      { seg: 'thigh', s: 0.022, h: -0.004 },
    ],
  },
  {
    id: 'SAm',
    name: 'Medial sartorius',
    short: 'Sart m',
    figure: 'Sart m',
    color: 'flexor',
    actions: 'flexes the hip and the knee',
    F0: 16,
    lopt: 0.075,
    pen: 0,
    vmax: 8,
    slow: 0.3,
    tendon: 'rigid',
    path: [
      { seg: 'trunk', X: 0.035, Y: 0.014 },
      { seg: 'thigh', s: 0.093, h: -0.005 },
      { seg: 'shank', s: 0.022, h: -0.003 },
    ],
  },
  {
    id: 'SAa',
    name: 'Anterior sartorius',
    short: 'Sart a',
    figure: 'Sart a',
    color: 'flexor',
    actions: 'flexes the hip, extends the knee',
    F0: 16,
    lopt: 0.075,
    pen: 0,
    vmax: 8,
    slow: 0.3,
    tendon: 'rigid',
    path: [
      { seg: 'trunk', X: 0.035, Y: 0.016 },
      { wrap: 'thigh', at: 'knee', r: 0.011, dir: 'cw' },
      { seg: 'shank', s: 0.016, h: 0.009 },
    ],
  },
  {
    id: 'RF',
    name: 'Rectus femoris',
    short: 'RF',
    figure: 'RF',
    color: 'extensor',
    actions: 'flexes the hip, extends the knee',
    F0: 80,
    lopt: 0.03,
    pen: 10 * DEG,
    vmax: 9,
    slow: 0.35,
    tendon: 'elastic',
    path: [
      { seg: 'trunk', X: 0.015, Y: 0.006 },
      { wrap: 'thigh', at: 'knee', r: 0.011, dir: 'cw' },
      { seg: 'shank', s: 0.018, h: 0.009 },
    ],
  },
  {
    id: 'VA',
    name: 'Vasti (lateralis, medialis, intermedius)',
    short: 'VL/VM/VI',
    figure: 'VL/VM/VI',
    color: 'extensor',
    actions: 'extends the knee',
    F0: 200,
    restLength: 0.92,
    lopt: 0.03,
    pen: 10 * DEG,
    vmax: 9,
    slow: 0.4,
    tendon: 'elastic',
    path: [
      { seg: 'thigh', s: 0.03, h: 0.007 },
      { wrap: 'thigh', at: 'knee', r: 0.011, dir: 'cw' },
      { seg: 'shank', s: 0.018, h: 0.009 },
    ],
  },
  {
    id: 'ST',
    name: 'Semitendinosus and posterior biceps',
    short: 'ST/PB',
    figure: 'ST/PB',
    color: 'flexor',
    actions: 'flexes the knee, extends the hip',
    F0: 100,
    lopt: 0.07,
    pen: 0,
    vmax: 8,
    slow: 0.3,
    tendon: 'rigid',
    path: [
      { seg: 'trunk', X: -0.03, Y: -0.008 },
      { seg: 'thigh', s: 0.085, h: -0.016 },
      { seg: 'shank', s: 0.03, h: -0.005 },
    ],
  },
  {
    id: 'BF',
    name: 'Anterior biceps and semimembranosus',
    short: 'BFA/SM',
    figure: null,
    color: 'extensor',
    actions: 'extends the hip',
    F0: 160,
    lopt: 0.055,
    pen: 0,
    vmax: 8,
    slow: 0.4,
    tendon: 'rigid',
    path: [
      { seg: 'trunk', X: -0.036, Y: -0.002 },
      { seg: 'thigh', s: 0.075, h: -0.011 },
    ],
  },
  {
    id: 'TA',
    name: 'Tibialis anterior',
    short: 'TA',
    figure: 'TA',
    color: 'flexor',
    actions: 'flexes the ankle (lifts the foot)',
    F0: 50,
    lopt: 0.04,
    pen: 8 * DEG,
    vmax: 9,
    slow: 0.3,
    tendon: 'elastic',
    path: [
      { seg: 'shank', s: 0.02, h: 0.007 },
      { wrap: 'shank', at: 'ankle', r: 0.0105, dir: 'cw' },
      { seg: 'foot', s: 0.012, h: 0.006 },
    ],
  },
  {
    id: 'GA',
    name: 'Gastrocnemius (lateral and medial) with plantaris',
    short: 'LG/MG',
    figure: 'LG/MG/SOL',
    color: 'extensor',
    actions: 'extends the ankle, flexes the knee',
    F0: 220,
    lopt: 0.024,
    pen: 19 * DEG,
    vmax: 10,
    slow: 0.25,
    tendon: 'elastic',
    path: [
      { seg: 'thigh', s: 0.092, h: -0.01 },
      { seg: 'shank', s: 0.075, h: -0.01 },
      { seg: 'foot', s: -0.019, h: -0.004 },
    ],
  },
  {
    id: 'SOL',
    name: 'Soleus',
    short: 'SOL',
    figure: 'LG/MG/SOL',
    color: 'extensor',
    actions: 'extends the ankle',
    F0: 32,
    lopt: 0.039,
    pen: 7 * DEG,
    vmax: 5,
    slow: 1,
    tendon: 'elastic',
    path: [
      { seg: 'shank', s: 0.02, h: -0.008 },
      { seg: 'shank', s: 0.075, h: -0.01 },
      { seg: 'foot', s: -0.019, h: -0.004 },
    ],
  },
];

export const MUSCLE_INDEX = Object.fromEntries(MUSCLES.map((m, i) => [m.id, i]));
