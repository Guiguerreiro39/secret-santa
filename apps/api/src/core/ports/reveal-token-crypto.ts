export interface GeneratedRevealToken {
  readonly token: string;
  readonly tokenHash: string;
  readonly tokenEncrypted: string;
}

export interface RevealTokenCryptoPort {
  generateToken: () => GeneratedRevealToken;
  hashToken: (token: string) => string;
  encryptToken: (token: string) => string;
  decryptToken: (encrypted: string) => string;
}
