import CryptoJS from "crypto-js";

/**
 * Encrypts, decrypts and compares text using AES-256-CBC with a PBKDF2-derived
 * key.
 *
 * Same algorithm every service of the platform keeps, reimplemented rather
 * than imported: the
 * services are independent and must not be able to decrypt each other's
 * secrets, even though they encrypt the same way.
 */
export default class CryptoUtils {
    private static readonly KEY_SIZE = 256 / 32;
    private static readonly ITERATIONS = 10000;

    /**
     * Encrypts a given text using AES encryption with a provided password.
     * @param text - The plaintext string to encrypt.
     * @param password - The password used for encryption.
     * @returns A Base64-encoded string containing the IV and the encrypted ciphertext.
     */
    public static encryptText(text: string, password: string): string {
        const iv = CryptoJS.lib.WordArray.random(16);
        const key = this.generateKey(password, iv);

        const encrypted = CryptoJS.AES.encrypt(text, key, {
            iv,
            mode: CryptoJS.mode.CBC,
            padding: CryptoJS.pad.Pkcs7,
        });

        return CryptoJS.enc.Base64.stringify(iv.concat(encrypted.ciphertext));
    }

    /**
     * Decrypts a Base64-encoded AES-encrypted text using the provided password.
     * @param encryptedText - The encrypted Base64-encoded string.
     * @param password - The password used for decryption.
     * @returns The decrypted plaintext string.
     */
    public static decryptText(encryptedText: string, password: string): string {
        const { iv, ciphertext } = this.extractIVAndCiphertext(encryptedText);
        const key = this.generateKey(password, iv);

        const cipherParams = CryptoJS.lib.CipherParams.create({ ciphertext });

        const decrypted = CryptoJS.AES.decrypt(cipherParams, key, {
            iv,
            mode: CryptoJS.mode.CBC,
            padding: CryptoJS.pad.Pkcs7,
        });

        return decrypted.toString(CryptoJS.enc.Utf8);
    }

    /**
     * Generates an encryption key using PBKDF2.
     * @param password - The password used for encryption/decryption.
     * @param iv - The initialization vector.
     * @returns The derived key.
     */
    private static generateKey(password: string, iv: CryptoJS.lib.WordArray): CryptoJS.lib.WordArray {
        return CryptoJS.PBKDF2(password, iv, {
            keySize: this.KEY_SIZE,
            iterations: this.ITERATIONS,
        });
    }

    /**
     * Extracts the IV and ciphertext from a Base64-encoded string.
     * @param encryptedText - The encrypted Base64-encoded string.
     * @returns An object containing the IV and ciphertext.
     */
    private static extractIVAndCiphertext(encryptedText: string): {
        iv: CryptoJS.lib.WordArray;
        ciphertext: CryptoJS.lib.WordArray;
    } {
        const encryptedData = CryptoJS.enc.Base64.parse(encryptedText);

        return {
            iv: CryptoJS.lib.WordArray.create(encryptedData.words.slice(0, 4)),
            ciphertext: CryptoJS.lib.WordArray.create(encryptedData.words.slice(4)),
        };
    }
}
