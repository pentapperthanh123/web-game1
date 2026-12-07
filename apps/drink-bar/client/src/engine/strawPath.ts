/**
 * Takeaway straw body in its own frame (x centered, y down): a flat open top end and a rounded bottom end.
 * The outline only runs down the two sides and around the bottom, so the top end shows no ring.
 */

/** Closed body (fill / clip): square top corners, rounded bottom corners. */
export function buildStrawBodyPath(
  ctx: CanvasRenderingContext2D,
  halfW: number,
  topY: number,
  length: number,
  bottomRadius: number
): void {
  const bottomY = topY + length;
  const r = Math.min(bottomRadius, halfW);
  ctx.beginPath();
  ctx.moveTo(-halfW, topY);
  ctx.lineTo(halfW, topY);
  ctx.lineTo(halfW, bottomY - r);
  ctx.arcTo(halfW, bottomY, halfW - r, bottomY, r);
  ctx.lineTo(-halfW + r, bottomY);
  ctx.arcTo(-halfW, bottomY, -halfW, bottomY - r, r);
  ctx.closePath();
}

/** Outline without the top edge: left side, rounded bottom, right side. */
export function strokeStrawOutline(
  ctx: CanvasRenderingContext2D,
  halfW: number,
  topY: number,
  length: number,
  bottomRadius: number
): void {
  const bottomY = topY + length;
  const r = Math.min(bottomRadius, halfW);
  ctx.beginPath();
  ctx.moveTo(-halfW, topY);
  ctx.lineTo(-halfW, bottomY - r);
  ctx.arcTo(-halfW, bottomY, -halfW + r, bottomY, r);
  ctx.lineTo(halfW - r, bottomY);
  ctx.arcTo(halfW, bottomY, halfW, bottomY - r, r);
  ctx.lineTo(halfW, topY);
  ctx.stroke();
}
