import type { ReactNode } from "react";
type Pose = "map" | "pack" | "read" | "search" | "star";

export function Pilot({ pose }: { pose: Pose }) {
  return <span aria-hidden="true" className={"pp-pilot pp-pilot-" + pose} />;
}

export function Celebration({
  heading,
  children,
}: {
  heading: string;
  children: ReactNode;
}) {
  return (
    <div className="pp-finish">
      <div>
        <h2 className="font-display text-2xl font-extrabold">{heading}</h2>
        <p className="mt-1 font-semibold">{children}</p>
      </div>
      <Pilot pose="star" />
    </div>
  );
}
