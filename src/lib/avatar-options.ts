/**
 * The avatar builder's choices, using the "Avataaars" style by Pablo Stanley
 * (via DiceBear). Curated so every option is positive and age-appropriate: all hairstyles
 * and head coverings (including hijab and turban), realistic skin tones, friendly faces.
 * Left out: crying, dizzy, angry or sad faces, eye patch, facial hair, shirt graphics.
 * Plain values only, so both the server and the browser can use this file.
 */

export type Choice = { value: string; label: string };

/** A color choice: the hex value and a name screen readers can read. */
export type ColorChoice = { value: string; label: string };

export const HAIR_AND_HEAD: Choice[] = [
  { value: "curly", label: "Curly" },
  { value: "fro", label: "Afro" },
  { value: "froBand", label: "Afro with headband" },
  { value: "bigHair", label: "Big waves" },
  { value: "curvy", label: "Long waves" },
  { value: "dreads", label: "Long locs" },
  { value: "dreads01", label: "Short locs" },
  { value: "dreads02", label: "Short coils" },
  { value: "frida", label: "Braids with flowers" },
  { value: "bun", label: "Top bun" },
  { value: "bob", label: "Bob" },
  { value: "miaWallace", label: "Bob with bangs" },
  { value: "longButNotTooLong", label: "Shoulder length" },
  { value: "straight01", label: "Long and straight" },
  { value: "straight02", label: "Long and sleek" },
  { value: "straightAndStrand", label: "Long with a loose strand" },
  { value: "shaggy", label: "Shaggy" },
  { value: "shaggyMullet", label: "Shaggy layers" },
  { value: "shortCurly", label: "Short curls" },
  { value: "shortWaved", label: "Short waves" },
  { value: "shortRound", label: "Short and round" },
  { value: "shortFlat", label: "Short and flat" },
  { value: "frizzle", label: "Short swoop" },
  { value: "shavedSides", label: "Shaved sides" },
  { value: "theCaesar", label: "Buzz cut" },
  { value: "theCaesarAndSidePart", label: "Buzz cut with part" },
  { value: "sides", label: "Close shave" },
  { value: "hijab", label: "Hijab" },
  { value: "turban", label: "Turban" },
  { value: "hat", label: "Sun hat" },
  { value: "winterHat03", label: "Beanie" },
  { value: "winterHat1", label: "Winter hat" },
  { value: "winterHat02", label: "Winter hat with ties" },
  { value: "winterHat04", label: "Cat-ear hat" },
];

/** Head coverings use a fabric color instead of a hair color. */
export const COVERINGS = new Set(["hijab", "turban", "hat", "winterHat03", "winterHat1", "winterHat02", "winterHat04"]);

export const SKIN_TONES: ColorChoice[] = [
  { value: "614335", label: "Skin tone 1, deepest" },
  { value: "ae5d29", label: "Skin tone 2" },
  { value: "d08b5b", label: "Skin tone 3" },
  { value: "edb98a", label: "Skin tone 4" },
  { value: "ffdbb4", label: "Skin tone 5, lightest" },
];

export const HAIR_COLORS: ColorChoice[] = [
  { value: "2c1b18", label: "Black" },
  { value: "4a312c", label: "Dark brown" },
  { value: "724133", label: "Brown" },
  { value: "a55728", label: "Auburn" },
  { value: "b58143", label: "Light brown" },
  { value: "d6b370", label: "Blonde" },
  { value: "c93305", label: "Red" },
  { value: "f59797", label: "Pink" },
  { value: "7e22ce", label: "Purple" },
  { value: "0f766e", label: "Teal" },
  { value: "e8e1e1", label: "Silver" },
];

/** Clothes and head-covering fabric colors. */
export const FABRIC_COLORS: ColorChoice[] = [
  { value: "262e33", label: "Charcoal" },
  { value: "25557c", label: "Navy" },
  { value: "5199e4", label: "Blue" },
  { value: "65c9ff", label: "Sky blue" },
  { value: "a7ffc4", label: "Mint" },
  { value: "ffffb1", label: "Pale yellow" },
  { value: "ffafb9", label: "Pink" },
  { value: "ff488e", label: "Hot pink" },
  { value: "ff5c5c", label: "Coral" },
  { value: "929598", label: "Gray" },
  { value: "e6e6e6", label: "Light gray" },
  { value: "ffffff", label: "White" },
];

export const EYES: Choice[] = [
  { value: "default", label: "Open" },
  { value: "happy", label: "Happy" },
  { value: "wink", label: "Wink" },
  { value: "side", label: "Side glance" },
  { value: "squint", label: "Squint" },
  { value: "surprised", label: "Surprised" },
  { value: "hearts", label: "Heart eyes" },
  { value: "closed", label: "Closed" },
];

