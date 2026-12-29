// Demo content copied from the Figma prototype (screens named in the comments).

export const DEMO_SLUG = 'gezira';
export const SEASON = '2026/27';

/** Coach - My players. Attendance is the percentage the screen shows. */
export const roster: [name: string, position: string, attendance: number][] = [
  ['Alia Hany', 'Point guard', 97],
  ['Mayar Ashraf', 'Shooting guard', 88],
  ['Yasmin Nader', 'Small forward', 91],
  ['Yara Fathy', 'Power forward', 85],
  ['Aya Wael', 'Center', 93],
  ['Hana Tarek', 'Point guard', 90],
  ['Zeina Mahmoud', 'Shooting guard', 82],
  ['Karima Samy', 'Small forward', 86],
  ['Sondos Khaled', 'Power forward', 89],
  ['Haya Tanany', 'Point guard', 94],
  ['Malak Amr', 'Point guard', 92],
  ['Mariam Adel', 'Shooting guard', 87],
  ['Amira Maher', 'Small forward', 95],
  ['Noura Magdy', 'Power forward', 84],
  ['Anoud Hisham', 'Center', 90],
  ['Mennah Ehab', 'Point guard', 88],
  ['Tala Osama', 'Shooting guard', 93],
  ['Farida Gamal', 'Small forward', 86],
  ['Yomna Karim', 'Power forward', 91],
  ['Esraa Sameh', 'Center', 89],
];

/** Sessions held before 5 Dec, per month: Page - Dashboard, "Attendance 47 of 50". */
export const pastSessionsPerMonth: [month: string, count: number, hayaAttended: number][] = [
  ['2026-09', 15, 14],
  ['2026-10', 16, 15],
  ['2026-11', 16, 15],
  ['2026-12', 3, 3],
];

type Drill = { time?: string; name: string; sets?: string };
interface SessionSeed {
  type: 'COURT' | 'GYM' | 'REST';
  day: string;
  from: string;
  to: string;
  title: string;
  location?: string;
  summary: string;
  drills: Drill[];
}
const at = (time: string, name: string): Drill => ({ time, name });
const sets = (name: string, amount: string): Drill => ({ name, sets: amount });

/** Page - Schedule and Schedule - SAT to THU. Friday is the Ahly match, from `matches`. */
export const week: SessionSeed[] = [
  {
    type: 'COURT',
    day: '2026-12-05',
    from: '10:00',
    to: '12:00',
    title: 'Technical training',
    location: 'Indoor Hall 1',
    summary: 'Passing, jump shots and 5 v 5 play',
    drills: [
      at('10:00', 'Warm-up'),
      at('10:25', 'Passing and catching'),
      at('11:00', 'Jump shots'),
      at('11:30', '5 v 5 positional play'),
    ],
  },
  {
    type: 'GYM',
    day: '2026-12-06',
    from: '17:00',
    to: '18:00',
    title: 'Gym: Lower body',
    location: 'Club gym',
    summary: 'Back squat, Romanian deadlift, lunges',
    drills: [
      sets('Back squat', '4×6'),
      sets('Romanian deadlift', '3×8'),
      sets('Walking lunges', '3×10'),
      sets('Box jumps', '4×5'),
    ],
  },
  {
    type: 'COURT',
    day: '2026-12-06',
    from: '18:15',
    to: '19:45',
    title: 'Court: Attack tactics',
    location: 'Indoor Hall 1',
    summary: 'Fast breaks, pick-and-roll, finishing',
    drills: [
      at('18:15', 'Warm-up'),
      at('18:30', 'Fast breaks'),
      at('18:55', 'Fast breaks and pick-and-roll'),
      at('19:20', 'Finishing under pressure'),
    ],
  },
  {
    type: 'COURT',
    day: '2026-12-07',
    from: '17:00',
    to: '19:00',
    title: 'Court: Defence',
    location: 'Indoor Hall 2',
    summary: 'Zone and man-to-man, blocking, footwork',
    drills: [
      at('17:00', 'Warm-up'),
      at('17:25', 'Zone and man-to-man defence'),
      at('18:05', 'Blocking and footwork'),
      at('18:35', 'Rebounding drills'),
    ],
  },
  {
    type: 'GYM',
    day: '2026-12-08',
    from: '17:00',
    to: '18:00',
    title: 'Gym: Upper body & core',
    location: 'Club gym',
    summary: 'Bench press, seated row, medicine ball',
    drills: [
      sets('Dumbbell bench press', '3×8'),
      sets('Seated row', '3×10'),
      sets('Medicine ball throws', '4×6'),
      sets('Plank', '3×40 sec'),
    ],
  },
  {
    type: 'COURT',
    day: '2026-12-08',
    from: '18:15',
    to: '19:45',
    title: 'Court: Shooting',
    location: 'Indoor Hall 1',
    summary: 'Perimeter shooting, free throws',
    drills: [
      at('18:15', 'Warm-up'),
      at('18:30', 'Perimeter shooting'),
      at('19:00', 'Free throws'),
      at('19:20', 'Small-sided games'),
    ],
  },
  {
    type: 'REST',
    day: '2026-12-09',
    from: '00:00',
    to: '23:59',
    title: 'Rest & recovery',
    summary: 'Light stretching, water and sleep',
    drills: [
      { name: 'Light stretching at home' },
      { name: 'Drink enough water' },
      { name: 'Sleep well' },
    ],
  },
  {
    type: 'GYM',
    day: '2026-12-10',
    from: '16:15',
    to: '17:00',
    title: 'Gym: Light activation',
    location: 'Club gym',
    summary: 'Mobility circuit, band shoulder work',
    drills: [
      sets('Mobility circuit', '10 min'),
      sets('Band shoulder work', '3×12'),
      sets('Goblet squat (light)', '2×8'),
      sets('Short sprints', '4×10 m'),
    ],
  },
  {
    type: 'COURT',
    day: '2026-12-10',
    from: '17:15',
    to: '18:45',
    title: 'Court: Match preparation',
    location: 'Indoor Hall 1',
    summary: 'Set plays, transition game, team talk',
    drills: [
      at('17:15', 'Warm-up'),
      at('17:30', 'Set plays'),
      at('18:00', 'Transition game'),
      at('18:30', 'Team talk'),
    ],
  },
];

