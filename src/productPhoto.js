export async function prepareProductPhoto(file) {
  if (!file || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Choose a JPEG, PNG or WebP shoe photo.');
  }
  if (file.size > 5 * 1024 * 1024) throw new Error('Choose a photo that is 5 MB or smaller.');

  const sourceUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = sourceUrl;
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error('Could not read that photo. Try another image.'));
    });

    const backgroundModule = await import(/* @vite-ignore */ 'https://cdn.jsdelivr.net/npm/@imgly/background-removal@1.7.0/+esm');
    const removeBackground = backgroundModule.default || backgroundModule.removeBackground;
    if (typeof removeBackground !== 'function') throw new Error('Automatic background removal could not start. Please try again.');
    const transparent = await removeBackground(file, { model: 'small' });
    if (!transparent || transparent.type !== 'image/png') throw new Error('The background remover could not prepare this photo.');

    const processedUrl = URL.createObjectURL(transparent);
    try {
      const cutout = new Image();
      cutout.src = processedUrl;
      await new Promise((resolve, reject) => {
        cutout.onload = resolve;
        cutout.onerror = () => reject(new Error('Could not prepare the transparent shoe image.'));
      });
      const scale = Math.min(1, 1200 / Math.max(cutout.naturalWidth, cutout.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(cutout.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(cutout.naturalHeight * scale));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Image processing is unavailable in this browser.');
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(cutout, 0, 0, canvas.width, canvas.height);

      let blob = null;
      for (let quality = 0.9; quality >= 0.42; quality -= 0.08) {
        blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', quality));
        if (blob && blob.size <= 180 * 1024) break;
      }
      if (!blob || blob.size > 180 * 1024) {
        throw new Error('This photo could not be compressed below 180 KB. Choose a clearer, tighter-cropped photo.');
      }
      return await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Could not finish preparing the photo.'));
        reader.readAsDataURL(blob);
      });
    } finally {
      URL.revokeObjectURL(processedUrl);
    }
  } finally {
    URL.revokeObjectURL(sourceUrl);
  }
}
