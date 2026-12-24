import { createClient } from "@vercel/kv";
import { NextResponse } from "next/server";
import OpenAI from "openai";

/** Photos each visitor can check in a day. */
const LIMIT = 5;
const DAY = 24 * 60 * 60;
/** Longest photo it takes, as text. The page sends far less, and Vercel turns away anything over 4.5 MB. */
const LARGEST = 3_000_000;

const instructions = `You are a hot dog detector. Your only job is to say whether a photo contains a hot dog, meaning a frankfurter or wiener in a bun.

A hot dog:
- is a sausage or frankfurter in a bun
- can have toppings like mustard, ketchup, relish or onions

Not a hot dog:
- a sausage without a bun
- a hamburger or any other sandwich
- any other food
- anything that isn't food

Answer with one word: YES or NO.`;

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/** Asks Cloudflare whether the token came from a person on the page. */
async function isPerson(token: string, ip: string) {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) throw new Error("TURNSTILE_SECRET_KEY is missing");
  const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body: new URLSearchParams({ secret, response: token, remoteip: ip }),
    signal: AbortSignal.timeout(10_000),
  });
  return (await response.json()).success === true;
}

/** Gives up quickly, because a photo can still be checked without it. */
const counter = () =>
  createClient({
    url: process.env.KV_REST_API_URL ?? "",
    token: process.env.KV_REST_API_TOKEN ?? "",
    retry: { retries: 1 },
  });

/** Counts one check, and says how many that makes today. Null when the counter can't be reached. */
async function count(key: string) {
  try {
    const kv = counter();
    const used = await kv.incr(key);
    if (used === 1) await kv.expire(key, DAY);
    return used;
  } catch (error) {
    console.error("The daily counter failed:", error);
    return null;
  }
}

async function isHotDog(photo: string) {
  const openai = new OpenAI({ timeout: 15_000, maxRetries: 1 });
  const reply = await openai.chat.completions.create({
    model: "gpt-6-luna",
    reasoning_effort: "none",
    max_completion_tokens: 50,
    messages: [
      { role: "system", content: instructions },
      {
        role: "user",
        content: [
          { type: "image_url", image_url: { url: photo } },
          { type: "text", text: "Is this a hot dog? Answer YES or NO." },
        ],
      },
    ],
  });
  const said = reply.choices[0]?.message.content ?? "";
  if (/^\W*yes\b/i.test(said)) return true;
  if (/^\W*not?\b/i.test(said)) return false;
  throw new Error(`The model said neither yes nor no: "${said.slice(0, 80)}"`);
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const { photo, token } = body ?? {};
  if (typeof photo !== "string" || !/^data:image\/(jpeg|png|webp);base64,/.test(photo)) return fail("Choose a photo first.", 400);
  if (photo.length > LARGEST) return fail("That photo is too big. Try a smaller one.", 413);
  if (typeof token !== "string" || !token) return fail("The robot check didn’t finish. Try again.", 400);

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  const key = `hotdog:${ip}:${new Date().toISOString().slice(0, 10)}`;
  let used: number | null = null;
  try {
    if (!(await isPerson(token, ip))) return fail("The robot check didn’t go through. Try again.", 403);
    used = await count(key);
    if (used !== null && used > LIMIT) return fail(`That’s the limit, ${LIMIT} photos a day. Come back tomorrow.`, 429);
    const hotDog = await isHotDog(photo);
    return NextResponse.json({ hotDog, left: used === null ? null : LIMIT - used });
  } catch (error) {
    // Only photos that get a verdict count.
    if (used !== null) await counter().decr(key).catch(() => {});
    console.error("Checking a photo failed:", error);
    return fail("It couldn’t check that photo. Try again in a minute.", 502);
  }
}
