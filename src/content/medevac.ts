/** Every word of the part of MEDEVAC C2 where the plane breaks down. Its times are in components/site/stage/plans.ts. */
export const decision = {
  skip: "Skip to when the plane breaks down",
  ask: "Now say the plane coming for the patient needs a two-hour repair. What would you do?",
  situation: "The patient is in surgery at Maymana until 1125Z, then has to get to the main military hospital, at Bagram.",
  plans: {
    wait: "Wait for the plane",
    there: "Fly the Black Hawks to Bagram",
    halfway: "Meet two other Black Hawks halfway",
  },
  /** What the two numbers are. */
  hospital: "to get the patient to the hospital",
  busy: "Maymana’s helicopters are busy",
  /** How often the patient changes hands. */
  hands: ["The patient changes hands", { 2: "twice", 3: "three times" }] as const,
  answer:
    "Meeting halfway gets the patient there about half an hour sooner than waiting. But for almost three hours, nobody else near Maymana can get a helicopter.",
  army: "The Army calls this a tail-to-tail.",
  print: "Black Hawks go around the mountains and stop for fuel. Weather isn’t counted.",
  map: { fuel: "fuel stop", plane: "C-130", pair: "Two Black Hawks", second: "Two more from Bagram" },
};
