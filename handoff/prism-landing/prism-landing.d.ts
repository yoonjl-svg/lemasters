export type PrismLandingOptions = {
  /** The mounted #table. Its own CSS paints the background. */
  table: HTMLElement
  /** Use the game's existing raw title.svg string. */
  titleSvg: string
  /** Omit to stay silent. */
  soundOn?: () => boolean
}

/** Starts the intro and returns a synchronous, idempotent stop function. */
export declare function playPrismLanding(options: PrismLandingOptions): () => void

