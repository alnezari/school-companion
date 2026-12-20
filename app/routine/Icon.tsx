const strokes = {
  up: "M6 15l6-6 6 6",
  down: "M6 9l6 6 6-6",
  check: "M4 12l5 5L20 6",
  pencil: "m15 5 4 4M4 20l4-1L21 6l-3-3L5 16Z",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2",
};
export function Icon({ name }: { name: keyof typeof strokes }) {
  return (
    <svg
      className="pp-icon"
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={strokes[name]} />
    </svg>
  );
}
