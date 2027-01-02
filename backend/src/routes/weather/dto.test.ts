import { expect, test } from "bun:test";
import { weatherRequestSchema } from "./dto";

test("sunrise and sunset default to Sri Lanka time, like the default location", () => {
    expect(weatherRequestSchema.parse({}).timezone).toBe("Asia/Colombo");
});
