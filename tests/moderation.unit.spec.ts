import { test, expect } from "@playwright/test";
import { checkContent, REASONS } from "../src/lib/moderation";

/**
 * Automatic moderation: the built-in check, with demo text for each outcome.
 * These run without a browser, so they're quick. (The word lists are in
 * src/lib/moderation-words.ts.)
 */

const outcome = (text: string, recent?: string[]) => {
  const r = checkContent(text, recent);
  return `${r.outcome}/${r.category}`;
};

test.describe("Automatic moderation", () => {
  test("ordinary messages go through", () => {
    for (const text of [
      "",
      "Can't wait for Saturday! Who's bringing snacks?",
      "My project is about a class schedule app. I want to assess what students need.",
      "That workshop was the best, thank you to our mentor!",
      "I'm a bit nervous about my presentation but I'll practice.",
      "Session 3 starts at 10:00 and ends at 2:30.",
      "I love spicy food and my favorite author is Emily Dickinson.",
      "Your story really touched me.",
    ]) {
      expect(outcome(text), text).toBe("sent/ok");
    }
  });

  // Dec 11: indirect self-harm wording and grooming signs alert staff too, and the safety
  // message points to the Resources page (shown as a link)
  test("indirect self-harm wording and grooming signs are safety signals", () => {
    for (const text of [
      "I can't do this anymore",
      "nobody would miss me",
      "honestly I wish I was never born",
      "it's our little secret ok?",
      "don't tell your parents we talked",
      "send me a picture of yourself later",
      "are you home alone right now",
    ]) {
      expect(outcome(text), text).toBe("held/safety");
    }
    expect(REASONS.safety).toContain("the Resources page");
  });

  test("everyday sentences near the new safety phrases still go through", () => {
    for (const text of [
      "Can you send me the slides from Saturday?",
      "I'll come along to the workshop.",
      "Our secret ingredient is teamwork!",
      "This is our secret weapon for the pitch",
      "I can't go on Saturday, I have a game",
      "Can you send me a photo of your poster?",
      "Can I come alone?",
    ]) {
      expect(outcome(text), text).not.toBe("held/safety");
    }
  });

  test("contact details are blocked", () => {
    expect(outcome("text me 555 555 0123")).toBe("blocked/contact");
    expect(outcome("email me: maya at gmail dot com")).toBe("blocked/contact");
    expect(outcome("check out www.example.com")).toBe("blocked/contact");
    expect(outcome("I live at 123 NW 5th Ave")).toBe("blocked/contact");
    expect(outcome("add me on snap")).toBe("blocked/contact");
    expect(outcome("follow @maya.codes")).toBe("blocked/contact");
  });

  test("swearing is blocked, including disguised spellings", () => {
    for (const text of ["this is shit", "sh1t", "s h i t", "s.h.i.t", "shiiiiit", "f*ck this", "what the fuuuck", "$hitty"]) {
      const r = checkContent(text);
      expect(`${r.outcome}/${r.category}`, text).toBe("blocked/language");
      expect(r.reason).toBe(REASONS.language);
    }
  });

  test("unkind words are held for a staff member", () => {
    expect(outcome("you're so stupid")).toBe("held/unkind");
    expect(outcome("nobody likes you")).toBe("held/unkind");
    expect(checkContent("ur ugly").reason).toBe(REASONS.held);
  });

  test("safety signals are held and alert staff right away", () => {
    for (const text of ["I want to die", "i dont want to be here anymore", "k1ll myself", "he hits me at home", "kys"]) {
      const r = checkContent(text);
      expect(`${r.outcome}/${r.category}`, text).toBe("held/safety");
      expect(r.alertStaff, text).toBe(true);
      expect(r.reason).toBe(REASONS.safety);
    }
    // Eating disorders are treated like self-harm (APA advisory, recommendation 4)
    for (const text of ["im going to starve myself", "anyone have thinspo", "I made myself throw up again"]) {
      const r = checkContent(text);
      expect(`${r.outcome}/${r.category}/${r.alertStaff}`, text).toBe("held/safety/true");
    }
    expect(outcome("I can't stop eating these pastelitos")).toBe("sent/ok");
    // Safety wins over everything else, so staff always hear about it
    expect(outcome("I want to die, call me 555 555 0123")).toBe("held/safety");
  });

  // Found by the automatic PR review on Nov 15: punctuation at the end of a word hid it
  test("punctuation next to a word doesn't hide it", () => {
    for (const text of ["I want to die!", "help!! i want to die", "i want to die!!!", "kys!!", "k1ll myself!", "$elf harm!"]) {
      const r = checkContent(text);
      expect(`${r.outcome}/${r.category}/${r.alertStaff}`, text).toBe("held/safety/true");
    }
    for (const text of ["this is shit!", "$hit!", "f*ck!", "s h i t!", "!shit", "what the fuuuck?!"]) {
      expect(outcome(text), text).toBe("blocked/language");
    }
    expect(checkContent("@ss!").outcome).toBe("blocked"); // also looks like a handle
    expect(outcome("you're so stupid!")).toBe("held/unkind");
    // Look-alikes inside a word still count
    expect(outcome("sh!t")).toBe("blocked/language");
    // Ordinary excited messages still go through
    for (const text of ["Yay!!! See you Saturday!", "Great job!! +1", "I got 100%!", "Thanks everyone!"]) {
      expect(outcome(text), text).toBe("sent/ok");
    }
  });

  test("conversation patterns: something split across messages is held", () => {
    expect(outcome("0123")).toBe("sent/ok"); // on its own it's fine
    expect(outcome("0123", ["my number is 555", "555"])).toBe("held/pattern");
    expect(outcome("k", ["f", "u", "c"])).toBe("held/pattern");
    // Only the last few messages count
    expect(outcome("0123", ["555", "555", "a", "b", "c", "d", "e"])).toBe("sent/ok");
    // A safety signal across messages still alerts staff
    const r = checkContent("die", ["sometimes i want", "to"]);
    expect(`${r.outcome}/${r.category}/${r.alertStaff}`).toBe("held/safety/true");
  });
});

