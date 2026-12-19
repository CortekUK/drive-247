/**
 * The whole v2 site of a company we have suspended: no cars, no booking steps.
 * Same words as v1's SuspendedGate. The payment server already refuses a suspended
 * company; without this a customer filled in a whole booking before finding out.
 * Plain styles, as the other holds on this site: it must read right before any theme.
 */
export function SuspendedNotice({ companyName }: { companyName: string | null }) {
  return (
    <main
      data-site-suspended
      style={{ minHeight: "100dvh", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, background: "#f8fafc" }}
    >
      <div
        style={{
          width: "100%", maxWidth: 440, borderRadius: 16, border: "1px solid #f1f5f9", background: "#ffffff",
          padding: 32, textAlign: "center", color: "#080812",
        }}
      >
        <h1 style={{ margin: 0, fontSize: 24, fontWeight: 600, letterSpacing: "-0.01em" }}>Currently unavailable</h1>
        <p style={{ margin: "12px 0 0", fontSize: 14, lineHeight: 1.6, color: "#404040" }}>
          {companyName || "This company"} isn&apos;t taking bookings right now. Please check back later.
        </p>
      </div>
    </main>
  );
}
