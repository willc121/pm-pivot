/** Every word of the part of MEDEVAC C2 where the plane breaks down. Its times are in components/site/stage/plans.ts. */
export const decision = {
  skip: "Skip to when the plane breaks down",
  note: "Simulated exercise",
  ask: "Now say the plane coming for the patient needs a two-hour repair. What would you do?",
  situation:
    "The patient can leave Maymana at 1125Z. Only the hospital at Bagram can do the next operation, and the surgeon wants them there within five hours. There’s no other plane.",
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
    switches: { breaks: "Something else breaks", weather: "Bad weather", call: "Someone else gets hurt" },
    /** With something on, one of these takes the question's place. A test works them out from the days: stage/days.test.mjs. */
    answers: {
      call: "All three still get there in time. But meeting halfway often leaves no helicopter ready for the next person.",
      weather:
        "Weather stops the Black Hawks one day in five. The plane picks the patient up instead, so all three still get there in time.",
      "weather call":
        "Weather stops the Black Hawks one day in five, and the plane picks the patient up instead. But meeting halfway often leaves no helicopter ready for the next person.",
      breaks: "Now waiting works only one day in four. Meeting halfway still works almost every day.",
      "breaks call":
        "Now waiting works only one day in four. Meeting halfway still works almost every day, but usually leaves no helicopter ready for the next person.",
      "breaks weather": "Now waiting works only one day in four. Meeting halfway still works more than four days in five.",
      "breaks weather call":
        "Now waiting works only one day in four. Meeting halfway still works more than four days in five, but usually leaves no helicopter ready for the next person.",
    },
    /** What the two numbers are here. The second one only counts the next person if someone else gets hurt. */
    inTime: "of days, the patient gets there in time",
    ready: "of days, Maymana’s helicopters are ready for the next person",
    without: "without a helicopter at Maymana, on a good day",
    /** Next to the clock: before the first one lands, and then after how many days there are of each. */
    tally: { each: "Each dot is one day", inTime: "days in time", late: "too late" },
    /** On the line in each pile. */
    limit: "limit",
    print: (days: string, from: string, to: string) =>
      `The weather is real, from the ${days} days between ${from} and ${to} when both airfields and the pass reported it. Two things are guesses: the repair takes up to four hours longer, and the next person gets hurt within six hours. If the Black Hawks get stuck, the patient waits for the plane in the hospital at Mazar-e-Sharif.`,
    /** In the footer. */
    credit: [
      "The next person has one hour from the call to surgery: ",
      {
        name: "Army ATP 4-02.2",
        href: "https://armypubs.army.mil/epubs/DR_pubs/DR_a/pdf/web/ARN17834_ATP%204-02x2%20FINAL%20WEB.pdf",
      },
      ". Weather: ",
      { name: "Iowa Environmental Mesonet", href: "https://mesonet.agron.iastate.edu/" },
      " and ",
      { name: "NOAA", href: "https://www.ncei.noaa.gov/products/land-based-station/integrated-surface-database" },
      ". 1 in 8 Black Hawks lands needing a repair (",
      { name: "Air Force, 2020", href: "https://s3.amazonaws.com/static.militarytimes.com/assets/pdfs/1643986949.pdf" },
      "), and its partner stays with it. Darkness, enemy fire and the weather at Maymana aren’t counted.",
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
