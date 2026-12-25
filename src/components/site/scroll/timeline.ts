import type { Frame } from "../frame";

/** Somewhere worth stopping. Positions are in screens from the top of the page. */
export type Moment = {
  at: number;
  /** It looks finished from here to there. */
  from: number;
  to: number;
  /** How many seconds it takes to get here from the one before. */
  takes: number;
  /** Nothing moves while it looks finished, so there's no need to spend time on it. */
  still?: boolean;
  /** It's something to read, and the page scrolls through it as usual. */
  reads?: boolean;
};

/** Getting past something that stands still takes this long. In seconds. */
const PASS = 0.12;

/** The way from one moment to the next: the places it goes through, and how many seconds it takes to get to each. */
export function wayBetween(a: Moment, b: Moment) {
  const leaves = a.still ? a.to : a.at;
  const arrives = b.still ? b.from : b.at;
  // Something to read is left at its end.
  const start = a.reads ? a.to : a.at;
  const places = [
    { at: start, takes: 0, still: false },
    { at: Math.max(start, leaves), takes: PASS, still: true },
    { at: arrives, takes: b.takes, still: false },
    { at: b.at, takes: PASS, still: true },
  ];
  return places.filter(({ at }, i) => !i || at - places[i - 1].at > 1e-3);
}

export type Timeline = ReturnType<typeof createTimeline>;

/**
 * On a touch screen the moments are this far apart, in screens, because a finger drags the page along with it. Any closer
 * and a hard swipe could pass two of them. Any further and a soft one wouldn't get to the next.
 */
const APART = 1.25;

/**
 * When a story's moments come as the page scrolls. The first one is the top of the page, and what comes after the story
 * starts at `end`. With a wheel they're as far apart on the page as they are here.
 */
export function createTimeline(moments: readonly Moment[], end: number) {
  const last = moments.length - 1;
  /** Each way takes the same room on a touch screen, and this is how far through it each place is. */
  const ways = moments.slice(1).map((moment, i) => {
    const way = wayBetween(moments[i], moment);
    const whole = way.reduce((sum, { takes }) => sum + takes, 0);
    let time = 0;
    return way.map(({ at, takes }) => ({ at, part: (time += takes) / whole }));
  });
  // What comes after moves with the page. It only starts to come in a screen before it's there, so the rest goes quickly.
  ways.push([
    { at: moments[last].at, part: 0 },
    { at: end - 1, part: 1 - 1 / APART },
    { at: end, part: 1 },
  ]);
  /** The two places on either side of one, on its way to the next moment. */
  const around = (i: number, reached: (place: { at: number; part: number }) => boolean) => {
    const next = Math.max(1, ways[i].findIndex(reached));
    return [ways[i][next - 1], ways[i][next]];
  };
  return {
    moments,
    /** How far the page has to scroll to get to one of the moments. */
    where: (i: number, touch: boolean) => (touch ? i * APART : moments[i].at),
    /** Where the story is once a touch screen has scrolled this far. */
    read(scroll: number) {
      const i = Math.max(0, Math.min(last, Math.floor(scroll / APART)));
      const into = scroll / APART - i;
      if (into >= 1 || into < 0) return into < 0 ? scroll : end + (into - 1) * APART;
      const [a, b] = around(i, ({ part }) => part >= into);
      return a.at + ((b.at - a.at) * (into - a.part)) / (b.part - a.part);
    },
    /** How far a touch screen has to scroll to get somewhere in the story. */
    find(at: number) {
      const i = moments.findLastIndex((moment) => moment.at <= at);
      const [a, b] = around(i, (place) => place.at >= at);
      return (i + a.part + ((b.part - a.part) * (at - a.at)) / (b.at - a.at)) * APART;
    },
    /** Where the story ends. */
    end: { wheel: end, touch: (last + 1) * APART },
  };
}

/**
 * Plays a story on a touch screen. A swipe moves the page faster than anyone can follow, so the story goes at its own pace
 * and catches up. Slower fingers move it by hand. Everyone who asks during a frame gets the same answer.
 */
export function createPlayer({ moments, read }: Timeline) {
  /** How far the page has come, and how much of that has been played. Every way is 1 long. */
  let [page, played, seen] = [0, 0, -Infinity];
  const last = moments.length - 1;
  return ({ now, dt, scroll, height }: Frame) => {
    if (now === seen) return read(played * APART);
    const goal = scroll / height / APART;
    // Links and the Back button go straight there. After the story, the page moves by itself.
    const cut = now - seen > 500 || Math.abs(goal - page) > 0.7 || Math.min(goal, played) >= last;
    [page, seen] = [goal, now];
    // It's never far behind, even when the whole page goes by.
    played = cut ? goal : Math.max(goal - 1.3, Math.min(goal + 1.3, played));
    const far = goal - played;
    const next = Math.max(1, Math.min(last, far > 0 ? Math.floor(played + 1e-3) + 1 : Math.ceil(played - 1e-3)));
    // Another swipe finishes this one quickly.
    const waiting = far > 0 ? goal > next + 0.03 : goal < next - 1.03;
    const pace = (waiting ? 5 : 1.2) / moments[next].takes;
    played += Math.sign(far) * Math.min(Math.abs(far), Math.min(pace, Math.abs(far) * 8) * dt);
    return read(played * APART);
  };
}