export const EYEBROWS: Choice[] = [
  { value: "defaultNatural", label: "Natural" },
  { value: "default", label: "Classic" },
  { value: "raisedExcitedNatural", label: "Raised" },
  { value: "flatNatural", label: "Straight" },
  { value: "upDownNatural", label: "One raised" },
];

export const MOUTHS: Choice[] = [
  { value: "smile", label: "Big smile" },
  { value: "default", label: "Smile" },
  { value: "twinkle", label: "Small smile" },
  { value: "tongue", label: "Tongue out" },
  { value: "serious", label: "Serious" },
];

export const GLASSES: Choice[] = [
  { value: "none", label: "No glasses" },
  { value: "prescription01", label: "Glasses" },
  { value: "prescription02", label: "Rectangle glasses" },
  { value: "round", label: "Round glasses" },
  { value: "wayfarers", label: "Bold frames" },
  { value: "sunglasses", label: "Sunglasses" },
];

export const CLOTHES: Choice[] = [
  { value: "hoodie", label: "Hoodie" },
  { value: "shirtCrewNeck", label: "T-shirt" },
  { value: "shirtScoopNeck", label: "Scoop neck" },
  { value: "shirtVNeck", label: "V-neck" },
  { value: "collarAndSweater", label: "Sweater with collar" },
  { value: "blazerAndShirt", label: "Blazer and shirt" },
  { value: "blazerAndSweater", label: "Blazer and sweater" },
  { value: "overall", label: "Overalls" },
];

/** Backgrounds from the Example Youth Organization brand palette. */
export const BACKGROUNDS: ColorChoice[] = [
  { value: "faf8f4", label: "Cream" },
  { value: "4338ca", label: "Indigo" },
  { value: "0f766e", label: "Teal" },
  { value: "d97706", label: "Saffron" },
  { value: "7e22ce", label: "Orchid" },
  { value: "db2777", label: "Hot pink" },
];

/** What's saved in profiles.avatar. */
export type AvatarChoices = {
  top: string;
  hairColor: string;
  hatColor: string;
  skin: string;
  eyes: string;
  eyebrows: string;
  mouth: string;
  glasses: string;
  clothes: string;
  clothesColor: string;
  background: string;
};

export const DEFAULT_AVATAR: AvatarChoices = {
  top: "curly",
  hairColor: "2c1b18",
  hatColor: "5199e4",
  skin: "d08b5b",
  eyes: "happy",
  eyebrows: "defaultNatural",
  mouth: "smile",
  glasses: "none",
  clothes: "hoodie",
  clothesColor: "ff488e",
  background: "faf8f4",
};

const ALLOWED: Record<keyof AvatarChoices, readonly { value: string }[]> = {
  top: HAIR_AND_HEAD,
  hairColor: HAIR_COLORS,
  hatColor: FABRIC_COLORS,
  skin: SKIN_TONES,
  eyes: EYES,
  eyebrows: EYEBROWS,
  mouth: MOUTHS,
  glasses: GLASSES,
  clothes: CLOTHES,
  clothesColor: FABRIC_COLORS,
  background: BACKGROUNDS,
};

/**
 * Turns whatever is stored (or sent from the browser) into safe choices: anything
 * missing or not on the lists falls back to the default. Returns null if nothing was
 * ever chosen (an empty {} in the database), so the app shows a plain icon instead.
 */
export function readAvatar(value: unknown): AvatarChoices | null {
  if (!value || typeof value !== "object" || Object.keys(value).length === 0) return null;
  const input = value as Record<string, unknown>;
  const out = { ...DEFAULT_AVATAR };
  for (const key of Object.keys(ALLOWED) as (keyof AvatarChoices)[]) {
    const v = input[key];
    if (typeof v === "string" && ALLOWED[key].some((c) => c.value === v)) out[key] = v;
  }
  return out;
}

/** "Surprise me": a random avatar from the curated lists. */
export function randomAvatar(): AvatarChoices {
  const pick = <T extends { value: string }>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)].value;
  return {
    top: pick(HAIR_AND_HEAD),
    hairColor: pick(HAIR_COLORS),
    hatColor: pick(FABRIC_COLORS),
    skin: pick(SKIN_TONES),
    eyes: pick(EYES),
    eyebrows: pick(EYEBROWS),
    mouth: pick(MOUTHS),
    glasses: Math.random() < 0.3 ? pick(GLASSES.slice(1)) : "none",
    clothes: pick(CLOTHES),
    clothesColor: pick(FABRIC_COLORS),
    background: pick(BACKGROUNDS),
  };
}

/** The credit for the avatar artwork (shown under the builder; see the README). */
export const AVATAR_CREDIT = "Avatars: “Avataaars” by Pablo Stanley, remixed by DiceBear.";
