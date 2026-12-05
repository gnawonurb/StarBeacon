// log.js — the found logs of StarBeacon.
//
// Each lighthouse holds one log entry, left by the keepers who came
// before. Read in order they tell why the beacon network went dark —
// and each one hints at where the next light is hiding, so a discovery
// changes the next move.

export const LOGS = [
  {
    id: 0,
    beacon: 'Northlight',
    title: 'KEEPER’S LOG — DAY 1',
    lines: [
      'I am the last keeper. The network went dark in one night,',
      'all six beacons at once. No storm does that. Something',
      'switched them off — or something is drinking the light.',
    ],
    hint: 'The dust runs thick past the rust-red planet, east of here.',
  },
  {
    id: 1,
    beacon: 'Ember Gate',
    title: 'KEEPER’S LOG — DAY 14',
    lines: [
      'Ember Gate kept a little of its fire. The dark does not',
      'eat the beacons themselves — it eats the road between',
      'them. Sail the bright lanes. Never cut through the Veil.',
    ],
    hint: 'A pale blue world guards the next beacon. Mind its rings.',
  },
  {
    id: 2,
    beacon: 'Tideglass',
    title: 'KEEPER’S LOG — DAY 31',
    lines: [
      'The Veil moves. I watched a dust field go dark',
      'in a single hour. The old charts are lies now.',
      'Trust your scan — it sees what the dark is hiding.',
    ],
    hint: 'The far side of the map is richer. The dust out there shines brighter.',
  },
  {
    id: 3,
    beacon: 'Hollow Star',
    title: 'KEEPER’S LOG — DAY 52',
    lines: [
      'Hollow Star was never a lighthouse at all. It is a door.',
      'The first keepers built the network to keep something',
      'OUT. Every beacon we light seals the door a little more.',
    ],
    hint: 'Two beacons sleep close together, south-west, past the twin moons.',
  },
  {
    id: 4,
    beacon: 'Vesper',
    title: 'KEEPER’S LOG — DAY 77',
    lines: [
      'I found the switch. There is no switch. The Heart Lantern',
      'at the centre of the map simply burned out, and without',
      'it every beacon starved. The network is not broken.',
      'It is hungry.',
    ],
    hint: 'One beacon left. It waits beside the great ringed giant.',
  },
  {
    id: 5,
    beacon: 'Lastlight',
    title: 'KEEPER’S LOG — DAY 90',
    lines: [
      'If you are reading this, you lit them all. The door is',
      'sealed, the lanes are bright, and the dark has nowhere',
      'left to drink. Keeper — the map is yours now.',
      'Keep the light.',
    ],
    hint: 'The network burns again.',
  },
];

/** The log entry a beacon holds. */
export function logForBeacon(beaconIndex) {
  return LOGS[beaconIndex] || LOGS[0];
}
