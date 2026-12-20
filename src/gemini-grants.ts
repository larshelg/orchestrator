import { z } from "zod";
export const geminiModels = [
  "gemini-4-neon",
  "gemini-4-carbon",
  "gemini-helium",
  "gemini-4-hydrogen",
] as const;
export function validateGeminiGrant(input: unknown) {
  const parsed = z
    .looseObject({
      tier: z.literal("g1-pro-tier"),
      useG1Credits: z.literal(false),
    })
    .safeParse(input);
  if (!parsed.success) throw Error("Invalid Gemini subscription grant.");
  const { tier: _, useG1Credits: __, ...grant } = parsed.data;
  return grant;
}
