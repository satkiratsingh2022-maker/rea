import { NextResponse } from "next/server";

/**
 * Optional Live Market Data API endpoint (Twelve Data / Alpha Vantage / Yahoo Finance).
 * In sandboxed/offline environments outbound market API hosts may be blocked; in that
 * case this route returns a clear disclosure so the user uses bundled verified datasets
 * or CSV upload instead of fabricating candles.
 */
export async function POST(req: Request) {
  try {
    const { symbol, interval = "15min", provider = "twelvedata" } = await req.json();
    if (!symbol) {
      return NextResponse.json({ error: "Symbol is required" }, { status: 400 });
    }

    if (provider === "twelvedata") {
      const apiKey = process.env.TWELVE_DATA_API_KEY;
      if (!apiKey) {
        return NextResponse.json(
          {
            error:
              "TWELVE_DATA_API_KEY is not configured on this server. Add it to .env.local to fetch live historical data, or use the bundled verified datasets / CSV Upload.",
          },
          { status: 501 }
        );
      }
      const url = `https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(
        symbol
      )}&interval=${encodeURIComponent(interval)}&outputsize=200&apikey=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url);
      const data = await res.json();
      if (data.status === "error") {
        return NextResponse.json({ error: data.message }, { status: 400 });
      }
      return NextResponse.json({ provider, symbol, interval, values: data.values });
    }

    return NextResponse.json(
      {
        error:
          "Live external market feed requires API credentials and outbound network access. Use verified bundled datasets or upload a CSV export.",
      },
      { status: 501 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error: `Live feed unavailable in current network environment (${
          err instanceof Error ? err.message : "network restricted"
        }). Bundled real historical OHLCV datasets and CSV Upload remain fully operational.`,
      },
      { status: 503 }
    );
  }
}
