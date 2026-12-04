import { afterEach, beforeEach, expect, it, vi } from "vitest";

const resolve4 = vi.hoisted(() => vi.fn());

vi.mock("node:dns/promises", () => {
  class Resolver {
    resolve4 = resolve4;
  }
  return { Resolver, default: { Resolver } };
});

let now: number;

beforeEach(() => {
  vi.resetModules();
  resolve4.mockReset();
  now = 1000;
  vi.spyOn(Date, "now").mockImplementation(() => now);
});

afterEach(() => {
  vi.restoreAllMocks();
});

it("shares concurrent lookups and refreshes the IP when the DNS TTL expires", async () => {
  resolve4
    .mockResolvedValueOnce([{ address: "192.0.2.42", ttl: 60 }])
    .mockResolvedValueOnce([{ address: "192.0.2.43", ttl: 60 }]);
  const { getResidentGatewayIp } = await import("./resident-gateway");

  const results = await Promise.all([
    getResidentGatewayIp(),
    getResidentGatewayIp(),
  ]);
  expect(results).toEqual(["192.0.2.42", "192.0.2.42"]);
  now += 59_000;
  expect(await getResidentGatewayIp()).toBe("192.0.2.42");
  expect(resolve4).toHaveBeenCalledTimes(1);

  now += 1000;
  expect(await getResidentGatewayIp()).toBe("192.0.2.43");
  expect(resolve4).toHaveBeenCalledTimes(2);
});

it("reuses a known IP briefly when DNS fails and stops serving it after the grace period", async () => {
  resolve4
    .mockRejectedValue(new Error("DNS unavailable"))
    .mockResolvedValueOnce([{ address: "192.0.2.42", ttl: 60 }]);
  const { getResidentGatewayIp } = await import("./resident-gateway");

  expect(await getResidentGatewayIp()).toBe("192.0.2.42");
  now += 60_000;
  expect(await getResidentGatewayIp()).toBe("192.0.2.42");
  now += 5_000;
  expect(await getResidentGatewayIp()).toBe("192.0.2.42");
  expect(resolve4).toHaveBeenCalledTimes(2);

  now += 115_000;
  expect(await getResidentGatewayIp()).toBeNull();
});

it("returns no address if the first DNS lookup fails", async () => {
  resolve4.mockRejectedValue(new Error("DNS unavailable"));
  const { getResidentGatewayIp } = await import("./resident-gateway");

  expect(await getResidentGatewayIp()).toBeNull();
});
