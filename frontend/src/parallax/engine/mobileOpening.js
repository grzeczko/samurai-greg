export function mobileArtworkUrl(src, [, , width, height], profile) {
  if (width * height < 1_000_000) return src;
  const directory = profile === 'balanced' || profile === 'low' ? `mobile-${profile}` : 'mobile';
  return `/parallax/${directory}/` + src.split('/').at(-1);
}
