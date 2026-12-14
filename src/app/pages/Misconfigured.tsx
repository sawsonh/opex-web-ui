/** Shown instead of the app when the build's profile configuration is invalid. */
// @spec CFG-011
export function Misconfigured() {
  return (
    <main>
      <h1>This deployment is misconfigured</h1>
      <p>OpEx can&apos;t start. Please let the team that runs it know.</p>
    </main>
  );
}
