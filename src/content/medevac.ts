/** Every word of the part of MEDEVAC C2 where the plane breaks down. Its times are in components/site/stage/plans.ts. */
export const decision = {
  skip: "Skip to when the plane breaks down",
  note: "Simulated exercise",
  ask: "Now say the plane coming for the patient needs a two-hour repair. What would you do?",
  situation:
    "The patient can leave Maymana at 1125Z. Only the hospital at Bagram can do the next operation, and the surgeon wants them there by 1540Z, five hours from now. There’s no spare plane, but two Black Hawks are ready to go.",
  plans: {
    wait: "Wait for the plane",
    there: "Fly the Black Hawks to Bagram",
    halfway: "Meet two other Black Hawks halfway",
  },
  /** Next to the clock, before whoever has the patient. The second one is for the hospital. */
  patient: ["Patient with", "Patient is at"],
  /** What the two numbers are. */
  hospital: "to get the patient to the hospital",
  without: "without a helicopter at Maymana",
  /** How often the patient changes hands. */
  hands: ["The patient changes hands", { 2: "twice", 3: "three times" }] as const,
  answer: "All three get the patient there in time. Waiting looks best, because Maymana keeps its helicopters.",
  crews: "Crews call this a tail-to-tail.",
  print:
    "Black Hawks fly in pairs. They stop for fuel at Mazar-e-Sharif, where the plane could also meet them if it’s fixed on time, and cross the mountains at the Salang Pass. Weather isn’t counted yet.",
  /** The third stop: all three plans on every real day. */
  days: {
    /** What the note in the corner goes on with. */
    note: ", real weather",
    ask: "What else could go wrong?",
    /** What the sliders set, and what they say. */
    sliders: { repair: "Maintenance delay", weather: "Weather delay", detour: "Route detour" },
    none: "none",
    /** It's extra time, on top of the two-hour repair and everything else. The second one is for a screen reader. */
    upTo: (delay: string) => `up to ${delay}`,
    more: (time: string) => [`+${time}`, `${time} more`],
    /** At the place on the first slider where the best plan changes, while the handle is past it and while it isn't. */
    mark: { past: "Drag back to here and waiting is best", before: "Past here, halfway is better for this patient" },
    /** Both in one, where there's no "here". */
    turns: (delay: string) => `Up to ${delay}, waiting is best. Past that, halfway is better for this patient.`,
    /** Once something can go wrong, one of these takes the question's place. What's missing comes from the lists below. */
    waiting: (works: string) => `Waiting is still the best plan. It works ${works}, and Maymana keeps its helicopters.`,
    halfway: (works: string, leaves: string) =>
      `Now waiting works ${works}. Meeting halfway is better for this patient, but ${leaves} leaves no helicopter ready for the next person.`,
    /** On how many of the days waiting works: at least this part of them. */
    works: [
      [1, "every day"],
      [0.93, "almost every day"],
      [0.87, "nine days in ten"],
      [0.81, "more than four days in five"],
      [0.77, "four days in five"],
      [0.71, "three days in four"],
      [0.63, "two days in three"],
      [0.53, "more than half the time"],
      [0.47, "only half the time"],
      [0.37, "less than half the time"],
      [0.3, "only one day in three"],
      [0.22, "only one day in four"],
    ],
    leaves: [
      [0.9, "almost always"],
      [0.6, "usually"],
      [0.4, "often"],
      [0, "sometimes"],
    ],
    /** What the two numbers are here. */
    inTime: "of days, the patient gets there in time",
    ready: "of days, Maymana’s helicopters are ready for the next person",
    /** Before the clock. On a phone there's only room for the short one. */
    after: { wait: "Waiting, after", there: "Flying to Bagram, after", halfway: "Meeting halfway, after" },
    shortly: "After",
    /** Next to the clock: before the first one lands, and then after how many days there are of each. */
    tally: { each: "Each dot is one day", inTime: "days in time", late: "too late" },
    /** On the line in each pile. */
    limit: "limit",
    print: (from: string, to: string) =>
      `Each dot is this mission on one real day of weather, from ${from} to ${to}. On one in five, the weather holds the Black Hawks up. Each day gets its own delays, up to what you set. If the plane can get the patient there sooner, it takes over. Someone else gets hurt in the six hours after the Black Hawks are due to leave.`,
    /** In the footer. */
    credit: [
      "Weather: ",
      { name: "Iowa Environmental Mesonet", href: "https://mesonet.agron.iastate.edu/" },
      " and ",
      { name: "NOAA", href: "https://www.ncei.noaa.gov/products/land-based-station/integrated-surface-database" },
      ". 1 in 8 Black Hawks lands needing a repair: ",
      { name: "Air Force, 2020", href: "https://s3.amazonaws.com/static.militarytimes.com/assets/pdfs/1643986949.pdf" },
      ". The next person has one hour to reach surgery: ",
      {
        name: "Army ATP 4-02.2",
        href: "https://armypubs.army.mil/epubs/DR_pubs/DR_a/pdf/web/ARN17834_ATP%204-02x2%20FINAL%20WEB.pdf",
      },
      ".",
    ],
  },
  map: {
    fuel: "fuel, field hospital",
    pass: "Salang Pass",
    plane: "C-130",
    pair: "Two Black Hawks",
    second: "Two more from Bagram",
  },
};
