import { put } from '@vercel/blob';
import { randomUUID } from 'node:crypto';
import { requireAdmin } from '../../lib/adminAuth.js';

const MAX_BYTES = 2 * 1024 * 1024;
const TYPES = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp'
};

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!requireAdmin(req, res)) return;
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  try {
    const mimeType = String(req.body?.mimeType || '').toLowerCase();
    const extension = TYPES[mimeType];
    const encoded = String(req.body?.data || '');
    if (!extension || !encoded || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) {
      return res.status(400).json({ error: 'Choose a JPEG, PNG or WebP image.' });
    }
    const bytes = Buffer.from(encoded, 'base64');
    if (!bytes.length || bytes.length > MAX_BYTES) {
      return res.status(413).json({ error: 'Images must be 2 MB or smaller.' });
    }
    const validImage = mimeType === 'image/jpeg' ? bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
      : mimeType === 'image/png' ? bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
      : mimeType === 'image/webp' ? bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP'
      : false;
    if (!validImage) return res.status(400).json({ error: 'The selected file is not a valid supported image.' });
    const blob = await put(`products/${randomUUID()}.${extension}`, bytes, {
      access: 'public',
      addRandomSuffix: true,
      contentType: mimeType,
      cacheControlMaxAge: 31536000
    });
    return res.status(201).json({ url: blob.url, pathname: blob.pathname });
  } catch (error) {
    console.error('Product image upload error:', error);
    return res.status(500).json({ error: 'Image upload failed. Please try again.' });
  }
}
