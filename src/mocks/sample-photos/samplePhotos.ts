/**
 * Generates clean bundled JPEG blobs via canvas (or SVG fallback) for the Demo panel
 * "Fill sample data" action so sample photos render reliably in Konva and React-PDF.
 */
export async function createSamplePhotoBlob(
  title: string,
  subtitle: string,
  accentHex = '#C2185B'
): Promise<Blob> {
  if (typeof document !== 'undefined') {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 960;
      canvas.height = 640;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#F5F6F8';
        ctx.fillRect(0, 0, 960, 640);

        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = '#E3E5EA';
        ctx.lineWidth = 4;
        ctx.fillRect(36, 36, 888, 568);
        ctx.strokeRect(36, 36, 888, 568);

        ctx.fillStyle = accentHex;
        ctx.fillRect(36, 36, 888, 72);

        ctx.fillStyle = '#FFFFFF';
        ctx.font = '700 28px Inter, sans-serif';
        ctx.fillText(`SME SITE VISIT · ${title.toUpperCase()}`, 64, 82);

        ctx.fillStyle = '#1D1F24';
        ctx.font = '600 26px Inter, sans-serif';
        ctx.fillText(subtitle, 64, 180);

        // Simple building / warehouse illustration
        ctx.strokeStyle = '#626873';
        ctx.lineWidth = 3;
        ctx.strokeRect(120, 240, 720, 260);
        ctx.fillStyle = '#FBE9F0';
        ctx.fillRect(140, 260, 200, 140);
        ctx.fillRect(370, 260, 200, 140);
        ctx.fillRect(600, 260, 220, 220);

        ctx.fillStyle = '#1D1F24';
        ctx.font = '500 18px Inter, sans-serif';
        ctx.fillText('Sample field inspection evidence image', 64, 548);

        const blob = await new Promise<Blob | null>((res) =>
          canvas.toBlob((b) => res(b), 'image/jpeg', 0.8)
        );
        if (blob) return blob;
      }
    } catch {
      // fallback below
    }
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="640"><rect width="100%" height="100%" fill="#F5F6F8"/><rect x="36" y="36" width="888" height="568" fill="#FFFFFF" stroke="#E3E5EA" stroke-width="4"/><rect x="36" y="36" width="888" height="72" fill="${accentHex}"/><text x="64" y="82" font-family="sans-serif" font-size="28" font-weight="bold" fill="#FFFFFF">${title}</text><text x="64" y="180" font-family="sans-serif" font-size="24" fill="#1D1F24">${subtitle}</text></svg>`;
  return new Blob([svg], { type: 'image/svg+xml' });
}
