export const PHOTO_LAYOUTS = [
  { id: 'single', name: '1 Photo', desc: 'Full-width featured photo', slots: 1 },
  { id: 'pair', name: '2 Photos', desc: 'Side-by-side photos', slots: 2 },
  { id: 'four', name: '4 Photos', desc: 'Two-by-two photo grid', slots: 4 },
  { id: 'classic', name: 'Classic Frame', desc: 'One featured photo', slots: 1 },
  { id: 'magazine', name: 'Magazine Collage', desc: 'Large photo with side images', slots: 3 },
  { id: 'grid', name: 'Photo Grid', desc: 'Balanced multi-photo grid', slots: 5 },
  { id: 'minimal', name: 'Minimal Frame', desc: 'Clean white gallery', slots: 5 },
  { id: 'collage', name: 'Premium Collage', desc: 'Mixed-size editorial layout', slots: 3 },
] as const;

export type PhotoLayout = typeof PHOTO_LAYOUTS[number]['id'];

export function fixedPhotoCount(layout?: PhotoLayout) {
  switch (layout) {
    case 'single': return 1;
    case 'pair': return 2;
    case 'four': return 4;
    default: return 0;
  }
}
