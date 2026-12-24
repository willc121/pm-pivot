/** Cloudflare Turnstile checks that a person is asking. It stays out of sight unless it needs a click. */
type Turnstile = {
  render: (box: HTMLElement, options: Record<string, unknown>) => string | null | undefined;
  reset: (id: string) => void;
  remove: (id: string) => void;
};

const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
/** How long to wait for it, in seconds. The clock stops while it's waiting for a click. */
const PATIENCE = 20;

/** Something to tell the visitor, and whether trying again could help. */
export class RobotProblem extends Error {
  constructor(
    message: string,
    readonly retry = true,
  ) {
    super(message);
  }
}
const notSetUp = () => new RobotProblem("This copy of the site isn’t set up to check photos.", false);

let script: Promise<Turnstile> | null = null;
function load() {
  script ??= new Promise((resolve, reject) => {
    const el = document.createElement("script");
    el.src = SCRIPT;
    el.onload = () => resolve((window as unknown as { turnstile: Turnstile }).turnstile);
    el.onerror = () => {
      // So the next try starts over.
      script = null;
      el.remove();
      reject(new RobotProblem("The robot check didn’t load. A content blocker may be stopping it."));
    };
    document.head.append(el);
  });
  return script;
}

export function createRobotCheck(box: HTMLElement, onAsk: (asking: boolean) => void) {
  let turnstile: Turnstile | null = null;
  let id: string | null | undefined;
  let token = "";
  let used = false;
  let asking = false;
  let broken = false;
  let gone = false;

  const ask = (value: boolean) => {
    asking = value;
    onAsk(value);
  };
  const start = async () => {
    turnstile = await load();
    if (gone || id) return;
    id = turnstile.render(box, {
      sitekey: KEY,
      theme: "dark",
      size: "flexible",
      appearance: "interaction-only",
      "response-field": false,
      callback: (value: string) => {
        token = value;
        used = false;
        ask(false);
      },
      "expired-callback": () => (token = ""),
      "before-interactive-callback": () => ask(true),
      "after-interactive-callback": () => ask(false),
      // It retries by itself, except when the key is wrong or meant for another address.
      "error-callback": (code: string) => (broken = /^(1101|1102|400)/.test(code)) || true,
    });
  };
  const renew = () => {
    if (!used) return;
    used = false;
    turnstile!.reset(id!);
  };
  // Early, so it's usually done before anyone has picked a photo.
  if (KEY) start().catch(() => {});

  return {
    /** Each token works once. This asks for another if the last one is gone. */
    renew,
    /** Waits for a token. */
    async take() {
      if (!KEY) throw notSetUp();
      if (!id) await start();
      renew();
      for (let waited = 0; waited < PATIENCE; waited += asking ? 0 : 0.1) {
        if (broken || gone) throw notSetUp();
        if (token) {
          const taken = token;
          token = "";
          used = true;
          return taken;
        }
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      throw new RobotProblem("The robot check didn’t finish. Try again.");
    },
    remove() {
      gone = true;
      if (id) turnstile!.remove(id);
    },
  };
}
