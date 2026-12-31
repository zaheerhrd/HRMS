export interface ElementVerticalBound {
  top: number;
  bottom: number;
}

export interface CanvasPageSlice {
  startY: number;
  endY: number;
  height: number;
}

/**
 * Computes multi-page vertical canvas slices that avoid cutting across
 * atomic DOM blocks (e.g. table rows `tr`, paragraphs, clauses, KPI cards, or signature blocks),
 * honors explicit forced page breaks (`.pdf-page-break-before`), and avoids leaving
 * standalone headings orphaned at the bottom of a page.
 */
export function computeSafePageSlices(params: {
  totalHeightPx: number;
  pageHeightPx: number;
  atomicBounds: ElementVerticalBound[];
  forcedBreaksPx?: number[];
  headingBounds?: ElementVerticalBound[];
  minFillRatio?: number;
  safetyPaddingPx?: number;
}): CanvasPageSlice[] {
  const totalHeight = Math.max(0, Math.round(params.totalHeightPx));
  const pageHeight = Math.max(1, Math.floor(params.pageHeightPx));
  const minFillRatio = params.minFillRatio ?? 0.3;
  const safetyPadding = Math.max(0, Math.round(params.safetyPaddingPx ?? 0));

  if (totalHeight === 0) return [];

  const forcedBreaks = Array.from(
    new Set(
      (params.forcedBreaksPx || [])
        .map((y) => Math.round(y))
        .filter((y) => y > 0 && y < totalHeight)
    )
  ).sort((a, b) => a - b);

  if (totalHeight <= pageHeight && forcedBreaks.length === 0) {
    return [{ startY: 0, endY: totalHeight, height: totalHeight }];
  }

  // Normalize, filter valid heights within the document, and sort top-to-bottom
  const normalizedBounds = params.atomicBounds
    .map((b) => ({
      top: Math.max(0, Math.floor(b.top)),
      bottom: Math.min(totalHeight, Math.ceil(b.bottom)),
    }))
    .filter((b) => b.bottom > b.top && b.bottom <= totalHeight)
    .sort((a, b) => (a.top !== b.top ? a.top - b.top : a.bottom - b.bottom));

  const normalizedHeadings = (params.headingBounds || [])
    .map((b) => ({
      top: Math.max(0, Math.floor(b.top)),
      bottom: Math.min(totalHeight, Math.ceil(b.bottom)),
    }))
    .filter((b) => b.bottom > b.top && b.bottom <= totalHeight)
    .sort((a, b) => a.top - b.top);

  const slices: CanvasPageSlice[] = [];
  let startY = 0;

  while (startY < totalHeight) {
    // Next explicit page break strictly after current startY
    const nextForcedBreak = forcedBreaks.find((y) => y > startY + 2);
    const segmentEnd = nextForcedBreak !== undefined ? Math.min(totalHeight, nextForcedBreak) : totalHeight;
    const remaining = segmentEnd - startY;

    if (remaining <= pageHeight) {
      slices.push({ startY, endY: segmentEnd, height: remaining });
      startY = segmentEnd;
      continue;
    }

    const rawEnd = startY + pageHeight;
    let safeEnd = rawEnd;
    const minAcceptableEnd = startY + Math.floor(pageHeight * minFillRatio);
    let candidateTop = rawEnd;

    // Detect any block whose body (plus safety margin near its bottom edge) would be cut at `rawEnd`,
    // and move the cut strictly to `bound.top`.
    for (const bound of normalizedBounds) {
      const paddedBottom = Math.min(segmentEnd, bound.bottom + safetyPadding);
      if (bound.top < rawEnd && paddedBottom > rawEnd) {
        const blockHeight = bound.bottom - bound.top;
        if (blockHeight <= pageHeight && bound.top > startY) {
          if (bound.top >= minAcceptableEnd) {
            candidateTop = Math.min(candidateTop, bound.top);
          } else if (candidateTop === rawEnd) {
            candidateTop = bound.top;
          }
        }
      }
    }

    // If nested or overlapping bounds still cause `candidateTop` to sit inside another block,
    // step up cleanly to that enclosing/earlier block's top boundary.
    if (candidateTop > startY && candidateTop < rawEnd) {
      let adjusted = candidateTop;
      for (let pass = 0; pass < 4; pass++) {
        let moved = false;
        for (const bound of normalizedBounds) {
          if (bound.top < adjusted && bound.bottom > adjusted && bound.top > startY) {
            const blockHeight = bound.bottom - bound.top;
            if (blockHeight <= pageHeight) {
              adjusted = bound.top;
              moved = true;
            }
          }
        }
        if (!moved) break;
      }
      safeEnd = adjusted;
    }

    // Prevent orphaned heading alone near the bottom of the page
    if (normalizedHeadings.length > 0 && safeEnd > minAcceptableEnd) {
      const orphanAllowance = Math.max(48, Math.floor(pageHeight * 0.1));
      for (let i = normalizedHeadings.length - 1; i >= 0; i--) {
        const h = normalizedHeadings[i];
        if (h.top > minAcceptableEnd && h.bottom <= safeEnd && safeEnd - h.top <= orphanAllowance) {
          safeEnd = h.top;
          break;
        }
      }
    }

    // Guarantee strict forward progress in degenerate cases
    if (safeEnd <= startY) {
      safeEnd = Math.min(segmentEnd, rawEnd);
    }

    slices.push({
      startY,
      endY: safeEnd,
      height: safeEnd - startY,
    });

    startY = safeEnd;
  }

  return slices;
}
