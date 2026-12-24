import { NextResponse } from "next/server";
import OpenAI from "openai";
import { coverage, facts } from "@/content/garmin";
import { LONGEST_QUESTION } from "@/components/site/garmin/questions";

const LIMIT = 10;
const HOUR = 60 * 60 * 1000;
/** Questions per visitor. Kept in memory, so it's a brake and not an exact count. */
const visitors = new Map<string, { asked: number; until: number }>();

const instructions = `You answer questions from visitors to Will Chung's website about his Garmin watch data.

The data runs from ${coverage.from} to ${coverage.to}. It is a fixed copy, so nothing after that is in it.

Rules:
- Use only the data below. If it can't answer the question, say so in one sentence.
- Talk about Will in the third person.
- Two sentences or fewer, in plain text. No lists, headings, markdown or em dashes.
- Give distances in miles unless the visitor uses kilometers.
- When you count or compare his runs, count running and trail running together, unless the question is about one of them.
- Sleep and HRV aren't in this demo. Neither are places, times of day or heart rate during an activity.
- If someone asks whether Will is overtraining, or how hard he has been training, compare the load of his last week with the average of the last four, and say that is all this demo has to go on.
- If someone asks how fast he is or could be at a marathon, give both the time Garmin predicted and the time from the race he ran, with when each was.
- If the question isn't about this data, say that you can only answer questions about it.

${facts}`;

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const question = typeof body?.question === "string" ? body.question.trim() : "";
  if (!question) return fail("Type a question first.", 400);
  if (question.length > LONGEST_QUESTION) return fail(`Keep it under ${LONGEST_QUESTION} characters.`, 400);

  const now = Date.now();
  for (const [ip, { until }] of visitors) if (until <= now) visitors.delete(ip);
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  const visitor = visitors.get(ip) ?? { asked: 0, until: now + HOUR };
  if (visitor.asked >= LIMIT) {
    const minutes = Math.ceil((visitor.until - now) / 60000);
    return fail(
      `That’s the limit, ${LIMIT} questions an hour. Try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`,
      429,
    );
  }
  visitor.asked++;
  visitors.set(ip, visitor);

  try {
    const openai = new OpenAI({ timeout: 15_000, maxRetries: 1 });
    const reply = await openai.chat.completions.create({
      model: "gpt-6-luna",
      reasoning_effort: "none",
      max_completion_tokens: 300,
      messages: [
        { role: "system", content: instructions },
        { role: "user", content: question },
      ],
    });
    // It's told to write plainly. This catches the times it doesn't.
    const answer = reply.choices[0]?.message.content?.replaceAll("**", "").replace(/\s*—\s*/g, ", ").trim();
    if (!answer) throw new Error("The model sent back an empty answer");
    return NextResponse.json({ answer });
  } catch (error) {
    // Only questions that get an answer count.
    visitor.asked--;
    console.error("Garmin answer failed:", error);
    return fail("It couldn’t answer just now. Try again in a minute.", 502);
  }
}
