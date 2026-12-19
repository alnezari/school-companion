type Pose = "map" | "pack" | "read" | "search" | "star";

export function Pilot({ pose }: { pose: Pose }) {
  return <span aria-hidden="true" className={"pp-pilot pp-pilot-" + pose} />;
}
