/**
 * How the wall of quotes comes together, in screens of scrolling. Nothing about it depends on anything but the scroll
 * position, so it runs backwards too.
 */
export const flight = {
  /** What came before was made up. Then, this is real. */
  madeUp: { from: 0.14, to: 1.16 },
  real: { from: 0.42, to: 1.16 },
  /** The demo's letters go. */
  gone: { from: 0.4, to: 0.92 },
  /** The first one arrives alone, and stays a moment. */
  lead: { from: 0.42, to: 0.94 },
  /** A few more, then dozens, faster and faster, until every one is in its place. */
  few: { from: 1.08, to: 1.98 },
  dozens: { from: 1.42, to: 2.66 },
  /** The camera backs off until the whole wall is in view. */
  back: { from: 2.32, to: 2.88 },
  told: { from: 2.74, to: 3.44 },
  /** The wall goes dark, and the last one comes forward alone. */
  finale: { from: 3.44, to: 3.8 },
  /** The page goes on to the data. */
  end: 4.06,
};

/** When it stands still: the first quote, the whole wall, and the last quote. Getting there takes that many seconds. */
export const rests = [
  { from: flight.lead.to, to: flight.few.from, takes: 1.6 },
  { from: flight.back.to, to: flight.told.to, takes: 2.6 },
  { from: flight.finale.to, to: flight.end, takes: 1.3 },
];
