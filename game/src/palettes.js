// Colours of the three times of day: sand, dune grass, shallow and deep water, wet sand, road,
// and for the tilted view the sun's colour and direction and the haze far from the camera.

export const PALETTES = {
  morning: {
    sand: [236, 214, 166], dune: [150, 172, 96], shallow: [104, 222, 214], deep: [14, 92, 128], wet: [96, 74, 44],
    road: '#8c7f6c', roadEdge: '#5e5444', sky: '#bfefff', sun: [1.0, 0.98, 0.92], sunDir: [0.45, 0.8, 0.35], haze: [0.55, 0.8, 0.86],
  },
  noon: {
    sand: [242, 222, 170], dune: [128, 170, 84], shallow: [86, 230, 206], deep: [6, 104, 132], wet: [100, 76, 44],
    road: '#8f8270', roadEdge: '#5f5545', sky: '#e8fbff', sun: [1.0, 1.0, 1.0], sunDir: [0.2, 0.95, 0.25], haze: [0.62, 0.88, 0.9],
  },
  sunset: {
    sand: [232, 192, 146], dune: [150, 140, 84], shallow: [118, 200, 206], deep: [38, 64, 118], wet: [90, 58, 40],
    road: '#86766a', roadEdge: '#56483f', sky: '#ffc59a', sun: [1.0, 0.78, 0.55], sunDir: [-0.7, 0.5, -0.3], haze: [0.95, 0.62, 0.5],
  },
};
