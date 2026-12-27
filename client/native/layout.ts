export function nativeLayout(width: number): { twoColumn: boolean } {
  const measured = Number.isFinite(width) && width > 0 ? width : 0;
  return { twoColumn: measured >= 560 };
}
