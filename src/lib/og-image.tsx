import { ImageResponse } from "next/og";

export const OG_IMAGE_SIZE = {
  width: 1200,
  height: 630,
};

export const OG_IMAGE_ALT =
  "Secret Santa 2026 — Development Team 5-Day Christmas Exchange Portal";

const CREST_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" fill="none">
  <rect width="48" height="48" rx="14" fill="#B91C31" />
  <rect x="2" y="2" width="44" height="44" rx="12" stroke="#D6A84B" stroke-width="1.75" stroke-opacity="0.85" />
  <path d="M24 9L26.5 14.2L32 15L28 18.8L29 24.2L24 21.6L19 24.2L20 18.8L16 15L21.5 14.2L24 9Z" fill="#D6A84B" />
  <path d="M14 27C14 23.5 18.5 21 24 21C29.5 21 34 23.5 34 27V33C34 34.6569 32.6569 36 31 36H17C15.3431 36 14 34.6569 14 33V27Z" fill="#FFFFFF" />
  <rect x="22" y="21" width="4" height="15" fill="#D6A84B" />
  <rect x="14" y="27" width="20" height="3.5" fill="#D6A84B" />
</svg>`;

const CREST_DATA_URI = `data:image/svg+xml;base64,${Buffer.from(CREST_SVG).toString("base64")}`;

const HIGHLIGHTS = [
  "Zero-Knowledge Pairings",
  "5-Day Mystery Clues",
  "Live IST Reveal",
];

export function createSocialImageResponse(): ImageResponse {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          background:
            "linear-gradient(135deg, #101827 0%, #172136 55%, #2B1220 100%)",
          color: "#FFFFFF",
          padding: "44px",
          fontFamily: "sans-serif",
          overflow: "hidden",
        }}
      >
        {/* Soft radial background glows */}
        <div
          style={{
            position: "absolute",
            top: "-160px",
            right: "-120px",
            width: "560px",
            height: "560px",
            borderRadius: "9999px",
            background:
              "radial-gradient(circle, rgba(185, 28, 49, 0.38) 0%, rgba(185, 28, 49, 0) 70%)",
            display: "flex",
          }}
        />
        <div
          style={{
            position: "absolute",
            bottom: "-180px",
            left: "-130px",
            width: "540px",
            height: "540px",
            borderRadius: "9999px",
            background:
              "radial-gradient(circle, rgba(214, 168, 75, 0.24) 0%, rgba(214, 168, 75, 0) 70%)",
            display: "flex",
          }}
        />

        {/* Framed inner card */}
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderRadius: "28px",
            border: "1.5px solid rgba(214, 168, 75, 0.32)",
            background: "rgba(16, 24, 39, 0.52)",
            padding: "52px 58px",
            position: "relative",
          }}
        >
          {/* Left column: Copy & brand hierarchy */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              height: "100%",
              maxWidth: "690px",
            }}
          >
            {/* Top pill */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                alignSelf: "flex-start",
                borderRadius: "9999px",
                border: "1px solid rgba(214, 168, 75, 0.45)",
                background: "rgba(214, 168, 75, 0.12)",
                padding: "10px 20px",
                fontSize: "19px",
                fontWeight: 700,
                color: "#D6A84B",
                letterSpacing: "0.04em",
              }}
            >
              DEVELOPMENT TEAM • CHRISTMAS 2026
            </div>

            {/* Title & description */}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "baseline",
                  fontSize: "70px",
                  fontWeight: 800,
                  lineHeight: 1.06,
                  letterSpacing: "-0.02em",
                }}
              >
                <span style={{ color: "#FFFFFF" }}>Secret Santa&nbsp;</span>
                <span style={{ color: "#D6A84B" }}>2026</span>
              </div>
              <div
                style={{
                  marginTop: "20px",
                  fontSize: "27px",
                  lineHeight: 1.4,
                  color: "#D1D5DB",
                  fontWeight: 400,
                }}
              >
                A festive 5-day Christmas exchange portal with private
                assignments, anonymous clues, and live reveal.
              </div>
            </div>

            {/* Bottom feature pills */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
              }}
            >
              {HIGHLIGHTS.map((label, idx) => (
                <div
                  key={label}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    borderRadius: "12px",
                    border: "1px solid rgba(255, 255, 255, 0.14)",
                    background: "rgba(255, 255, 255, 0.06)",
                    padding: "9px 15px",
                    fontSize: "16px",
                    fontWeight: 600,
                    color: "#F3F4F6",
                    marginRight: idx < HIGHLIGHTS.length - 1 ? "10px" : "0px",
                  }}
                >
                  <span
                    style={{
                      width: "8px",
                      height: "8px",
                      borderRadius: "9999px",
                      background: idx === 1 ? "#D6A84B" : "#B91C31",
                      marginRight: "8px",
                    }}
                  />
                  {label}
                </div>
              ))}
            </div>
          </div>

          {/* Right column: Festive Crest showcase */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              width: "290px",
              height: "340px",
              borderRadius: "28px",
              border: "1.5px solid rgba(214, 168, 75, 0.35)",
              background:
                "linear-gradient(160deg, rgba(185, 28, 49, 0.22) 0%, rgba(16, 24, 39, 0.85) 100%)",
              padding: "32px",
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={CREST_DATA_URI}
              alt="Secret Santa 2026 Crest"
              width={168}
              height={168}
              style={{
                borderRadius: "42px",
              }}
            />
            <div
              style={{
                marginTop: "24px",
                fontSize: "20px",
                fontWeight: 700,
                color: "#FFFFFF",
                letterSpacing: "0.02em",
              }}
            >
              5-Day Gift Exchange
            </div>
            <div
              style={{
                marginTop: "6px",
                fontSize: "16px",
                fontWeight: 600,
                color: "#D6A84B",
              }}
            >
              Unwrap the Mystery
            </div>
          </div>
        </div>
      </div>
    ),
    {
      ...OG_IMAGE_SIZE,
    }
  );
}
