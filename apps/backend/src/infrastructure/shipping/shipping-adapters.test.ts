import { describe, expect, it } from "bun:test";
import { InMemoryLogger } from "../../../tests/fakes/in-memory-logger";
import { ShippingProviderError } from "../../domain/shared/errors";
import { BiteshipShippingRateProvider } from "./biteship-shipping-rate-provider";
import { FakeShippingRateProvider } from "./fake-shipping-rate-provider";

const request = {
  destinationPostalCode: "40115",
  items: [
    { sku: "KURSI-001-BLK", unitPrice: 750_000, weightGrams: 6000, quantity: 2 },
    { sku: "MEJA-001-OAK", unitPrice: 2_250_000, weightGrams: 25_000, quantity: 1 },
  ],
};

describe("FakeShippingRateProvider", () => {
  const provider = new FakeShippingRateProvider();

  it("tarif deterministik: 15.000 + ceil(berat total / 1000) × 2.000", async () => {
    // 2×6000 + 25000 = 37000 g → 37 kg → 15000 + 74000
    expect(await provider.cheapestRate(request)).toEqual({
      price: 89_000,
      courierCode: "fake",
      courierService: "reg",
    });
    expect(
      (
        await provider.cheapestRate({
          destinationPostalCode: "40115",
          items: [{ sku: "A", unitPrice: 1, weightGrams: 1, quantity: 1 }],
        })
      ).price,
    ).toBe(17_000);
  });

  it("kode pos 99999 → ShippingProviderError", async () => {
    const error = await provider
      .cheapestRate({ ...request, destinationPostalCode: "99999" })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ShippingProviderError);
    expect((error as Error).message).toBe("no shipping rate available for this destination");
  });
});

describe("BiteshipShippingRateProvider", () => {
  const config = {
    provider: "biteship" as const,
    biteshipApiKey: "biteship-key-rahasia",
    biteshipBaseUrl: "https://api.biteship.com",
    originPostalCode: "40111",
  };

  function fetchSpy(response: Response | Error) {
    const calls: { url: string; init: RequestInit }[] = [];
    const fetchFn = (async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url), init: init ?? {} });
      if (response instanceof Error) throw response;
      return response;
    }) as typeof fetch;
    return { calls, fetchFn };
  }

  it("mengirim payload rates dengan API key tanpa Bearer dan memilih tarif termurah", async () => {
    const { calls, fetchFn } = fetchSpy(
      Response.json({
        pricing: [
          { price: 40_000, courier_code: "jne", courier_service_code: "reg" },
          { price: 31_000, courier_code: "sicepat", courier_service_code: "halu" },
          { price: 35_000, courier_code: "jnt", courier_service_code: "ez" },
          { price: "rusak", courier_code: "x", courier_service_code: "y" },
        ],
      }),
    );
    const rate = await new BiteshipShippingRateProvider(
      config,
      new InMemoryLogger(),
      fetchFn,
    ).cheapestRate(request);
    expect(rate).toEqual({ price: 31_000, courierCode: "sicepat", courierService: "halu" });

    const [call] = calls;
    expect(call?.url).toBe("https://api.biteship.com/v1/rates/couriers");
    const headers = call?.init.headers as Record<string, string>;
    expect(headers.Authorization).toBe("biteship-key-rahasia");
    expect(JSON.parse(String(call?.init.body))).toEqual({
      origin_postal_code: 40111,
      destination_postal_code: 40115,
      couriers: "jne,jnt,sicepat",
      items: [
        { name: "KURSI-001-BLK", value: 750_000, weight: 6000, quantity: 2 },
        { name: "MEJA-001-OAK", value: 2_250_000, weight: 25_000, quantity: 1 },
      ],
    });
  });

  it("tanpa tarif, status error, atau jaringan gagal → ShippingProviderError; API key tidak dicatat", async () => {
    for (const response of [
      Response.json({ pricing: [] }),
      Response.json({}),
      Response.json({ error: "x" }, { status: 400 }),
      new Response("html", { status: 500 }),
      new Error("timeout"),
    ]) {
      const logger = new InMemoryLogger();
      const { fetchFn } = fetchSpy(response);
      await expect(
        new BiteshipShippingRateProvider(config, logger, fetchFn).cheapestRate(request),
      ).rejects.toBeInstanceOf(ShippingProviderError);
      expect(logger.entries("shipping")[0]?.level).toBe("error");
      expect(JSON.stringify(logger.logged)).not.toContain(config.biteshipApiKey);
    }
  });
});