/** Season totals that reproduce Page - Team Standing: 3rd of 8, Ahly on 17, 2nd on 15, 4th on 12. */
export const league: {
  name: string;
  short: string;
  own?: true;
  won: number;
  drawn: number;
  lost: number;
  for: number;
  against: number;
}[] = [
  { name: 'Ahly U16', short: 'AH', won: 8, drawn: 1, lost: 1, for: 735, against: 645 },
  { name: 'Zamalek U16', short: 'ZA', won: 7, drawn: 1, lost: 2, for: 720, against: 650 },
  { name: 'Our team', short: 'SC', own: true, won: 7, drawn: 0, lost: 3, for: 712, against: 648 },
  { name: 'Smouha U16', short: 'SM', won: 6, drawn: 0, lost: 4, for: 690, against: 670 },
  { name: 'Al Ittihad U16', short: 'IT', won: 4, drawn: 0, lost: 6, for: 665, against: 695 },
  { name: 'Heliopolis U16', short: 'HE', won: 3, drawn: 0, lost: 7, for: 640, against: 690 },
  { name: 'Olympic U16', short: 'OL', won: 3, drawn: 0, lost: 7, for: 636, against: 700 },
  { name: 'Maadi U16', short: 'MD', won: 1, drawn: 0, lost: 9, for: 610, against: 710 },
];

/**
 * Rounds 5 to 10 match the member screens (standings and dashboard). The coach screen
 * in Figma shows other dates and scores for the same games; there is one source here.
 * Rounds 1 to 3 are filled in so that the season adds up to 7-3, 712-648.
 */
