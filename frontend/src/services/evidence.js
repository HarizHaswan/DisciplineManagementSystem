const MB = 1024 * 1024;
const uploadLimit = 5 * MB;
const maxEdge = 2560;

// An animated PNG must not silently turn into a single frame.
async function animatedPng(file) {
  const data = new DataView(await file.arrayBuffer());
  for (let pos = 8; pos + 12 <= data.byteLength; pos += 12 + data.getUint32(pos)) {
    const type = data.getUint32(pos + 4);
    if (type === 0x6163544c) return true; // acTL
    if (type === 0x49444154) return false; // IDAT
  }
  return true;
}

function hasTransparency(ctx, width, height) {
  // Read in strips to avoid a second full-size pixel buffer on phones.
  for (let y = 0; y < height; y += 128) {
    const { data } = ctx.getImageData(0, y, width, Math.min(128, height - y));
    for (let i = 3; i < data.length; i += 4) if (data[i] !== 255) return true;
  }
  return false;
}

async function compressImage(file) {
  const png = file.type === 'image/png';
  if (file.size < 200 * 1024 || (png && await animatedPng(file))) return file;
  const image = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const canvas = document.createElement('canvas');
  try {
    const ctx = canvas.getContext('2d', { willReadFrequently: png });
    function draw(edge) {
      const scale = Math.min(1, edge / Math.max(image.width, image.height));
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    }
    draw(maxEdge);
    const transparent = png && hasTransparency(ctx, canvas.width, canvas.height);
    const type = transparent ? 'image/png' : 'image/jpeg';
    const encode = () => new Promise(resolve => canvas.toBlob(resolve, type, png ? 0.93 : 0.88));
    let blob = await encode();
    // Only reduce resolution further when the original cannot be uploaded.
    for (const edge of [2048, 1600]) {
      if (file.size <= uploadLimit || !blob || blob.size <= uploadLimit) break;
      if (Math.max(canvas.width, canvas.height) <= edge) continue;
      draw(edge);
      blob = await encode();
    }
    // Avoid another lossy generation for negligible savings.
    if (!blob || blob.type !== type || !blob.size || blob.size >= file.size ||
        (file.size <= uploadLimit && blob.size > file.size * 0.9)) return file;
    const name = png && !transparent ? file.name.replace(/\.png$/i, '.jpg') : file.name;
    return new File([blob], name, { type, lastModified: file.lastModified });
  } finally {
    image.close();
    canvas.width = canvas.height = 0;
  }
}

export async function prepareEvidence(original) {
  const pdf = original.type === 'application/pdf' && /\.pdf$/i.test(original.name);
  const image = (original.type === 'image/jpeg' && /\.jpe?g$/i.test(original.name)) ||
    (original.type === 'image/png' && /\.png$/i.test(original.name));
  if ((!pdf && !image) || !original.size || original.name.length > 180 ||
      original.size > (pdf ? uploadLimit : 20 * MB)) {
    throw new Error('Pilih gambar JPG atau PNG sehingga 20 MB atau PDF sehingga 5 MB.');
  }
  let file = original;
  if (image) {
    try {
      file = await compressImage(original);
    } catch {
      // Retain a valid original when the browser lacks canvas/bitmap support.
      if (original.size > uploadLimit) throw new Error('Gagal memampatkan gambar. Pilih fail lebih kecil.');
    }
  }
  if (file.size > uploadLimit) throw new Error('Gambar masih melebihi 5 MB. Pilih gambar lebih kecil.');
  return { file, originalSize: original.size };
}
