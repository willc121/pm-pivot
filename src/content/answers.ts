import { vo2max } from "./garmin";

/**
 * Four questions Will asked Claude on December 24, 2026, on Opus 5.6: once through his own server, once through Strava's
 * connector. The answers are quotes, shortened by cutting only. Don't reword them.
 */
export const answers = {
  years: {
    question: "How has what I do changed over the years?",
    tool: "get_activities",
    mine: "You were mostly a runner through 2019, then cycling led from 2020 to 2022. Running has led again since 2023 and hit a high of 204 runs and 1,194 miles in 2026.",
    note: "Strava’s said the same.",
  },
  boston: {
    question: "How did my marathon go?",
    mine: "You ran 26.45 miles in 3:49:56, an 8:42 per mile pace. I can’t tell how you paced it or whether you faded, because this Garmin connection doesn’t give me splits.",
    strava:
      "You ran Boston in 3:49:56 by your watch. You faded late, averaging about 8:04 per mile through mile 16 and 9:39 for miles 17 to 26.",
  },
  fitness: {
    question: "What’s my VO2 max?",
    tool: "get_vo2max",
    // Not a quote. This one is worked out from the same data the chart draws.
    mine: vo2max,
  },
  load: {
    question: "Am I overtraining?",
    mine: "It doesn’t look like it: your last 7 days of training load match your four-week average, and Garmin rates your HRV as balanced. The thing to watch is that your HRV is near the bottom of your usual range.",
    strava:
      "I can’t tell for sure, because the Strava data I can see has no sleep, resting heart rate, HRV, or soreness, but your training log doesn’t point to it.",
  },
};
