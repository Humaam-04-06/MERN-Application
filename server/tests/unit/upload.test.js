import { describe, expect, it } from 'vitest';
import {
  MAX_IMAGE_BYTES,
  validateImageBuffer,
} from '../../src/middleware/upload.js';

// Minimal valid 1x1 PNG binary
const VALID_PNG_BUFFER = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex'
);

// Minimal JPEG SOI + APP0 header bytes
const VALID_JPEG_BUFFER = Buffer.from(
  'ffd8ffe000104a46494600010101004800480000ffd9',
  'hex'
);

describe('upload magic-byte image validation (unit)', () => {
  it('accepts genuine PNG and JPEG buffers within size limit', async () => {
    const png = await validateImageBuffer(VALID_PNG_BUFFER);
    expect(png).toEqual({ ext: 'png', mime: 'image/png' });

    const jpg = await validateImageBuffer(VALID_JPEG_BUFFER);
    expect(jpg).toEqual({ ext: 'jpg', mime: 'image/jpeg' });
  });

  it('rejects disguised executables, SVG XSS payloads, empty buffers, and oversized files', async () => {
    const exeSpoof = Buffer.from('MZ\x90\x00\x03\x00\x00\x00fake-png-content');
    await expect(validateImageBuffer(exeSpoof)).rejects.toThrow(/image/i);

    const svgXss = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    await expect(validateImageBuffer(svgXss)).rejects.toThrow(/image/i);

    await expect(validateImageBuffer(Buffer.alloc(0))).rejects.toThrow();

    const oversized = Buffer.alloc(MAX_IMAGE_BYTES + 1);
    VALID_PNG_BUFFER.copy(oversized, 0);
    await expect(validateImageBuffer(oversized)).rejects.toThrow(/size|large/i);
  });
});
