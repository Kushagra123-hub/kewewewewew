/**
 * Utility for LSB Steganography.
 * Hides byte arrays in the Least Significant Bits of pixel data.
 * Skips the Alpha channel (index % 4 === 3) to prevent browser-specific corruption.
 */

const MAGIC = new TextEncoder().encode("KSB1"); // New Magic signature for KSB Crypt

export async function hideDataInImage(
  imageFile: File,
  payload: Uint8Array,
  fileName: string
): Promise<Blob> {
  const img = await loadImage(imageFile);
  
  // Prepare full payload bundle
  const nameBytes = new TextEncoder().encode(fileName);
  const dataLen = payload.byteLength;
  
  // Total size: MAGIC(4) + NAME_LEN(1) + NAME(N) + DATA_LEN(4) + DATA(M)
  const fullPayload = new Uint8Array(4 + 1 + nameBytes.length + 4 + dataLen);
  let offset = 0;
  fullPayload.set(MAGIC, offset); offset += 4;
  fullPayload[offset] = nameBytes.length; offset += 1;
  fullPayload.set(nameBytes, offset); offset += nameBytes.length;
  
  const lenView = new DataView(new ArrayBuffer(4));
  lenView.setUint32(0, dataLen);
  fullPayload.set(new Uint8Array(lenView.buffer), offset); offset += 4;
  fullPayload.set(payload, offset);

  const bitsNeeded = fullPayload.length * 8;
  
  // ADVANCED: Calculate required dimensions for auto-upscaling
  // We use 3 bits per pixel (1 bit per RGB channel)
  const pixelsNeeded = Math.ceil(bitsNeeded / 3) + 100; // adding small buffer
  const currentPixels = img.width * img.height;

  let targetWidth = img.width;
  let targetHeight = img.height;

  if (pixelsNeeded > currentPixels) {
    // We need to upscale. Maintain aspect ratio.
    const scaleFactor = Math.sqrt(pixelsNeeded / currentPixels);
    targetWidth = Math.ceil(img.width * scaleFactor);
    targetHeight = Math.ceil(img.height * scaleFactor);
    console.log(`Auto-upscaling image to ${targetWidth}x${targetHeight} to fit secret.`);
  }

  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  
  // High quality draw for upscaling
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  const imageData = ctx.getImageData(0, 0, targetWidth, targetHeight);
  const pixels = imageData.data;

  // BitsAvailable check after possible resize
  const totalChannelsAvailable = (pixels.length / 4) * 3;
  const bitsAvailable = totalChannelsAvailable * 1;

  if (bitsNeeded > bitsAvailable) {
    // This should theoretically not happen after the resize calculation above
    throw new Error(`Critical capacity error. Image enhancement failed.`);
  }

  // Embed bits (1 bit per RGB channel, skip Alpha)
  let bitIndex = 0;
  for (let i = 0; i < pixels.length && bitIndex < bitsNeeded; i++) {
    // Skip Alpha channel (every 4th byte: index 3, 7, 11...)
    if (i % 4 === 3) continue;

    const bytePos = bitIndex >> 3;
    const bitPosInByte = bitIndex & 7;
    
    // Get 1 bit from the payload (Most Significant Bit first)
    const bit = (fullPayload[bytePos] >> (7 - bitPosInByte)) & 1;
    
    // Replace the Least Significant Bit
    pixels[i] = (pixels[i] & 0xFE) | bit;
    bitIndex++;
  }

  ctx.putImageData(imageData, 0, 0);
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob!), "image/png");
  });
}

export async function extractDataFromImage(imageFile: File): Promise<{ data: Uint8Array; fileName: string }> {
  const img = await loadImage(imageFile);
  const canvas = document.createElement("canvas");
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0);

  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const pixels = imageData.data;

  // Faster extraction: Collect all LSBs from RGB channels first
  // We skip Alpha (every 4th byte)
  const totalRgbChannels = (pixels.length / 4) * 3;
  const bitBuffer = new Uint8Array(Math.ceil(totalRgbChannels / 8));
  
  let bitIdx = 0;
  for (let i = 0; i < pixels.length; i++) {
    if (i % 4 === 3) continue; // Skip Alpha
    
    const bit = pixels[i] & 1;
    const bytePos = bitIdx >> 3; // bitIdx / 8
    const bitPos = bitIdx & 7;  // bitIdx % 8
    
    if (bit === 1) {
      bitBuffer[bytePos] |= (1 << (7 - bitPos));
    }
    bitIdx++;
  }

  const getByte = (offset: number) => bitBuffer[offset];

  // 1. Check Magic
  const magic = bitBuffer.slice(0, 4);
  if (new TextDecoder().decode(magic) !== "KSB1") {
    throw new Error("No KSB Crypt vault found in this image. Ensure it is a valid PNG from this app.");
  }

  let byteOffset = 4;

  // 2. File Name Length
  const nameLen = getByte(byteOffset); byteOffset += 1;

  // 3. File Name
  const nameBytes = bitBuffer.slice(byteOffset, byteOffset + nameLen);
  byteOffset += nameLen;
  const fileName = new TextDecoder().decode(nameBytes);

  // 4. Data Length
  const dataLenBytes = bitBuffer.slice(byteOffset, byteOffset + 4);
  byteOffset += 4;
  const dataLen = new DataView(dataLenBytes.buffer).getUint32(0);

  // 5. Encrypted Data
  const data = bitBuffer.slice(byteOffset, byteOffset + dataLen);

  return { data, fileName };
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => reject(new Error("Failed to load image. Ensure it is a valid image file."));
    img.src = url;
  });
}

