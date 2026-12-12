export const BACKGROUNDS = {
  landing: {
    src: '/src/assets/images/hero_amalfi_coast_1797079183656.jpg',
    alt: 'Positano and the Amalfi Coast at golden hour sunset overlooking a deep navy Mediterranean bay',
    fallbackGradient: 'radial-gradient(circle at 20% 20%, #1d4e7a 0%, #0b1424 60%, #1a120b 100%)',
  },
  auth: {
    src: '/src/assets/images/bg_kyoto_twilight_1797079183880.jpg',
    alt: 'Historic Kyoto Higashiyama lantern-lit wooden lane at twilight',
    fallbackGradient: 'radial-gradient(circle at 75% 25%, #1e3a5f 0%, #0b1424 65%, #161024 100%)',
  },
  dashboard: {
    src: '/src/assets/images/bg_swiss_alps_1797079184661.jpg',
    alt: 'Scenic alpine railway crossing a stone viaduct over a turquoise Swiss mountain lake at dawn',
    fallbackGradient: 'radial-gradient(circle at 30% 25%, #154d63 0%, #0b1424 65%, #0f1c2e 100%)',
  },
  tripRoom: {
    src: '/src/assets/images/bg_mediterranean_terrace_1797079184757.jpg',
    alt: 'Sunlit stone Mediterranean terrace overlooking an ocean blue Aegean bay',
    fallbackGradient: 'radial-gradient(circle at 60% 20%, #1a4d7c 0%, #0b1424 65%, #121c2d 100%)',
  },
  budgetAndRecs: {
    src: '/src/assets/images/bg_tokyo_skyline_1797079185040.jpg',
    alt: 'Tokyo Bay waterfront skyline reflecting sunset amber and deep navy blue at twilight',
    fallbackGradient: 'radial-gradient(circle at 40% 20%, #2a3d66 0%, #0b1424 65%, #1c1512 100%)',
  },
  adminAndProfile: {
    src: '/src/assets/images/bg_nordic_fjord_1797079185076.jpg',
    alt: 'Calm Nordic fjord boathouse on mirror-like deep navy waters at morning mist',
    fallbackGradient: 'radial-gradient(circle at 50% 20%, #1d3c52 0%, #0b1424 70%, #0d1626 100%)',
  },
} as const;

export type BackgroundKey = keyof typeof BACKGROUNDS;
