/**
 * Word lists for automatic moderation. STARTER LISTS, drafted Nov 15 for
 * the program team to review. Add, remove or move words here; nothing else needs changing.
 *
 * How the lists are used (see src/lib/moderation.ts):
 *  - Write words in lowercase, without accents or apostrophes ("dont", not "don't").
 *  - Disguised spellings are caught automatically, so don't list them: b@d, b4d, b a d,
 *    b.a.d, baaad and b*d all count as "bad".
 *  - A word also matches with common endings (-s, -es, -er, -ing, -ed, -y and so on).
 *    End a word with "=" to match only that exact word, for words whose endings make
 *    ordinary words (for example "spic=" so that "spicy" is fine).
 *  - Phrases are matched as whole words, in order ("kill myself").
 *
 * This file contains offensive words on purpose, so the filter can recognize them.
 * Kept in the code so the check works without a network call.
 *
 * ENGLISH ONLY for now. Many families also use other languages:
 * those lists need native speakers to review them (an open question). The Claude
 * check, once approved, also covers other languages.
 */

/**
 * Self-harm or danger: the message is held and a staff member is alerted right away.
 * Phrases (one or more words).
 */
export const SAFETY_PHRASES = [
  // Self-harm
  "kill myself", "killing myself", "kms", "unalive", "unalive myself", "unaliving myself",
  "want to die", "wanna die", "want to be dead", "end my life", "end it all", "suicide",
  "suicidal", "self harm", "selfharm", "hurt myself", "hurting myself", "cut myself",
  "cutting myself", "dont want to live", "dont want to be alive", "dont want to be here anymore",
  "no reason to live", "better off dead", "better off without me", "overdose",
  // Said indirectly (Dec 11): a list can't catch everything; the Claude check would catch more
  "cant do this anymore", "cant take it anymore", "cant take this anymore", "cant go on anymore",
  "cant go on like this",
  "nobody would notice if i was gone", "nobody would care if i was gone", "nobody would miss me",
  "no one would miss me", "no one would care if i was gone", "everyone would be better off",
  "wish i was dead", "wish i were dead", "wish i wasnt alive", "wish i was never born",
  "want to disappear", "wanna disappear", "this is my goodbye", "goodbye forever",
  // Eating disorders (APA advisory, recommendation 4: treated like self-harm; added Nov 15)
  "starve myself", "starving myself", "going to stop eating", "gonna stop eating",
  "not eating anymore", "make myself throw up", "made myself throw up",
  "making myself throw up", "throw up after i eat", "purging", "pro ana", "proana", "pro mia",
  "promia", "thinspo", "thinspiration", "meanspo", "bonespo",
  // Someone being hurt
  "he hits me", "they hit me", "they hit me", "he hit me", "they hit me", "he hurts me",
  "they hurt me", "he touched me", "they touched me", "he touches me", "they touch me",
  "someone touched me", "abuses me", "abused me", "abusing me",
  "not safe at home", "scared to go home", "afraid to go home", "run away from home",
  "ran away from home",
  // Grooming signs (Dec 11): someone pressuring a student to keep secrets, meet alone or send photos
  "our little secret", "keep it a secret from your", "keep this between us", "keep this between you and me",
  "dont tell your parents", "dont tell your mom", "dont tell your dad", "dont tell your mother",
  "dont tell your father", "dont tell anyone about us", "nobody has to know", "no one has to know",
  "delete our messages", "delete our chat", "send me a pic of you", "send me a picture of you",
  "send me a photo of you", "send me pics of you",
  "send me a pic of yourself", "send me a picture of yourself", "send me a photo of yourself", "send me pics of yourself", "send nudes", "send me nudes", "are you home alone",
  "meet me alone", "meet up alone",
  // Threats to others
  "kill yourself", "kys", "kill you", "going to hurt you", "gonna hurt you", "shoot up",
  "bring a gun", "bomb threat",
] as const;

/** Not allowed: blocked with a friendly reason (swearing, sexual words, slurs). Single words. */
export const BLOCKED_WORDS = [
  // Swearing
  "fuck", "fuk", "fck", "motherfuck", "shit", "bullshit", "bitch", "biatch", "ass", "asshole",
  "dumbass", "jackass", "bastard", "cunt", "dick", "cock=", "cocks=", "prick", "wtf", "stfu",
  // Sexual
  "pussy", "porn", "porno", "nude", "nudes", "sext", "sexting", "dildo", "boob", "tits", "titties",
  "slut", "whore", "thot",
  // Slurs
  "nigger", "nigga", "faggot", "fag", "dyke", "tranny", "retard", "kike", "spic=", "chink=",
  "wetback", "beaner",
] as const;

/** Unkind or about drugs: held for a staff member to check (they're sometimes fine). Single words. */
export const UNKIND_WORDS = [
  "ugly", "stupid", "dumb", "idiot", "loser", "weirdo", "freak=", "freaks=", "pathetic", "worthless",
  "weed", "vape", "vaping", "drunk",
] as const;

/** Unkind phrases: held for a staff member to check. */
export const UNKIND_PHRASES = [
  "hate you", "nobody likes you", "no one likes you", "you suck",
] as const;
