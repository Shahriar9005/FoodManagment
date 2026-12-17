import crypto from 'crypto';
import QRCode from 'qrcode';

export class QrService {
  /**
   * Generates a cryptographically secure random token with 256-bit entropy.
   * Completely unguessable, never using predictable sequences, IDs, or timestamps.
   */
  static generateSecureToken(): string {
    return 'QRM_' + crypto.randomBytes(32).toString('hex');
  }

  /**
   * Generates a QR Code Image Data URL (data:image/png;base64,...)
   * Embedded content is the unique token or redemption URL.
   */
  static async generateQrDataUrl(token: string): Promise<string> {
    try {
      return await QRCode.toDataURL(token, {
        errorCorrectionLevel: 'H', // High error correction for reliable camera scans in cafeteria lighting
        margin: 2,
        scale: 8,
        color: {
          dark: '#0f172a', // Deep slate for sharp camera contrast
          light: '#ffffff',
        },
      });
    } catch (err) {
      console.error('[QR] Failed to generate QR data URL:', err);
      throw new Error('QR code generation failed');
    }
  }

  /**
   * Generates SVG string for lightweight vector rendering if needed.
   */
  static async generateQrSvg(token: string): Promise<string> {
    return await QRCode.toString(token, {
      type: 'svg',
      errorCorrectionLevel: 'H',
      margin: 1,
    });
  }
}
