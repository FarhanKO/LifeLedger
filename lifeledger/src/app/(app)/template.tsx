// A template (unlike a layout) mounts again on every navigation, so each page fades and rises in gently.
// The sidebar lives in layout.tsx and stays still. `animate-page-in` is defined in globals.css.
export default function AppTemplate({ children }: { children: React.ReactNode }) {
  return <div className="animate-page-in">{children}</div>;
}
