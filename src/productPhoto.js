export async function prepareProductPhoto(file) {
  if (!file || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('This photo format is not supported. Set your camera to save photos as JPEG, then try again.');
  }
  if (file.size > 5 * 1024 * 1024) throw new Error('Choose a photo that is 5 MB or smaller.');

  const sourceUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = sourceUrl;
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error('Could not open this photo on your device. Try saving it as JPG and upload again.'));
    });
    const scale = Math.min(1, 1200 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Image processing is unavailable in this browser.');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    // Seller API accepts at most 180 KB of decoded image data.
    const maxBytes = 160 * 1024;
    let blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', 0.88));
    if (!blob || blob.size > maxBytes) {
      for (let quality = 0.80; quality >= 0.32; quality -= 0.08) {
        blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', quality));
        if (blob && blob.size <= maxBytes) break;
      }
    }

    // Fall back to JPEG if WebP encoding is unavailable or cannot meet the size target.
    if (!blob || blob.size > maxBytes) {
      for (let quality = 0.82; quality >= 0.28; quality -= 0.08) {
        blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
        if (blob && blob.size <= maxBytes) break;
      }
    }
    if (!blob || blob.size > 170 * 1024) {
      throw new Error('This photo could not be compressed enough. Try a closer, smaller or more tightly cropped photo.');
    }
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Could not finish preparing the photo.'));
      reader.readAsDataURL(blob);
    });
  } finally {
    URL.revokeObjectURL(sourceUrl);
  }
}
