// A template (unlike a layout) mounts again on every navigation. The sidebar lives in layout.tsx and stays still.
// The fade is on the template's *children* (`.page-enter > *` in globals.css), not on this div: loading.tsx's
// skeleton sits inside this div first, and when the real page arrives React swaps the skeleton for the page's
// own elements. Newly inserted elements start their CSS animation, so the real page fades in too, not just
// the skeleton.
export default function AppTemplate({ children }: { children: React.ReactNode }) {
  return <div className="page-enter">{children}</div>;
}