export const matches: {
  round: number;
  day: string;
  opponent: string;
  venue: 'HOME' | 'AWAY';
  score?: [number, number];
  hayaRating?: number;
  points?: Record<string, number>;
}[] = [
  { round: 1, day: '2026-10-02', opponent: 'Maadi U16', venue: 'HOME', score: [78, 68] },
  { round: 2, day: '2026-10-09', opponent: 'Zamalek U16', venue: 'HOME', score: [66, 72] },
  { round: 3, day: '2026-10-16', opponent: 'Smouha U16', venue: 'AWAY', score: [80, 61] },
  { round: 4, day: '2026-10-23', opponent: 'Al Ittihad U16', venue: 'AWAY', score: [70, 74] },
  {
    round: 5,
    day: '2026-10-30',
    opponent: 'Olympic U16',
    venue: 'AWAY',
    score: [78, 62],
    hayaRating: 74,
  },
  {
    round: 6,
    day: '2026-11-06',
    opponent: 'Heliopolis U16',
    venue: 'HOME',
    score: [66, 58],
    hayaRating: 78,
    points: {
      'Haya Tanany': 13,
      'Yara Fathy': 12,
      'Sondos Khaled': 8,
      'Mariam Adel': 10,
      'Karima Samy': 7,
      'Aya Wael': 6,
      'Hana Tarek': 6,
      'Malak Amr': 4,
    },
  },
  {
    round: 7,
    day: '2026-11-13',
    opponent: 'Maadi U16',
    venue: 'AWAY',
    score: [69, 60],
    hayaRating: 80,
    points: {
      'Haya Tanany': 11,
      'Yara Fathy': 17,
      'Sondos Khaled': 9,
      'Mariam Adel': 10,
      'Karima Samy': 7,
      'Aya Wael': 6,
      'Hana Tarek': 6,
      'Malak Amr': 3,
    },
  },
  {
    round: 8,
    day: '2026-11-20',
    opponent: 'Ahly U16',
    venue: 'HOME',
    score: [62, 68],
    hayaRating: 82,
    points: {
      'Haya Tanany': 9,
      'Yara Fathy': 11,
      'Sondos Khaled': 15,
      'Mariam Adel': 7,
      'Karima Samy': 4,
      'Aya Wael': 3,
      'Hana Tarek': 3,
      'Malak Amr': 2,
      'Alia Hany': 8,
      'Zeina Mahmoud': 0,
    },
  },
  {
    round: 9,
    day: '2026-11-27',
    opponent: 'Zamalek U16',
    venue: 'AWAY',
    score: [71, 64],
    hayaRating: 84,
    points: {
      'Haya Tanany': 20,
      'Yara Fathy': 12,
      'Sondos Khaled': 8,
      'Mariam Adel': 10,
      'Karima Samy': 6,
      'Aya Wael': 7,
      'Hana Tarek': 5,
      'Malak Amr': 3,
    },
  },
  {
    round: 10,
    day: '2026-12-04',
    opponent: 'Smouha U16',
    venue: 'HOME',
    score: [72, 61],
    hayaRating: 86,
    points: {
      'Haya Tanany': 18,
      'Yara Fathy': 11,
      'Sondos Khaled': 8,
      'Mariam Adel': 10,
      'Karima Samy': 7,
      'Aya Wael': 7,
      'Hana Tarek': 6,
      'Malak Amr': 3,
      'Alia Hany': 2,
    },
  },
  { round: 11, day: '2026-12-11', opponent: 'Ahly U16', venue: 'HOME' },
];
export const hayaAssists: Record<number, number> = { 6: 3, 7: 4, 8: 3, 9: 5, 10: 4 };

/**
 * Coach - Player: the average rating, then the round 8 numbers in the order of `lineFields`
 * and the coach's marks out of five. Points come from `matches`.
 */
export const lineFields = ['minutes', 'rebounds', 'assists', 'steals', 'turnovers'] as const;
export const playerLines: Record<string, [average: number, line: number[], marks: number[]]> = {
  'Alia Hany': [70, [18, 1, 0, 0, 0], [3, 4, 5]],
  'Mayar Ashraf': [77, [17, 3, 0, 1, 3], [4, 5, 3]],
  'Yasmin Nader': [84, [26, 5, 0, 2, 2], [5, 3, 4]],
  'Yara Fathy': [71, [27, 7, 0, 3, 1], [3, 4, 5]],
  'Aya Wael': [78, [14, 2, 0, 0, 0], [4, 5, 3]],
  'Hana Tarek': [85, [15, 4, 0, 1, 3], [5, 3, 4]],
  'Zeina Mahmoud': [72, [4, 6, 0, 2, 2], [3, 4, 5]],
  'Karima Samy': [79, [29, 1, 0, 3, 1], [4, 5, 3]],
  'Sondos Khaled': [86, [13, 3, 0, 0, 0], [5, 3, 4]],
  'Haya Tanany': [81, [30, 5, 3, 1, 3], [4, 4, 5]],
  'Malak Amr': [80, [22, 7, 0, 2, 2], [4, 5, 3]],
  'Mariam Adel': [87, [29, 2, 0, 3, 1], [5, 3, 4]],
  'Amira Maher': [74, [4, 4, 0, 0, 0], [3, 4, 5]],
  'Noura Magdy': [81, [19, 6, 0, 1, 3], [4, 5, 3]],
  'Anoud Hisham': [88, [20, 1, 0, 2, 2], [5, 3, 4]],
  'Mennah Ehab': [75, [28, 3, 0, 3, 1], [3, 4, 5]],
  'Tala Osama': [82, [14, 5, 0, 0, 0], [4, 5, 3]],
  'Farida Gamal': [89, [17, 7, 0, 1, 3], [5, 3, 4]],
  'Yomna Karim': [76, [24, 2, 0, 2, 2], [3, 4, 5]],
  'Esraa Sameh': [83, [26, 4, 0, 3, 1], [4, 5, 3]],
};
/** Added to a player's average in rounds 5 to 10. They add up to zero. */
export const ratingSwing: Record<number, number> = { 5: -4, 6: -1, 7: 0, 8: 1, 9: 2, 10: 2 };
/** One absence each in the first days of December: Coach - Home, "Attendance this week 92%". */
export const absentInDecember = [
  'Mayar Ashraf',
  'Yara Fathy',
  'Karima Samy',
  'Noura Magdy',
  'Farida Gamal',
];

