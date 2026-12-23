// The three courses, as data: a closed centreline, road width, where the road dips into fords,
// the sandbars (shortcuts whose crest height decides when the tide lets you through), the tide
// level for each lap, pickup rows, dunes and props. Same coast, different tide schedules.

export const WORLD_W = 3600;
export const WORLD_H = 2400;

export const TRACKS = [
  {
    id: 'gullwing',
    name: 'GULLWING FLATS',
    blurb: 'A flood-tide opener: the bar across the U only rises on lap 2.',
    time: 'morning',
    halfWidth: 78,
    tide: [0.74, 0.3, 0.52],
    points: [
      [1000, 1960], [1600, 1995], [2250, 1985], [2800, 1930], [3200, 1750], [3330, 1350], [3250, 900],
      [2950, 560], [2450, 420], [2060, 480], [1905, 720], [1880, 1060], [1790, 1380], [1610, 1510],
      [1430, 1410], [1350, 1080], [1365, 730], [1250, 480], [900, 400], [560, 520], [380, 860],
      [360, 1300], [470, 1700], [680, 1900],
    ],
    fords: [{ from: 0.035, to: 0.13, height: 0.66 }],
    sandbars: [
      { name: 'GULLWING BAR', crest: 0.44, radius: 62, path: [[1885, 860], [1620, 820], [1360, 870]] },
      { name: 'CRAB CUT', crest: 0.6, radius: 46, path: [[2780, 1925], [3080, 1650], [3320, 1330]] },
    ],
    pickups: [0.2, 0.47, 0.82],
    dunes: [[2550, 1350, 260], [700, 1250, 190], [1620, 1950, 0], [3500, 2300, 160], [150, 150, 220]],
    props: [
      { kind: 'boat', x: 2400, y: 1180, a: 0.4 }, { kind: 'post', x: 1620, y: 1150 }, { kind: 'post', x: 1640, y: 1240 },
      { kind: 'boat', x: 760, y: 980, a: -1.1 }, { kind: 'flag', x: 1000, y: 1860 },
    ],
  },
  {
    id: 'saltmarsh',
    name: 'SALTMARSH SPRINT',
    blurb: 'Starts dry, floods on lap 2, drains hard for the final lap.',
    time: 'noon',
    halfWidth: 76,
    tide: [0.34, 0.7, 0.26],
    points: [
      [800, 2010], [1300, 2030], [1620, 1920], [1715, 1560], [1790, 1180], [1960, 1000], [2160, 1090],
      [2230, 1460], [2290, 1860], [2580, 2025], [3100, 1960], [3340, 1560], [3310, 900], [3010, 450],
      [2300, 370], [1500, 380], [820, 450], [430, 800], [330, 1350], [430, 1800],
    ],
    fords: [{ from: 0.62, to: 0.74, height: 0.62 }],
    sandbars: [
      { name: 'HERON BAR', crest: 0.42, radius: 60, path: [[1720, 1560], [1970, 1520], [2235, 1560]] },
      { name: 'MARSH CUT', crest: 0.56, radius: 46, path: [[1000, 420], [640, 650], [345, 1150]] },
    ],
    pickups: [0.035, 0.5, 0.8],
    dunes: [[2700, 1400, 230], [1100, 1250, 260], [2600, 850, 150], [3500, 150, 180], [100, 2300, 200]],
    props: [
      { kind: 'boat', x: 1960, y: 1300, a: 1.2 }, { kind: 'post', x: 1900, y: 1750 }, { kind: 'post', x: 2050, y: 1760 },
      { kind: 'boat', x: 2900, y: 1000, a: -0.5 }, { kind: 'flag', x: 800, y: 1910 },
    ],
  },
  {
    id: 'lighthouse',
    name: 'LIGHTHOUSE SPIT',
    blurb: 'An ebb tide: every lap the water falls and the spit grows shortcuts.',
    time: 'sunset',
    halfWidth: 76,
    tide: [0.78, 0.5, 0.24],
    points: [
      [900, 2000], [1700, 2030], [2500, 1980], [3100, 1800], [3350, 1450], [3200, 1160], [2700, 1120],
      [2000, 1150], [1400, 1165], [900, 1135], [620, 960], [700, 760], [1000, 680], [1600, 660],
      [2300, 640], [2900, 560], [3150, 330], [2500, 190], [1600, 200], [800, 230], [380, 450],
      [260, 900], [280, 1450], [480, 1850],
    ],
    fords: [{ from: 0.3, to: 0.4, height: 0.68 }],
    sandbars: [
      { name: 'KEEPER BAR', crest: 0.38, radius: 64, path: [[1500, 1160], [1470, 910], [1500, 665]] },
      { name: 'SPIT CUT', crest: 0.6, radius: 46, path: [[2480, 1985], [3000, 1600], [3220, 1170]] },
    ],
    pickups: [0.16, 0.45, 0.78],
    dunes: [[2300, 1550, 240], [2100, 900, 0], [1800, 1450, 180], [3450, 2250, 200], [3500, 700, 160], [1240, 1700, 120]],
    props: [
      { kind: 'lighthouse', x: 1240, y: 1690 }, { kind: 'boat', x: 2650, y: 1420, a: 2.2 },
      { kind: 'post', x: 1150, y: 900 }, { kind: 'post', x: 1250, y: 910 }, { kind: 'flag', x: 900, y: 1900 },
    ],
  },
];
