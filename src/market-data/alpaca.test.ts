import { describe, expect, it, vi } from "vitest";
import { AlpacaMarketDataClient } from "./alpaca.js";

describe("Alpaca market bars", () => {
  it("pulls raw IEX five-minute bars with exact UTC timestamps", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(Response.json({
      bars: { DIS: [{ t: "2026-12-07T14:30:00Z", o: 100.5, h: 101, l: 100, c: 100.8, v: 1200 }] },
      next_page_token: null,
    }));
    const client = new AlpacaMarketDataClient({ keyId: "id", secretKey: "secret", fetchImpl });
    await expect(client.getIntradayBars(["DIS"], "5Min", "2026-12-07T00:00:00Z", "2026-12-08T00:00:00Z")).resolves.toEqual([
      { ticker: "DIS", bar_time: "2026-12-07T14:30:00.000Z", open: 100.5, high: 101, low: 100, close: 100.8, volume: 1200 },
    ]);
    const url = String(fetchImpl.mock.calls[0]?.[0]);
    expect(url).toContain("timeframe=5Min");
    expect(url).toContain("feed=iex");
    expect(url).toContain("adjustment=raw");
  });

  it("reads the exchange calendar array with early-close times", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(Response.json([
      { date: "2026-11-27", open: "09:30", close: "13:00" },
    ]));
    const client = new AlpacaMarketDataClient({ keyId: "id", secretKey: "secret", fetchImpl });
    await expect(client.getCalendar("2026-11-26", "2026-11-30")).resolves.toEqual([
      { date: "2026-11-27", open: "09:30", close: "13:00" },
    ]);
  });

  it("uses raw IEX daily bars and maps their real values without synthesis", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(Response.json({
      bars: {
        DIS: [{ t: "2026-11-30T05:00:00Z", o: 100.5, h: 103, l: 99.5, c: 102, v: 123456 }],
      },
      next_page_token: null,
    }));
    const client = new AlpacaMarketDataClient({ keyId: "id", secretKey: "secret", fetchImpl });
    const bars = await client.getDailyBars(["DIS"], "2026-11-30", "2026-12-01");

    expect(bars).toEqual([{
      ticker: "DIS",
      bar_date: "2026-11-30",
      open: 100.5,
      high: 103,
      low: 99.5,
      close: 102,
      volume: 123456,
    }]);
    const url = String(fetchImpl.mock.calls[0]?.[0]);
    expect(url).toContain("feed=iex");
    expect(url).toContain("adjustment=raw");
    expect(url).toContain("timeframe=1Day");
  });

  it("follows pagination before declaring a missing bar verified", async () => {
    const fetchImpl = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ bars: {}, next_page_token: "next" }))
      .mockResolvedValueOnce(Response.json({
        bars: { AAPL: [{ t: "2026-11-30T05:00:00Z", o: 10, h: 11, l: 9, c: 10.5, v: 500 }] },
        next_page_token: null,
      }));
    const client = new AlpacaMarketDataClient({ keyId: "id", secretKey: "secret", fetchImpl });
    const bars = await client.getDailyBars(["AAPL"], "2026-11-30", "2026-12-01");
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(bars).toHaveLength(1);
    expect(String(fetchImpl.mock.calls[1]?.[0])).toContain("page_token=next");
  });
});

it("maps provider class-share punctuation back to the archive's stable ticker", async () => {
  const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ bars: { "BRK.B": [{ t:"2026-11-30T05:00:00Z",o:10,h:11,l:9,c:10,v:100 }] }, next_page_token:null }));
  const client = new AlpacaMarketDataClient({keyId:"id",secretKey:"secret",fetchImpl});
  expect((await client.getDailyBars(["BRK-B"],"2026-11-30","2026-12-01"))[0]?.ticker).toBe("BRK-B");
  expect(String(fetchImpl.mock.calls[0]?.[0])).toContain("symbols=BRK.B");
});
