/**
 * Crop only uniformly blank outer margins. No pixel within the retained
 * rectangle is erased, recoloured, feathered or made transparent.
 * An uncertain edge, touching foreground or near-empty image is left intact.
 */
export function cropSolidMargins({ data, width, height }) {
  const unchanged = () => ({ data, width, height, removed: false, offsetX: 0, offsetY: 0 });
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 12 || height < 12 || width * height > 4_000_000 || !data || data.length !== width * height * 4) return unchanged();
  const background = [...data.subarray(0, 4)];
  const transparent = background[3] === 0;
  // Semi-transparent perimeter is not confidently blank.
  if (!transparent && background[3] !== 255) return unchanged();
  const isBlank = index => {
    const i = index * 4;
    if (transparent) return data[i + 3] === 0;
    return data[i] === background[0] && data[i + 1] === background[1]
      && data[i + 2] === background[2] && data[i + 3] === 255;
  };
  // Check every edge pixel. Exact matching deliberately favours keeping extra
  // whitespace over mistaking a very pale bottle or shadow for background.
  for (let x = 0; x < width; x++) if (!isBlank(x) || !isBlank((height - 1) * width + x)) return unchanged();
  for (let y = 0; y < height; y++) if (!isBlank(y * width) || !isBlank(y * width + width - 1)) return unchanged();
  let left = width, right = -1, top = height, bottom = -1, content = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (isBlank(y * width + x)) continue;
    left = Math.min(left, x); right = Math.max(right, x);
    top = Math.min(top, y); bottom = Math.max(bottom, y); content++;
  }
  if (content < Math.max(32, width * height * .005) || right - left < 3 || bottom - top < 3) return unchanged();
  const pad = Math.max(8, Math.ceil(Math.max(width, height) * .03));
  left = Math.max(0, left - pad); right = Math.min(width - 1, right + pad);
  top = Math.max(0, top - pad); bottom = Math.min(height - 1, bottom + pad);
  const croppedWidth = right - left + 1, croppedHeight = bottom - top + 1;
  if (croppedWidth === width && croppedHeight === height) return unchanged();
  const output = new Uint8ClampedArray(croppedWidth * croppedHeight * 4);
  for (let y = 0; y < croppedHeight; y++) {
    const start = ((top + y) * width + left) * 4;
    output.set(data.subarray(start, start + croppedWidth * 4), y * croppedWidth * 4);
  }
  return { data: output, width: croppedWidth, height: croppedHeight, removed: true, offsetX: left, offsetY: top };
}

// Compatibility for prior imports. This no longer removes any background pixels.
export const removeSolidBackground = cropSolidMargins;
