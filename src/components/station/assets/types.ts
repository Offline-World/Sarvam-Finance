export interface ScrollAsset {
  /** 0 to 1, driven by page scroll. Looks right at any value, forwards and backwards. */
  progress(value: number): void;
  dispose(): void;
}
