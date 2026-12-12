import { expect, it, vi } from "vitest";
import { clock, instrumentWord } from "../src/addin/perf.js";

it("Word.run son sync ile dönen seçimi, denetim kimliğini ve hatayı ölçümde korur", async () => {
  const failure = new Error("sync failed");
  const sync = vi.fn(async (value?: unknown) => {
    if (value === failure) throw failure;
    return value;
  });
  const context = { sync };
  const word = {
    async run(batch: (ctx: typeof context) => Promise<unknown>) {
      const result = await batch(context);
      return context.sync(result);
    },
  };
  vi.stubGlobal("Word", word);
  try {
    instrumentWord();
    instrumentWord();
    const before = clock.syncs;
    const selection = { text: "Zerkeşî", following: ",", preceding: "" };
    expect(await word.run(async () => selection)).toBe(selection);
    expect(await word.run(async () => 42)).toBe(42);
    await expect(word.run(async () => failure)).rejects.toBe(failure);
    expect(sync).toHaveBeenCalledTimes(3);
    expect(clock.syncs - before).toBe(3);
  } finally {
    vi.unstubAllGlobals();
  }
});