/** Register - All Sports. `teams` sports have academies 6 to 10 and teams U12 to U20. */
export const sports: { name: string; category: 'TEAM' | 'INDIVIDUAL'; teams: boolean }[] = [
  ...['Football', 'Basketball', 'Handball', 'Volleyball', 'Water Polo', 'Hockey', 'Cricket'].map(
    (name) => ({ name, category: 'TEAM' as const, teams: true }),
  ),
  ...['Swimming', 'Tennis', 'Squash', 'Table Tennis'].map((name) => ({
    name,
    category: 'INDIVIDUAL' as const,
    teams: true,
  })),
  ...[
    'Padel',
    'Athletics',
    'Gymnastics',
    'Diving',
    'Judo',
    'Karate',
    'Taekwondo',
    'Fencing',
    'Golf',
    'Croquet',
    'Horse Riding',
  ].map((name) => ({ name, category: 'INDIVIDUAL' as const, teams: false })),
];

/** Book - All Courts. */
export const courts = [
  {
    name: 'Padel Court 1',
    image: 'court-padel-1',
    sport: 'Padel',
    surface: 'Artificial turf • Glass walls • Floodlights',
    players: 4,
    egp: 400,
  },
  {
    name: 'Padel Court 2',
    image: 'court-padel-2',
    sport: 'Padel',
    surface: 'Artificial turf • Glass walls • Floodlights',
    players: 4,
    egp: 400,
  },
  {
    name: 'Football 5v5 Court',
    image: 'court-football-5',
    sport: 'Football',
    surface: 'Artificial grass • Floodlights',
    players: 10,
    egp: 500,
  },
  {
    name: 'Football 7v7 Court',
    image: 'court-football-7',
    sport: 'Football',
    surface: 'Artificial grass • Floodlights',
    players: 14,
    egp: 700,
  },
] as const;

/** Trips - All Trips and the six detail screens. */
export const trips = [
  {
    title: 'Alexandria Day Trip',
    city: 'Alexandria',
    image: 'trip-alexandria',
    from: ['2026-12-12', '07:00'],
    to: ['2026-12-12', '21:30'],
    egp: 450,
    seatsLeft: 12,
    summary: 'Sea breeze, the old citadel and fresh seafood on the Mediterranean',
    included: [
      'Round-trip air-conditioned coach',
      'Lunch at a seafront restaurant',
      'Qaitbay Citadel and Bibliotheca visit',
      'Club trip supervisor',
    ],
  },
  {
    title: 'Ain Sokhna Beach Day',
    city: 'Ain Sokhna',
    image: 'trip-ain-sokhna',
    from: ['2026-12-18', '07:30'],
    to: ['2026-12-18', '20:00'],
    egp: 400,
    seatsLeft: 20,
    summary: 'A relaxed day on the Red Sea coast with swimming and beach games',
    included: [
      'Round-trip air-conditioned coach',
      'Private beach entry and sunbeds',
      'Lunch buffet',
      'Club trip supervisor',
    ],
  },
  {
    title: 'Fayoum Lakes and Wadi El Rayan',
    city: 'Fayoum',
    image: 'trip-fayoum',
    from: ['2026-12-19', '06:30'],
    to: ['2026-12-19', '21:00'],
    egp: 380,
    seatsLeft: 15,
    summary: 'Waterfalls, lakes and desert views just two hours from Cairo',
    included: [
      'Round-trip air-conditioned coach',
      'Wadi El Rayan waterfalls visit',
      'Tunis Village stop',
      'Lunch and soft drinks',
    ],
  },
  {
    title: 'Hurghada Weekend',
    city: 'Hurghada',
    image: 'trip-hurghada',
    from: ['2026-12-24', '06:00'],
    to: ['2026-12-26', '22:00'],
    egp: 2400,
    seatsLeft: 8,
    summary: 'Two nights by the Red Sea with a snorkeling day on the reef',
    included: [
      'Round-trip coach',
      '2 nights hotel, half board',
      'Snorkeling boat trip',
      'Club trip supervisor',
    ],
  },
  {
    title: 'Siwa Oasis Escape',
    city: 'Siwa',
    image: 'trip-siwa',
    from: ['2026-12-27', '05:30'],
    to: ['2026-12-30', '23:00'],
    egp: 2950,
    seatsLeft: 10,
    summary: 'Palm groves, salt lakes and starry desert nights in the far west',
    included: [
      'Round-trip coach',
      '3 nights eco-lodge, full board',
      'Salt lakes and Cleopatra spring',
      'Desert sunset safari',
    ],
  },
  {
    title: 'Luxor Heritage Trip',
    city: 'Luxor',
    image: 'trip-luxor',
    from: ['2026-12-11', '05:00'],
    to: ['2026-12-13', '23:30'],
    egp: 2200,
    seatsLeft: 3,
    summary: 'Temples, tombs and the Nile at sunset, led by an Egyptologist',
    included: [
      'Return flights from Cairo',
      '2 nights hotel, breakfast included',
      'Karnak and Valley of the Kings tour',
      'Licensed Egyptologist guide',
    ],
  },
] as const;

