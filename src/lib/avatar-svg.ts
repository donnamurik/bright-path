import { Avatar, Style } from "@dicebear/core";
import definition from "@dicebear/styles/avataaars.json";
import { COVERINGS, type AvatarChoices } from "@/lib/avatar-options";

/**
 * Draws an avatar from saved choices. The artwork is bundled with
 * the app (@dicebear/styles), so avatar choices are never sent to an outside service.
 * Returns a data URI for an <img>.
 */
// `unknown`: the choices are plain strings already checked against the curated lists
// in avatar-options.ts, so we don't need DiceBear's exact name types here.
const style = new Style<unknown>(definition);

export function avatarDataUri(choices: AvatarChoices, size = 96): string {
  const hasGlasses = choices.glasses !== "none";
  const covering = COVERINGS.has(choices.top);
  return new Avatar(style, {
    seed: "bright-path", // the look comes from the choices below, not the seed
    size,
    topVariant: choices.top,
    topProbability: 100,
    hairColor: `#${choices.hairColor}`,
    hatColor: `#${covering ? choices.hatColor : choices.clothesColor}`,
    skinColor: `#${choices.skin}`,
    eyesVariant: choices.eyes,
    eyebrowsVariant: choices.eyebrows,
    mouthVariant: choices.mouth,
    accessoriesVariant: hasGlasses ? choices.glasses : "prescription01",
    accessoriesProbability: hasGlasses ? 100 : 0,
    accessoriesColor: "#262e33",
    clothesVariant: choices.clothes,
    clothesColor: `#${choices.clothesColor}`,
    clothesGraphicProbability: 0,
    facialHairProbability: 0,
    backgroundColor: `#${choices.background}`,
  }).toDataUri();
}