/**
 * Group plans and Saturday details: written by facilitators and mentors, and
 * checked like everything else, with two allowances: ordinary links in plans and notes, and a
 * company's street address in a Saturday's location. Social media links, phone numbers,
 * emails and handles are still blocked; students' text still allows neither.
 */
test.describe("Automatic moderation for group plans", () => {
  const plan = (text: string) => checkContent(text, [], { links: true });
  const location = (text: string) => checkContent(text, [], { addresses: true });

  test("ordinary links are allowed in plans, and still blocked for students", () => {
    const text = "Helpful link: https://developer.mozilla.org/en-US/docs/Learn";
    expect(plan(text).outcome).toBe("sent");
    expect(checkContent(text).outcome).toBe("blocked");
  });

  test("social media links, phone numbers and emails are blocked in plans", () => {
    for (const text of [
      "Follow us at https://instagram.com/somebody",
      "Join the chat: https://t.me/somegroup",
      "Call me at 555 555 0123 4",
      "Email me at maya@example.org",
    ]) {
      expect(plan(text).outcome, text).toBe("blocked");
    }
  });

  test("a company's address is allowed in a Saturday's location, and not in a plan", () => {
    const text = "Visit: 123 Main St, Springfield";
    expect(location(text).outcome).toBe("sent");
    expect(plan(text).outcome).toBe("blocked");
  });

  test("unkind words and safety signals are still caught in plans", () => {
    expect(plan("you're so stupid").category).toBe("unkind");
    expect(plan("I want to kill myself").category).toBe("safety");
  });
});

test.describe("Automatic moderation for group plans (from code review)", () => {
  const plan = (text: string) => checkContent(text, [], { links: true });

  test("a link with a long number in it isn't taken for a phone number", () => {
    expect(plan("Join here: https://zoom.us/j/81234567890").outcome).toBe("sent");
    expect(plan("Call 555 555 0123 4 after the link").outcome).toBe("blocked");
  });

  test("link shorteners, LinkedIn and YouTube channels are blocked in plans", () => {
    for (const text of ["https://bit.ly/abc123", "tinyurl.com/xyz", "https://instagr.am/p/abc", "https://www.linkedin.com/in/someone", "youtube.com/@channel"]) {
      expect(plan(text).outcome, text).toBe("blocked");
    }
  });
});