/** Page - Payments. */
export const hayaPayments = [
  { day: '2026-09-12', purpose: 'BOOKING', description: 'Tennis court booking', egp: 250 },
  { day: '2026-09-28', purpose: 'ACADEMY', description: 'Basketball U16 academy fee', egp: 900 },
  { day: '2026-10-10', purpose: 'VISITOR', description: 'Visitor invitation', egp: 150 },
  { day: '2026-10-22', purpose: 'ACADEMY', description: 'Basketball U16 academy fee', egp: 900 },
  { day: '2026-11-05', purpose: 'GYM', description: 'Gym subscription', egp: 600 },
  { day: '2026-11-18', purpose: 'BOOKING', description: 'Padel court booking', egp: 300 },
  { day: '2026-11-24', purpose: 'ACADEMY', description: 'Basketball U16 academy fee', egp: 900 },
  { day: '2026-12-01', purpose: 'RENEWAL', description: 'Annual membership renewal', egp: 1500 },
] as const;

/** Shown with a picture on the Home carousel. The files are in seed/images. */
export const stories = [
  {
    tag: 'Swimming',
    image: 'swimming',
    title: 'Summer swimming academy registration is open',
    published: '2026-11-25',
    body: 'Registration for the summer swimming academy is open for swimmers aged 6 to 14. Groups train three times a week in the Olympic pool. Places are limited, so register early at the club office.',
  },
  {
    tag: 'Courts',
    image: 'courts',
    title: 'Tennis courts reopen after renovation',
    published: '2026-11-22',
    body: 'The tennis courts are open again. They have a new clay surface, new nets and better lights for evening play.',
  },
  {
    tag: 'Membership',
    image: 'membership',
    title: 'Annual membership renewal reminder',
    published: '2026-11-20',
    body: 'Check the end date of your membership in the app and renew before it ends, so your bookings and training are not interrupted.',
  },
] as const;

/** 10 Home - News, "Announcements" and "Upcoming events". */
export const announcements = [
  {
    title: 'Family Sports Day',
    image: 'family-sports-day',
    published: '2026-12-03',
    event: ['2026-12-12', '10:00'],
    place: 'Main field',
    body: 'Family Sports Day is on Saturday 12 December at the main field. Families of all members are welcome, with games for every age.',
  },
  {
    title: 'Squash Open Tournament',
    image: 'squash-open',
    published: '2026-12-02',
    event: ['2026-12-18', '16:00'],
    place: 'Squash courts',
    body: 'The Squash Open Tournament starts on Friday 18 December at 4:00 PM on the squash courts.',
  },
  {
    title: 'Junior Swimming Gala',
    image: 'swimming-gala',
    published: '2026-12-01',
    event: ['2026-12-26', '11:00'],
    place: 'Olympic pool',
    body: 'The Junior Swimming Gala is on Saturday 26 December at 11:00 AM in the Olympic pool.',
  },
] as const;
