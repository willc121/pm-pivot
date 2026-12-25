/**
 * The photo behind the opening and the ending. To use another one, change this file and the pictures it names,
 * and the homepage's share image, public/og-home.jpg.
 *
 * Caleb Riston took this one and released it as CC0, so it's free to use without a credit:
 * https://commons.wikimedia.org/wiki/File:Rainier20200906.jpg
 * Only its light and color are changed here.
 */
export const photo = {
  subject: "Mount Rainier",
  alt: "Mount Rainier at sunset, the last light on its summit and dark foothills below.",
  /** The same photo as the light goes, in order. They share their crops, so each one can fade into the next. */
  lights: ["opening", "dusk", "night"],
  file: (light: "opening" | "dusk" | "night", crop: "wide" | "tall", width: number) =>
    `/rainier/${light}-${crop}-${width}.avif`,
  /**
   * Widths each crop comes in, its width over its height, and its peak in percent from the top left.
   * `preview` is a tiny copy of the opening that shows until the real one arrives.
   */
  wide: {
    widths: [1600, 2880, 3840],
    ratio: 1.6,
    peak: [60, 46],
    preview:
      "data:image/webp;base64,UklGRpYCAABXRUJQVlA4IIoCAADQEwCdASqAAFAAPmEoj0UkLaEYaq0M2AYEsoBovCzHdu8Gs4MSXtLDr5NudduP4imk2otfLuaCpEFlfHwlrb2Ep5M9n0wbwBtBeuC3f1s3jdd8TL/z4UCIul32kH5w5y5ajQBg49p33DZNJQgXWuwzGm5sbGfvRqPJxFYRibLO+Z8XzfFNTzp09OtWpNmPxmUmqwWItul5w9KfeWFvV8yHWIVmTg4RQAD++iSf4MF8Wm2JZrpWnI+2DswQoz/7WTBDQ92CFQFOICcrwKU8lETGwxF1fJCj1LQRNztRCID0rpPZcx8He4DBXx3JxxqBy4xdNTszbAOLbMRHWp0/VPRC5i7RDRWYq2WmKtfm4ShskWmwjUSqc0nqFXarhV1+Y1tAlDTG7Rhi+ZFgwmih7p1Ai8vC5RD0PIaxDFpmiZ4ZnyXYsch6xSlpPZqOvy6IaRoHgqRNkT2wHrUlkWrQy6E3lVoNcRynYzLSSCqOe0DhBy24XYHmQV8sjd+2htEFSXmH07kMCXZxRFu8XCIiGkwzzP34lWznFaCPkMHcYDfoVijRXdlTzGEVruMK7PvVVYQ1OZQaHpb/hnLwYvnbMz5dz5pMyI/fIWNhiVnc/rVK5dPTYBywKHmurl3ctoe1AWMIF6bPsAHZ5bLsqNQigBym+9jzCc9oTIwkZoHD8Rnh808wCrb3T46MPXR6cW1t8h/pLTyE+Iu5Qx1GgyTphYEo3Empnctk9XCQvvGQVbnmVlBNrrOl7THylBUEykmGPhb46Ihzpt8X2g6ofXqTaCsc4oXlwFnNGlvLygJcA91pysi9JV9QGbZZLyaDNrq9B5/NjNIT79Zn+ZEBQoI0gHTbcpuy8SIrKmAAAA==",
  },
  /** For screens at least as tall as 4:5. */
  tall: {
    widths: [780, 1170],
    ratio: 0.462,
    peak: [52, 39],
    preview:
      "data:image/webp;base64,UklGRqwBAABXRUJQVlA4IKABAADQDACdASowAGgAPmEoj0WkIqEYaL4AQAYEsoBkogCTwNXpurVOB01ie0fB7LU80md9tJ4xYgegdrrynK/shNKTGcuzkrx+sHGdJFbTpfVfvqiBj9o4/XzBPL4wh3HqDrpbKREgZEucyXL2jhVmmQAA/vp8D3aOke2GhJuYGBROFxSDwx+6T2VpZSmb1H03GgJkQWiNfQC2NJuSi0UxteuyMTdl9XugOLZw1HTT2P9Y1k2Y03JnqhQYP1P24qwNTHegd0YtmGC5PVBn9/ppkoPbq4AAMRNo3ilZkthMHdxFeW4itylgJSLAbnDN/pkUs6YzG+1cWGtyeJgN6HsdlDwMTbvuezpMX7CjT/Niw2+EuV7m6v4g8+5LyIyeIz6w+CA2nhAnhqPgrjCuE5mZ5bEwhtdlKP/0g7AbajEKE+nwKMO/7hT22YXH2KYZNKw2d8zlSbP9EBzU9imd9trdTooRfpP134T5zlrV/hYsDGh8yIctVKcNLTmODH9oP2YX+sfGw+alDnnNJX1HpGbtRFX+/VJmhQ3S1shVgRMuBZAAAA==",
  },
} as const;
